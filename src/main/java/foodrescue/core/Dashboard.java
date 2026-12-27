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
    public record UserView(Long id, String username, String name, String role, Long storeId, String storeName, int balanceCents) {}
    public record BatchView(Long id, Long storeId,String storeName,String location,String title,String category,
        String description,String allergens,int priceCents,int originalPriceCents,int capacity,Instant closeAt,
        Instant pickupStart,Instant pickupEnd,int available,int waiting,int offered,int reserved,int pickedUp,int noShow,
        Instant withdrawnAt,boolean hidden,Instant openAt,boolean relisted) {}
    public record MyBooking(Long id,Long batchId,String status,Integer position,Instant offerUntil,String pickupCode,
                            String reason,Instant createdAt,boolean fromWaitlist,
                            Integer paidCents,Integer refundedCents,Instant cancelUntil) {}
    public record WalletLine(Long id,String type,String title,int amountCents,int balanceCents,Instant createdAt) {}
    public record Sale(String type,int cents,Instant at) {}
    public record Message(Long id,String message,Instant createdAt,boolean read,Long bookingId,String type) {}
    public record Eligibility(boolean canBook,int countedNoShows,Instant resumeAt,List<Long> roundBookingIds) {
        static Eligibility from(NoShowPolicy.Assessment assessment) {
            var decision=assessment.decision();
            return new Eligibility(decision.canBook(),decision.countedNoShows(),decision.resumeAt().orElse(null),
                    assessment.roundBookingIds().stream().map(Long::valueOf).toList());
        }
    }
    public record Audit(Long id,Long batchId,Long bookingId,String type,String detail,Instant createdAt) {}
    public record StoreStats(String storeName,int published,int pickedUp,int waitlistPickups,int noShows) {}
    public record Stats(int published,int pickedUp,int waitlistPickups,int noShows,List<StoreStats> stores) {}
    public record Page(Instant now,String csrfToken,boolean demo,FoodRescueApplication.PolicySettings policy,UserView user,Eligibility eligibility,
            List<BatchView> batches,List<MyBooking> bookings,List<WalletLine> wallet,List<Sale> sales,List<Message> notifications,List<Audit> events,Stats stats) {}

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
        boolean merchant=user!=null && "MERCHANT".equals(user.role);
        boolean student=user!=null && "STUDENT".equals(user.role);
        boolean admin=user!=null && "ADMIN".equals(user.role);

        List<Batch> rows;
        if (admin) rows=batches.findAllByOrderByIdAsc();
        else if (merchant) rows=batches.findByStoreIdOrderByIdAsc(user.storeId);
        else if (student) rows=em.createQuery("""
                select b from Batch b where (b.closeAt > :now and b.withdrawnAt is null and (b.openAt is null or b.openAt <= :now)) or exists
                (select 1 from Booking r where r.batchId=b.id and r.studentId=:student)
                order by b.id
                """,Batch.class).setParameter("now",now).setParameter("student",userId).getResultList();
        else rows=em.createQuery("select b from Batch b where b.closeAt > :now and b.withdrawnAt is null and (b.openAt is null or b.openAt <= :now) order by b.id",Batch.class)
                .setParameter("now",now).getResultList();
        // A first request can overlap the commit that adds stores and batches.
        // Read the parent stores after the listings so every visible batch has a shop.
        Map<Long,Store> stores=em.createQuery("select s from Store s order by s.id",Store.class)
            .getResultStream().collect(Collectors.toMap(s->s.id,Function.identity(),(a,b)->a,LinkedHashMap::new));
        UserView view=user==null ? null : new UserView(user.id,user.username,user.name,user.role,
                user.storeId,merchant?stores.get(user.storeId).name:null,user.balanceCents);
        Map<Long,Count> counts=countsFor(rows);
        List<BatchView> cards=new ArrayList<>();
        Map<Long,Instant> ends=new HashMap<>();
        Map<Long,Instant> cancelLimits=new HashMap<>();
        for (Batch b:rows) {
            ends.put(b.id,b.pickupEnd);
            cancelLimits.put(b.id,BookingEngine.cancelUntil(b));
            Count c=counts.computeIfAbsent(b.id,ignored->new Count());
            Store store=stores.get(b.storeId);
            int available=b.withdrawnAt==null && now.isBefore(b.closeAt)?Math.max(0,b.capacity-c.offered-c.reserved-c.picked):0;
            cards.add(new BatchView(b.id,b.storeId,store.name,store.location,b.title,b.category,b.description,
                b.allergens,b.priceCents,b.originalPriceCents,b.capacity,b.closeAt,b.pickupStart,b.pickupEnd,
                available,c.waiting,c.offered,c.reserved,c.picked,c.noShow,b.withdrawnAt,merchant && b.hiddenAt!=null,b.openAt,merchant && b.relistedAt!=null));
        }

        List<MyBooking> mine=new ArrayList<>();
        List<Message> messages=new ArrayList<>();
        List<WalletLine> wallet=new ArrayList<>();
        if (student) {
            for (WalletEntry w:em.createQuery("select w from WalletEntry w where w.studentId=:id order by w.id desc",WalletEntry.class)
                    .setParameter("id",userId).setMaxResults(20).getResultList())
                wallet.add(new WalletLine(w.id,w.type,w.title,w.amountCents,w.balanceCents,w.createdAt));
        }
        Eligibility eligibility=null;
        if (student) {
            List<NoShowPolicy.NoShow> history=new ArrayList<>();
            Map<Long,Integer> positions=queuePositions(userId);
            for (Booking b:bookings.findByStudentIdOrderByIdDesc(userId)) {
                if ("NO_SHOW".equals(b.status)) history.add(new NoShowPolicy.NoShow(b.id.toString(),ends.get(b.batchId)));
                boolean validCode="RESERVED".equals(b.status) && now.isBefore(ends.get(b.batchId));
                mine.add(new MyBooking(b.id,b.batchId,b.status,positions.get(b.id),b.offerUntil,
                    validCode?b.pickupCode:null,b.reason,b.createdAt,b.fromWaitlist,b.paidCents,b.refundedCents,
                    "RESERVED".equals(b.status)?cancelLimits.get(b.batchId):null));
            }
            eligibility=Eligibility.from(policy.assess(history,now));
            for (Object[] r:em.createQuery("""
                    select n,e.bookingId,e.type from Notice n join BookingEvent e on e.id=n.eventId
                    where n.studentId=:id and e.studentId=:id order by n.eventId desc
                    """,Object[].class).setParameter("id",userId).setMaxResults(60).getResultList()) {
                Notice n=(Notice)r[0];
                messages.add(new Message(n.id,n.message,n.createdAt,n.seen,(Long)r[1],(String)r[2]));
            }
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
                    capacity+=b.withdrawnAt==null?b.capacity:c.picked; taken+=c.picked; via+=c.fromWaitlist; absent+=c.noShow;
                }
                total+=capacity; pickedUp+=taken; converted+=via; missed+=absent;
                perStore.add(new StoreStats(store.name,capacity,taken,via,absent));
            }
            stats=new Stats(total,pickedUp,converted,missed,perStore);
        }
        return new Page(now,token,demo.enabled() && (user==null || user.demoAccount),settings,
                view,eligibility,cards,mine,wallet,merchant?salesFor(user.storeId):List.of(),messages,events,stats);
    }

    // Amounts only: the shop never receives who paid.
    private List<Sale> salesFor(Long storeId) {
        List<Sale> sales=new ArrayList<>();
        for (Object[] r:em.createQuery("""
                select b.status,b.paidCents,b.refundedCents,b.pickupAt,b.updatedAt
                from Booking b join Batch f on f.id=b.batchId
                where f.storeId=:store and b.paidCents is not null
                """,Object[].class).setParameter("store",storeId).getResultList()) {
            String status=(String)r[0];
            int kept=(Integer)r[1]-(r[2]==null?0:(Integer)r[2]);
            if (kept>0) sales.add(new Sale(status,kept,(Instant)("PICKED_UP".equals(status)?r[3]:r[4])));
        }
        for (Object[] r:em.createQuery("""
                select w.amountCents,w.createdAt from WalletEntry w
                join Booking b on b.id=w.bookingId join Batch f on f.id=b.batchId
                where f.storeId=:store and w.type='REFUND'
                """,Object[].class).setParameter("store",storeId).getResultList())
            sales.add(new Sale("REFUND",(Integer)r[0],(Instant)r[1]));
        return sales;
    }

    // Limit the aggregation to visible batches, including the student's own history.
    private Map<Long,Count> countsFor(List<Batch> rows) {
        Map<Long,Count> counts=new HashMap<>();
        if (rows.isEmpty()) return counts;
        for (Object[] r:em.createQuery("""
                select b.batchId,b.status,b.fromWaitlist,count(b) from Booking b
                where b.batchId in :ids and b.status not in ('CANCELLED','EXPIRED')
                group by b.batchId,b.status,b.fromWaitlist
                """,Object[].class).setParameter("ids",rows.stream().map(b->b.id).toList()).getResultList()) {
            counts.computeIfAbsent((Long)r[0],ignored->new Count())
                    .include((String)r[1],(Boolean)r[2],Math.toIntExact((Long)r[3]));
        }
        return counts;
    }

    private Map<Long,Integer> queuePositions(long studentId) {
        Map<Long,Integer> positions=new HashMap<>();
        for (Object[] r:em.createQuery("""
                select me.id,count(q) from Booking me join Booking q on q.batchId=me.batchId
                where me.studentId=:student and me.status='WAITING'
                    and q.status='WAITING' and q.queueNo<=me.queueNo
                group by me.id
                """,Object[].class).setParameter("student",studentId).getResultList()) {
            positions.put((Long)r[0],Math.toIntExact((Long)r[1]));
        }
        return positions;
    }

    @Transactional
    public void markRead(long studentId,List<Long> ids) {
        if (ids!=null && ids.isEmpty()) return;
        // A 1.0 client without a selection explicitly marks its whole inbox as read.
        String filter=ids==null?"":" and n.id in :ids";
        var query=em.createQuery("update Notice n set n.seen=true where n.studentId=:id and n.seen=false"+filter)
                .setParameter("id",studentId);
        if (ids!=null) query.setParameter("ids",ids);
        query.executeUpdate();
    }
}
