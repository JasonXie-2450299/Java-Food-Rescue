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

@Service
public class DemoData implements ApplicationRunner {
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
        Gate gate=em.find(Gate.class,1L);
        if (gate==null) {
            gate=new Gate();
            gate.id=1L;
            em.persist(gate);
            em.flush();
        }
        if (!enabled) return;
        clock.restore(gate.offsetSeconds);
        if (em.createQuery("select count(a) from Account a where a.demoAccount=true",Long.class)
                .getSingleResult()==0) {
            Store bakery=store("校园面包房","学苑路 · 一食堂东侧");
            Store cafe=store("南门咖啡店","南门广场 · 图书馆对面");
            account("lin","小林","STUDENT",null);
            account("zhou","小周","STUDENT",null);
            account("chen","小陈","STUDENT",null);
            account("li","小李","STUDENT",null);
            account("bakery",bakery.name,"MERCHANT",bakery.id);
            account("cafe",cafe.name,"MERCHANT",cafe.id);
            account("admin","运营管理员","ADMIN",null);
            seed(false);
        } else {
            engine.sweep();
            refreshIfSoldOutOfTime();
        }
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
        if (em.createQuery("select count(b) from Batch b where b.closeAt > :now and (b.openAt is null or b.openAt <= :now)", Long.class)
                .setParameter("now",clock.instant()).getSingleResult()==0) seed(true);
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

    private void seed(boolean onlyActive) {
        long a=user("bakery").storeId;
        long b=user("cafe").storeId;
        Instant now=clock.instant().truncatedTo(ChronoUnit.SECONDS);
        batch(a,"晚间面包盲盒","bread","可颂、盐面包、软欧包中随机组合 2 至 3 件，当日烘焙。","含小麦、牛奶、鸡蛋，可能含坚果",690,1800,1,20,30,60,now);
        batch(b,"照烧鸡腿便当","meal","照烧鸡腿搭配米饭和两款时蔬，配菜随当天供应调整。","含大豆、小麦和芝麻",990,2200,8,35,40,85,now);
        batch(b,"咖啡与曲奇双享盒","coffee","一杯冰美式或拿铁，搭配两块手作曲奇。","含咖啡因、小麦、牛奶和鸡蛋",890,2400,5,45,55,95,now);
        batch(a,"草莓奶油切片","dessert","鲜奶油海绵蛋糕与当季草莓，口味随机。","含小麦、乳制品和鸡蛋",790,1900,4,60,65,110,now);
        batch(b,"时令鲜果拼盘","fruit","三种当季水果的小份组合，具体品种请向门店确认。","可能含芒果、猕猴桃",590,1500,6,80,90,135,now);
        batch(a,"田园轻食沙拉","salad","生菜、玉米、樱桃番茄与当日轻食搭配，酱汁分装。","可能含鸡蛋、大豆、坚果",850,2100,3,95,105,150,now);
        if (!onlyActive) {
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
