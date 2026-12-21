package foodrescue.core;

import foodrescue.booking.NoShowPolicy;
import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.Clock;
import java.time.Instant;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Browser projection. Never serialize accounts, unmasked booking entities or other students' records. */
@Service
public class Dashboard {
    public record UserView(Long id, String username, String name, String role, Long storeId, String storeName) {}
    public record BatchView(Long id, Long storeId,String storeName,String location,String title,String category,
        String description,String allergens,int priceCents,int originalPriceCents,int capacity,Instant closeAt,
        Instant pickupStart,Instant pickupEnd,int available,int waiting,int offered,int reserved,int pickedUp,int noShow) {}
    public record MyBooking(Long id,Long batchId,String status,Integer position,Instant offerUntil,String pickupCode,
                            String reason,Instant createdAt,boolean fromWaitlist) {}
    public record Message(Long id,String message,Instant createdAt,boolean read) {}
    public record Audit(Long id,Long batchId,Long bookingId,String type,String detail,Instant createdAt) {}
    public record StoreStats(String storeName,int published,int pickedUp,int waitlistPickups,int noShows) {}
    public record Stats(int published,int pickedUp,int waitlistPickups,int noShows,List<StoreStats> stores) {}
    public record Page(Instant now,String csrfToken,boolean demo,FoodRescueApplication.PolicySettings policy,UserView user,NoShowPolicy.Decision eligibility,
            List<BatchView> batches,List<MyBooking> bookings,List<Message> notifications,List<Audit> events,Stats stats) {}

    private final EntityManager em;
    private final Clock clock;
    private final BatchRepository batches;
    private final BookingRepository bookings;
    private final NoShowPolicy policy;
    private final DemoData demo;
    private final AccountRepository accounts;
    private final FoodRescueApplication.PolicySettings settings;

    public Dashboard(EntityManager em,Clock clock,BatchRepository batches,BookingRepository bookings,
                     NoShowPolicy policy,DemoData demo,AccountRepository accounts,FoodRescueApplication.PolicySettings settings) {
        this.settings=settings;
        this.em=em; this.clock=clock; this.batches=batches; this.bookings=bookings;
        this.policy=policy; this.demo=demo; this.accounts=accounts;
    }

    private static final class Count {
        int waiting,offered,reserved,picked,noShow,fromWaitlist;
        void include(String status, boolean viaWaitlist,int number) {
            switch(status) {
                case "WAITING" -> waiting+=number;
                case "OFFERED" -> offered+=number;
                case "RESERVED" -> reserved+=number;
                case "PICKED_UP" -> { picked+=number; if(viaWaitlist) fromWaitlist+=number; }
                case "NO_SHOW" -> noShow+=number;
                default -> { }
            }
        }
    }

