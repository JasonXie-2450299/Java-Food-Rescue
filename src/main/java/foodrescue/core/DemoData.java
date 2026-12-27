package foodrescue.core;

import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class DemoData implements ApplicationRunner {
    private record Counter(String login, String name, String location, String legacyName) {}
    private static final List<Counter> COUNTERS=List.of(
        new Counter("bakery", "春禾苑西点部", "嘉定校区 · 春禾苑二楼", "校园面包房"),
        new Counter("cafe", "艺嘉楼咖啡厅", "嘉定校区 · 艺嘉楼", "南门咖啡店"),
        new Counter("demo.jiyi", "悦享济忆屋", "嘉定校区 · 济忆广场", null),
        new Counter("demo.qiugu", "秋谷苑", "嘉定校区 · 秋谷苑食堂", null),
        new Counter("demo.xiashu", "夏菽苑", "嘉定校区 · 朋园 7 号楼", null)
    );

    // Campus locations are real. Contents, inventory, cents and offsets in minutes
    // are illustrative, not live offers or opening hours from the university.
    private record Offer(String login, String title, String category, String description, String allergens,
                         int price, int original, int quantity, int cutoff, int start, int end) {}
    private static final List<Offer> MENU=List.of(
        new Offer("bakery","晚间面包盲盒","bread","可颂、盐面包、软欧包中随机组合 2 至 3 件，当日烘焙。","含小麦、牛奶、鸡蛋，可能含坚果",690,1800,1,20,30,60),
        new Offer("cafe","照烧鸡腿便当","meal","照烧鸡腿搭配米饭和两款时蔬，配菜随当天供应调整。","含大豆、小麦和芝麻",990,2200,8,35,40,85),
        new Offer("cafe","咖啡与曲奇双享盒","coffee","一杯冰美式或拿铁，搭配两块手作曲奇。","含咖啡因、小麦、牛奶和鸡蛋",890,2400,5,45,55,95),
        new Offer("bakery","草莓奶油切片","dessert","鲜奶油海绵蛋糕与当季草莓，口味随机。","含小麦、乳制品和鸡蛋",790,1900,4,60,65,110),
        new Offer("cafe","时令鲜果拼盘","fruit","三种当季水果的小份组合，具体品种请向门店确认。","可能含芒果、猕猴桃",590,1500,6,80,90,135),
        new Offer("bakery","田园轻食沙拉","salad","生菜、玉米、樱桃番茄与当日轻食搭配，酱汁分装。","可能含鸡蛋、大豆、坚果",850,2100,3,95,105,150),
        new Offer("demo.jiyi","海盐卷与黄油可颂","bread","一只海盐面包卷配一只黄油可颂，当日烘焙，成对装袋。","含小麦、牛奶和鸡蛋",750,1600,5,42,50,90),
        new Offer("demo.jiyi","桂花拿铁与司康","coffee","一杯桂花拿铁搭配一枚原味司康，饮品取餐时制作。","含咖啡因、牛奶、小麦和鸡蛋",1090,2400,4,72,80,115),
        new Offer("demo.qiugu","香菇滑鸡煲仔饭","meal","香菇与嫩鸡腿肉铺在煲仔饭上，配时蔬和酱汁，打包成单人份。","含大豆、小麦和芝麻",890,1800,6,48,55,85),
        new Offer("demo.qiugu","葱油拌面配素鸡","meal","秘制葱油拌面配三片卤素鸡，葱油和酱汁单独装。","含小麦和大豆",590,1200,5,82,90,120),
        new Offer("demo.xiashu","油泼鸡饭","meal","葱香油泼鸡块搭配白米饭和青菜，带少许辣味。","含大豆、小麦和芝麻",950,1800,7,55,65,95),
        new Offer("demo.xiashu","番茄鸡蛋炒饭","meal","番茄丁、嫩炒鸡蛋与米饭同炒，撒少许葱花，单人份。","含鸡蛋",550,1100,6,90,100,130)
    );

    private final EntityManager em;
    private final CampusClock clock;
    private final PasswordEncoder passwords;
    private final BookingEngine engine;
    private final boolean enabled;

    public DemoData(EntityManager em, CampusClock clock, PasswordEncoder passwords,
                    BookingEngine engine, @Value("${foodrescue.demo}") boolean enabled) {
        this.em=em;
        this.clock=clock;
        this.passwords=passwords;
        this.engine=engine;
        this.enabled=enabled;
    }

    @Transactional
    @Override public void run(ApplicationArguments args) {
        Gate gate=em.find(Gate.class,1L,LockModeType.PESSIMISTIC_WRITE);
        if (gate==null) {
            gate=new Gate();
            gate.id=1L;
            em.persist(gate);
            em.flush();
        }
        if (!enabled) return;
        clock.restore(gate.offsetSeconds);
        boolean fresh=em.createQuery("select count(a) from Account a where a.demoAccount=true",Long.class)
                .getSingleResult()==0;
        if (fresh) {
            account("lin","小林","STUDENT",null);
            account("zhou","小周","STUDENT",null);
            account("chen","小陈","STUDENT",null);
            account("li","小李","STUDENT",null);
            account("admin","运营管理员","ADMIN",null);
        }
        Map<String,Long> added=ensureCounters();
        if (fresh) {
            seed(false);
        } else {
            engine.sweep();
            if (!hasOpenBatches()) seed(true);
            else if (!added.isEmpty()) publishMenu(added,clock.instant().truncatedTo(ChronoUnit.SECONDS));
        }
    }

    // The merchant account and its initial listings are created in one transaction.
    // Existing accounts keep their store IDs, bookings, sales and merchant edits.
    private Map<String,Long> ensureCounters() {
        Map<String,Long> added=new HashMap<>();
        for (Counter counter : COUNTERS) {
            Account merchant=em.createQuery("select a from Account a where a.username=:u",Account.class)
                    .setParameter("u",counter.login()).getResultList().stream().findFirst().orElse(null);
            if (merchant==null) {
                Store store=store(counter.name(),counter.location());
                account(counter.login(),store.name,"MERCHANT",store.id);
                added.put(counter.login(),store.id);
                continue;
            }
            if (!merchant.demoAccount || !"MERCHANT".equals(merchant.role) || merchant.storeId==null)
                throw new IllegalStateException("Unexpected owner of demo merchant login: "+counter.login());
            Store store=em.find(Store.class,merchant.storeId);
            if (store.name.equals(counter.legacyName())) {
                store.name=counter.name();
                store.location=counter.location();
                if (merchant.name.equals(counter.legacyName())) merchant.name=counter.name();
            }
        }
        return added;
    }

    @Transactional
    public void advance(int minutes) {
        requireDemo();
        if (minutes<1 || minutes>10080) throw new RuleViolation(400,"INVALID_TIME","每次可推进 1 分钟至 7 天");
        Gate gate=em.find(Gate.class,1L,LockModeType.PESSIMISTIC_WRITE);
        gate.offsetSeconds+=minutes*60L;
        changeTime(gate.offsetSeconds);
        engine.sweep();
        refreshIfSoldOutOfTime();
    }

    private void changeTime(long seconds) {
        long previous=clock.offset();
        clock.restore(seconds);
        org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(
            new org.springframework.transaction.support.TransactionSynchronization() {
                @Override public void afterCompletion(int status) {
                    if(status!=STATUS_COMMITTED) clock.restore(previous);
                }
            });
    }

    /** Only the demo admin can request this from the confirmation dialog. */
    @Transactional
    public void reset() {
        requireDemo();
        Gate gate=em.find(Gate.class,1L,LockModeType.PESSIMISTIC_WRITE);
        gate.offsetSeconds=0;
        changeTime(0);
        for (String entity : new String[]{"Notice","BookingEvent","Booking","Batch"})
            em.createQuery("delete from "+entity).executeUpdate();
        em.createQuery("delete from WalletEntry").executeUpdate();
        em.createQuery("update Account a set a.balanceCents=0").executeUpdate();
        seed(false);
    }

    public boolean enabled() { return enabled; }

    private void requireDemo() {
        if (!enabled) throw new RuleViolation(403,"DEMO_DISABLED","演示功能已关闭");
    }

    @Transactional
    public void refreshIfSoldOutOfTime() {
        if (!enabled) return;
        em.find(Gate.class,1L,LockModeType.PESSIMISTIC_WRITE);
        if (!hasOpenBatches()) seed(true);
    }

    private boolean hasOpenBatches() {
        return em.createQuery("""
                select count(b) from Batch b
                where b.withdrawnAt is null and b.closeAt > :now and (b.openAt is null or b.openAt <= :now)
                """,Long.class).setParameter("now",clock.instant()).getSingleResult()>0;
    }

    private Store store(String name, String location) {
        Store store=new Store();
        store.name=name;
        store.location=location;
        em.persist(store);
        return store;
    }

    private void account(String username,String name,String role,Long storeId) {
        Account a=new Account();
        a.username=username;
        a.name=name;
        a.passwordHash=passwords.encode("Rescue123");
        a.role=role;
        a.storeId=storeId;
        a.demoAccount=true;
        em.persist(a);
    }

    private Account user(String username) {
        return em.createQuery("select a from Account a where a.username=:u",Account.class)
            .setParameter("u",username).getSingleResult();
    }

    private void publishMenu(Map<String,Long> stores, Instant now) {
        for (Offer item : MENU) {
            Long id=stores.get(item.login());
            if (id!=null)
                batch(id,item.title(),item.category(),item.description(),item.allergens(),
                        item.price(),item.original(),item.quantity(),item.cutoff(),item.start(),item.end(),now);
        }
    }

    private void seed(boolean onlyActive) {
        Map<String,Long> stores=new HashMap<>();
        for (Counter counter : COUNTERS) stores.put(counter.login(),user(counter.login()).storeId);
        Instant now=clock.instant().truncatedTo(ChronoUnit.SECONDS);
        publishMenu(stores,now);
        if (!onlyActive) {
            long a=stores.get("bakery"), b=stores.get("cafe");
            long chen=user("chen").id, li=user("li").id;
            missed(chen,a,18,now);
            missed(chen,b,8,now);
            missed(li,b,14,now);
            missed(li,a,9,now);
            missed(li,b,1,now);
        }
    }

    private void missed(long student,long store,int days,Instant now) {
        Instant earlier=now.minus(days,ChronoUnit.DAYS).minusSeconds(3600);
        Batch b=batch(store,"往期面包组合","bread","演示历史记录","含小麦",690,1800,1,20,30,60,earlier);
        Booking booking=new Booking();
        booking.batchId=b.id;
        booking.studentId=student;
        booking.status="NO_SHOW";
        booking.reason="取餐时段结束，未到店领取";
        booking.createdAt=earlier;
        booking.updatedAt=b.pickupEnd;
        em.persist(booking);
    }

    private Batch batch(long store, String title, String category, String description, String allergens,
                       int price, int original, int capacity, int close, int start, int end, Instant now) {
        Batch b=new BatchForm(title,category,description,allergens,price,original,capacity,
                now.plusSeconds(close*60L),now.plusSeconds(start*60L),now.plusSeconds(end*60L)).toEntity(store,now);
        em.persist(b);
        return b;
    }
}