    @Transactional(readOnly=true, isolation=org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public Page load(Long userId,String token) {
        Instant now=clock.instant();
        Account user=userId==null ? null : accounts.findById(userId).orElse(null);
        Map<Long,Store> stores=em.createQuery("select s from Store s order by s.id",Store.class)
            .getResultStream().collect(Collectors.toMap(s->s.id,Function.identity(),(a,b)->a,LinkedHashMap::new));
        boolean merchant=user!=null && "MERCHANT".equals(user.role);
        boolean student=user!=null && "STUDENT".equals(user.role);
        boolean admin=user!=null && "ADMIN".equals(user.role);
        UserView view=user==null ? null : new UserView(user.id,user.username,user.name,user.role,
                user.storeId,merchant?stores.get(user.storeId).name:null);

        Map<Long,Count> counts=new HashMap<>();
        for (Object[] r:em.createQuery("""
                select b.batchId,b.status,b.fromWaitlist,count(b) from Booking b
                group by b.batchId,b.status,b.fromWaitlist
                """,Object[].class).getResultList()) {
            counts.computeIfAbsent((Long)r[0],ignored->new Count())
                    .include((String)r[1],(Boolean)r[2],Math.toIntExact((Long)r[3]));
        }
        List<Batch> rows=merchant?batches.findByStoreIdOrderByIdAsc(user.storeId):batches.findAllByOrderByIdAsc();
        List<BatchView> cards=new ArrayList<>();
        Map<Long,Instant> ends=new HashMap<>();
        for (Batch b:rows) {
            ends.put(b.id,b.pickupEnd);
            Count c=counts.computeIfAbsent(b.id,ignored->new Count());
            Store store=stores.get(b.storeId);
            int available=now.isBefore(b.closeAt)?Math.max(0,b.capacity-c.offered-c.reserved-c.picked):0;
            cards.add(new BatchView(b.id,b.storeId,store.name,store.location,b.title,b.category,b.description,
                b.allergens,b.priceCents,b.originalPriceCents,b.capacity,b.closeAt,b.pickupStart,b.pickupEnd,
                available,c.waiting,c.offered,c.reserved,c.picked,c.noShow));
        }

        List<MyBooking> mine=new ArrayList<>();
        List<Message> messages=new ArrayList<>();
        NoShowPolicy.Decision eligibility=null;
        if (student) {
            List<NoShowPolicy.NoShow> history=new ArrayList<>();
            for (Booking b:bookings.findByStudentIdOrderByIdDesc(userId)) {
                if ("NO_SHOW".equals(b.status)) history.add(new NoShowPolicy.NoShow(b.id.toString(),ends.get(b.batchId)));
                Integer position=null;
                if ("WAITING".equals(b.status)) {
                    position=em.createQuery("""
                            select count(q) from Booking q where q.batchId=:batch and q.status='WAITING'
                            and q.queueNo <= :num
                            """,Long.class).setParameter("batch",b.batchId).setParameter("num",b.queueNo)
                            .getSingleResult().intValue();
                }
                mine.add(new MyBooking(b.id,b.batchId,b.status,position,b.offerUntil,
                    "RESERVED".equals(b.status)?b.pickupCode:null,b.reason,b.createdAt,b.fromWaitlist));
            }
            eligibility=policy.evaluate(history,now);
            for (Notice n:em.createQuery("select n from Notice n where n.studentId=:id order by n.eventId desc",Notice.class)
                    .setParameter("id",userId).setMaxResults(60).getResultList())
                messages.add(new Message(n.id,n.message,n.createdAt,n.seen));
        }

        List<Audit> events=new ArrayList<>();
        Stats stats=null;
        if (admin) {
            for (BookingEvent e:em.createQuery("select e from BookingEvent e order by e.id desc",BookingEvent.class)
                    .setMaxResults(100).getResultList())
                events.add(new Audit(e.id,e.batchId,e.bookingId,e.type,e.detail,e.createdAt));

            List<StoreStats> perStore=new ArrayList<>();
            int total=0,pickedUp=0,converted=0,missed=0;
            for (Store store:stores.values()) {
                int capacity=0, taken=0, via=0, absent=0;
                for (Batch b:rows) if (b.storeId.equals(store.id)) {
                    Count c=counts.get(b.id);
                    capacity+=b.capacity; taken+=c.picked; via+=c.fromWaitlist; absent+=c.noShow;
                }
                total+=capacity; pickedUp+=taken; converted+=via; missed+=absent;
                perStore.add(new StoreStats(store.name,capacity,taken,via,absent));
            }
            stats=new Stats(total,pickedUp,converted,missed,perStore);
        }
        return new Page(now,token,demo.enabled() && (user==null || user.demoAccount),settings,
                view,eligibility,cards,mine,messages,events,stats);
    }

    @Transactional
    public void markRead(long studentId) {
        em.createQuery("update Notice n set n.seen=true where n.studentId=:id and n.seen=false")
                .setParameter("id",studentId).executeUpdate();
    }
}
