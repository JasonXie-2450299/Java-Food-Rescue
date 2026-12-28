package foodrescue.core;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.junit.jupiter.api.parallel.Execution;
import org.junit.jupiter.api.parallel.ExecutionMode;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:engine;DB_CLOSE_DELAY=-1;LOCK_TIMEOUT=20000",
        "foodrescue.demo=false",
        "foodrescue.jobs=false",
        "spring.artemis.embedded.server-id=51"
})
@Execution(ExecutionMode.SAME_THREAD)
class BookingEngineTest {
    private static final Instant T = Instant.parse("2026-12-21T10:00:00Z");

    @TestConfiguration(proxyBeanMethods = false)
    static class ClockConfiguration {
        @Bean @Primary
        ScenarioClock scenarioClock() {
            return new ScenarioClock();
        }
    }

    /** The service reads the same instant across all threads, regardless of test duration. */
    static final class ScenarioClock extends Clock {
        private volatile Instant now = T;
        @Override public Instant instant() { return now; }
        @Override public ZoneId getZone() { return ZoneId.of("Asia/Shanghai"); }
        @Override public Clock withZone(ZoneId zone) { return Clock.fixed(now, zone); }
    }

    @Autowired private ScenarioClock clock;
    @Autowired private BookingEngine engine;
    @Autowired private PlatformTransactionManager manager;
    @PersistenceContext private EntityManager em;
    private TransactionTemplate tx;
    private long north, south, baker, barista, a, b, c, d;

    @BeforeEach
    void seed() {
        clock.now = T;
        tx = new TransactionTemplate(manager);
        // Fixtures commit before any service call. The test itself has no surrounding transaction.
        tx.executeWithoutResult(status -> {
            for (String type : List.of("Notice", "BookingEvent", "Booking", "Batch", "Account", "Store")) {
                em.createQuery("delete from " + type).executeUpdate();
            }
            assertNotNull(em.find(Gate.class, 1L), "startup should create the allocation gate");
            north = store("北区面包房");
            south = store("南区咖啡店");
            baker = account("baker", north);
            barista = account("barista", south);
            a = account("studentA", null);
            b = account("studentB", null);
            c = account("studentC", null);
            d = account("studentD", null);
        });
    }

    @Test
    void sweepAndReserveDoNotHydrateUnrelatedHistory() {
        tx.executeWithoutResult(status -> {
            for (int i=0;i<100;i++) {
                Batch past=new BatchForm("旧批次","bread","面包","小麦",100,200,1,
                        T.minusSeconds(900),T.minusSeconds(600),T.minusSeconds(300))
                        .toEntity(north,T.minusSeconds(1200));
                em.persist(past);
                Booking old=new Booking();
                old.studentId=a;
                old.batchId=past.id;
                old.status="CANCELLED";
                old.createdAt=old.updatedAt=T.minusSeconds(1100);
                em.persist(old);
            }
        });
        long fresh=standardBatch(north);
        var stats=em.getEntityManagerFactory().unwrap(org.hibernate.SessionFactory.class).getStatistics();
        boolean enabled=stats.isStatisticsEnabled();
        stats.setStatisticsEnabled(true);
        stats.clear();
        try {
            engine.sweep();
            assertEquals(0,stats.getEntityStatistics(Batch.class.getName()).getLoadCount());
            assertEquals(0,stats.getEntityStatistics(Booking.class.getName()).getLoadCount());
            engine.reserve(a,fresh);
            assertEquals(1,stats.getEntityStatistics(Batch.class.getName()).getLoadCount());
            assertEquals(0,stats.getEntityStatistics(Booking.class.getName()).getLoadCount());
        } finally {
            stats.setStatisticsEnabled(enabled);
        }
    }

    @Test
    void aDelayedSweepCannotReviveAQueueAfterAnEntireCooldown() {
        reserveEndingAt(north,T.minus(Duration.ofDays(20)));
        reserveEndingAt(south,T.minus(Duration.ofDays(10)));
        reserveEndingAt(north,T);
        clock.now=T.minusSeconds(120);
        Instant later=T.plus(Duration.ofDays(10));
        long future=batch(south,later,later.plusSeconds(60),later.plusSeconds(900));
        engine.reserve(b,future);
        engine.waitlist(a,future);
        engine.waitlist(c,future);
        clock.now=T.plus(Duration.ofDays(8));
        engine.sweep();
        assertEquals("EXPIRED",row(a,future).status);
        engine.cancel(b,row(b,future).id);
        assertEquals("OFFERED",row(c,future).status);
        engine.reserve(a,batch(north,later,later.plusSeconds(60),later.plusSeconds(900)));
    }

    @Test
    void twentyConcurrentStudentsCompeteForOneBox() throws Exception {
        int count = 20;
        List<Long> students = new ArrayList<>();
        tx.executeWithoutResult(status -> {
            for (int i = 0; i < count; i++) students.add(account("runner" + i, null));
        });
        long batchId = standardBatch(north);
        var pool = Executors.newFixedThreadPool(count);
        var ready = new CountDownLatch(count);
        var start = new CountDownLatch(1);
        List<Future<Boolean>> results = new ArrayList<>();
        try {
            for (long student : students) {
                results.add(pool.submit(() -> {
                    ready.countDown();
                    if (!start.await(30, TimeUnit.SECONDS)) throw new AssertionError("start timeout");
                    try {
                        engine.reserve(student, batchId);
                        return true;
                    } catch (RuleViolation ex) {
                        assertEquals(409, ex.httpStatus);
                        assertEquals("SOLD_OUT", ex.code);
                        return false;
                    }
                }));
            }
            assertTrue(ready.await(30, TimeUnit.SECONDS));
            start.countDown();
            int successes = 0;
            for (Future<Boolean> result : results) {
                if (result.get(45, TimeUnit.SECONDS)) successes++;
            }
            assertEquals(1, successes);
        } finally {
            start.countDown();
            pool.shutdownNow();
            assertTrue(pool.awaitTermination(30, TimeUnit.SECONDS));
        }
        assertEquals(1L, em.createQuery("select count(b) from Booking b", Long.class).getSingleResult());
        assertEquals(1L, events("RESERVED"));
    }

    @Test
    void cancelHandsOffInOrderAndALateConfirmationCannotStealTheNextOffer() {
        long batchId = standardBatch(north);
        reject(409, "STOCK_AVAILABLE", () -> engine.waitlist(a, batchId));
        engine.reserve(a, batchId);
        Booking first = row(a, batchId);
        engine.reserve(a, batchId);
        assertEquals(first.pickupCode, row(a, batchId).pickupCode);
        engine.waitlist(b, batchId);
        engine.waitlist(c, batchId);
        engine.waitlist(b, batchId);
        Booking second = row(b, batchId), third = row(c, batchId);
        assertEquals(1L, second.queueNo);
        assertEquals(2L, third.queueNo);
        assertEquals(2L, events("WAITING"));
        reject(403, "NOT_OWNER", () -> engine.cancel(b, first.id));

        clock.now = T.plusSeconds(180);
        engine.cancel(a, first.id);
        engine.cancel(a, first.id);
        assertEquals(1L, events("CANCELLED"));
        assertEquals("CANCELLED", row(a, batchId).status);
        assertEquals("OFFERED", row(b, batchId).status);
        assertEquals(T.plusSeconds(480), row(b, batchId).offerUntil);
        assertEquals("WAITING", row(c, batchId).status);
        reject(409, "SOLD_OUT", () -> engine.reserve(d, batchId));

        // No scheduler tick: the rejected request must commit the time-driven reassignment.
        clock.now = T.plusSeconds(480);
        reject(409, "OFFER_UNAVAILABLE", () -> engine.confirm(b, second.id));
        assertEquals("EXPIRED", row(b, batchId).status);
        assertEquals("OFFERED", row(c, batchId).status);
        assertEquals(T.plusSeconds(780), row(c, batchId).offerUntil);
        assertEquals(0L, events("NO_SHOW"));
        engine.confirm(c, third.id);
        engine.confirm(c, third.id);
        Booking confirmed = row(c, batchId);
        assertEquals("RESERVED", confirmed.status);
        assertTrue(confirmed.fromWaitlist);
        assertEquals(2L, confirmed.queueNo);
        assertTrue(confirmed.pickupCode.matches("[0-9]{8}"));
        assertNotEquals(first.pickupCode, confirmed.pickupCode);
        assertEquals(2L, events("RESERVED"));
    }

    @Test
    void offerDeadlineIsCappedAtCloseAndPendingEntriesExpireOnlyOnce() {
        long batchId = standardBatch(north);
        engine.reserve(a, batchId);
        engine.waitlist(b, batchId);
        engine.waitlist(c, batchId);
        clock.now = T.plusSeconds(18 * 60);
        engine.cancel(a, row(a, batchId).id);
        assertEquals(T.plusSeconds(20 * 60), row(b, batchId).offerUntil);
        clock.now = T.plusSeconds(20 * 60);
        engine.sweep();
        engine.sweep();
        assertEquals("EXPIRED", row(b, batchId).status);
        assertEquals("EXPIRED", row(c, batchId).status);
        assertEquals(2L, events("EXPIRED"));
        assertEquals(1L, events("OFFERED"));
        assertEquals(0L, events("NO_SHOW"));
        reject(409, "BATCH_CLOSED", () -> engine.reserve(d, batchId));
    }

    @Test
    void issuingStoreCanRedeemImmediatelyWithoutReleasingStockOrChargingTwice() {
        long batchId = standardBatch(north);
        engine.reserve(a, batchId);
        Booking cancelled = row(a, batchId);
        engine.cancel(a, cancelled.id);
        engine.reserve(b, batchId);
        Booking active = row(b, batchId);
        reject(409, "CODE_INACTIVE", () -> engine.redeem(baker, cancelled.pickupCode));
        reject(403, "WRONG_STORE", () -> engine.redeem(barista, active.pickupCode));
        reject(403, "FORBIDDEN", () -> engine.redeem(b, active.pickupCode));
        assertTrue(engine.redeem(baker, active.pickupCode).paid());
        reject(409, "ALREADY_PICKED_UP", () -> engine.redeem(baker, active.pickupCode));
        reject(409, "SOLD_OUT", () -> engine.reserve(c, batchId));
        reject(409, "CANNOT_CANCEL", () -> engine.cancel(b, active.id));
        assertEquals(100_000 - 690, em.find(Account.class, b).balanceCents);
        assertEquals(clock.now, row(b, batchId).pickupAt);
        assertEquals("PICKED_UP", row(b, batchId).status);
        assertEquals(1L, events("PICKED_UP"));
        for (String detail : em.createQuery("select e.detail from BookingEvent e", String.class).getResultList()) {
            assertFalse(detail.contains(active.pickupCode));
            assertFalse(detail.contains(cancelled.pickupCode));
        }
    }

    @Test
    void waitlistedStudentCanCollectAsSoonAsPaymentIsConfirmed() {
        long batchId = standardBatch(north);
        engine.reserve(a, batchId);
        engine.waitlist(b, batchId);
        assertNull(row(b, batchId).pickupCode);
        engine.cancel(a, row(a, batchId).id);
        Booking offered = row(b, batchId);
        assertNull(offered.pickupCode);
        clock.now = T.plusSeconds(60);
        engine.confirm(b, offered.id);
        assertTrue(engine.redeem(baker, row(b, batchId).pickupCode).paid());
        assertEquals(clock.now, row(b, batchId).pickupAt);
        assertEquals(100_000 - 690, em.find(Account.class, b).balanceCents);
    }

    @Test
    void collectionRemainsOpenAfterBookingClosesAndUntilThePickupDeadline() {
        long atClose = standardBatch(north);
        long atEnd = standardBatch(north);
        engine.reserve(a, atClose);
        engine.reserve(a, atEnd);
        clock.now = T.plusSeconds(1200);
        engine.redeem(baker, row(a, atClose).pickupCode);
        clock.now = T.plusSeconds(3600).minusMillis(1);
        engine.redeem(baker, row(a, atEnd).pickupCode);
        assertEquals(2L, events("PICKED_UP"));
    }

    @Test
    void anUncollectedOrderExpiresAtPickupEndEvenWithoutTheScheduledSweep() {
        long batchId = standardBatch(north);
        engine.reserve(a, batchId);
        String code = row(a, batchId).pickupCode;
        clock.now = T.plusSeconds(3600);
        reject(409, "CODE_INACTIVE", () -> engine.redeem(baker, code));
        assertEquals("NO_SHOW", row(a, batchId).status);
        engine.sweep();
        assertEquals(1L, events("NO_SHOW"));
    }

    @Test
    void thirdMissAcrossStoresRevokesPendingClaimsButKeepsConfirmedOrdersUntilRecovery() {
        // Three different reservations, all made through the real service.
        reserveEndingAt(north, T.minus(Duration.ofDays(20)));
        reserveEndingAt(south, T.minus(Duration.ofDays(10)));
        long third = reserveEndingAt(north, T);
        assertEquals(2L, events("NO_SHOW"));

        clock.now = T.minusSeconds(120);
        long offered = standardBatch(south);
        long queued = standardBatch(north);
        long prior = batch(south, T.minusSeconds(60), T, T.plusSeconds(900));
        long free = standardBatch(south);
        engine.reserve(a, prior);
        engine.reserve(b, offered);
        engine.waitlist(a, offered);
        engine.waitlist(c, offered);
        engine.cancel(b, row(b, offered).id);
        engine.reserve(d, queued);
        engine.waitlist(a, queued);
        Booking invitation = row(a, offered);
        assertEquals("OFFERED", invitation.status);
        assertTrue(invitation.offerUntil.isAfter(T));

        clock.now = T;
        Instant resume = T.plus(Duration.ofDays(7));
        assertEquals(resume, reject(403, "NO_SHOW_COOLDOWN", () -> engine.confirm(a, invitation.id)).resumeAt);
        assertEquals("NO_SHOW", row(a, third).status);
        assertEquals("EXPIRED", row(a, offered).status);
        assertEquals("EXPIRED", row(a, queued).status);
        assertEquals("OFFERED", row(c, offered).status);
        assertEquals(3L, events("NO_SHOW"));
        reject(403, "NO_SHOW_COOLDOWN", () -> engine.reserve(a, free));
        reject(403, "NO_SHOW_COOLDOWN", () -> engine.waitlist(a, queued));
        engine.redeem(barista, row(a, prior).pickupCode);
        assertEquals("PICKED_UP", row(a, prior).status);

        long fresh = batch(north, resume.plusSeconds(600), resume.plusSeconds(900), resume.plusSeconds(1800));
        clock.now = resume.minusNanos(1);
        assertEquals(resume, reject(403, "NO_SHOW_COOLDOWN", () -> engine.reserve(a, fresh)).resumeAt);
        clock.now = resume;
        engine.reserve(a, fresh);
        assertEquals("RESERVED", row(a, fresh).status);
        assertEquals("EXPIRED", row(a, queued).status);
    }

    @Test
    void cancellationReassignmentAndTheirOutboxRowsRollBackTogether() {
        long batchId = standardBatch(north);
        engine.reserve(a, batchId);
        engine.waitlist(b, batchId);
        Booking original = row(a, batchId);
        tx.executeWithoutResult(status -> {
            engine.cancel(a, original.id);
            em.flush();
            assertEquals("OFFERED", row(b, batchId).status);
            assertEquals(1L, events("OFFERED"));
            status.setRollbackOnly();
        });
        assertEquals("RESERVED", row(a, batchId).status);
        assertEquals("WAITING", row(b, batchId).status);
        assertEquals(0L, events("CANCELLED"));
        assertEquals(0L, events("OFFERED"));
    }

    @Test
    void onlyTheOwningStoreCanWithdrawAndStudentsAreNotPenalised() {
        long batchId = standardBatch(north);
        engine.reserve(a, batchId);
        engine.waitlist(b, batchId);
        reject(403, "WRONG_STORE", () -> engine.withdraw(barista, batchId));

        engine.withdraw(baker, batchId);
        engine.withdraw(baker, batchId);

        tx.executeWithoutResult(status -> {
            assertNotNull(em.find(Batch.class, batchId).withdrawnAt);
            assertEquals("CANCELLED", row(a, batchId).status);
            assertEquals("CANCELLED", row(b, batchId).status);
            assertEquals(2, events("CANCELLED"));
            assertEquals(0, events("OFFERED"));
        });
        reject(409, "BATCH_WITHDRAWN", () -> engine.reserve(c, batchId));

        clock.now = T.plusSeconds(4000);
        engine.sweep();
        tx.executeWithoutResult(status -> assertEquals(0, events("NO_SHOW")));
    }

    @Test
    void deletingHidesAFinishedBatchButKeepsItsOrders() {
        long batchId = standardBatch(north);
        engine.reserve(a, batchId);
        reject(409, "BATCH_ACTIVE", () -> engine.hide(baker, batchId));

        engine.withdraw(baker, batchId);
        reject(403, "WRONG_STORE", () -> engine.hide(barista, batchId));
        engine.hide(baker, batchId);

        tx.executeWithoutResult(status -> {
            assertNotNull(em.find(Batch.class, batchId).hiddenAt);
            assertEquals("CANCELLED", row(a, batchId).status);
        });
    }

    @Test
    void editingLocksTheTermsOnceAStudentHasClaimedTheBatch() {
        long batchId = standardBatch(north);
        BatchForm renamed = new BatchForm("新名称", "bread", "新介绍", "小麦", 500, 1500, 1,
                T.plusSeconds(1200), T.plusSeconds(1800), T.plusSeconds(3600));
        reject(403, "WRONG_STORE", () -> engine.edit(barista, batchId, renamed));
        engine.edit(baker, batchId, renamed);
        engine.reserve(a, batchId);
        engine.waitlist(b, batchId);

        BatchForm cheaper = new BatchForm("新名称", "bread", "新介绍", "小麦", 400, 1500, 1,
                T.plusSeconds(1200), T.plusSeconds(1800), T.plusSeconds(3600));
        reject(409, "FIELDS_LOCKED", () -> engine.edit(baker, batchId, cheaper));
        engine.edit(baker, batchId, new BatchForm("新名称", "bread", "更多面包", "小麦", 500, 1500, 2,
                T.plusSeconds(1200), T.plusSeconds(1800), T.plusSeconds(3600)));

        tx.executeWithoutResult(status -> {
            assertEquals("更多面包", em.find(Batch.class, batchId).description);
            assertEquals(500, em.find(Batch.class, batchId).priceCents);
            assertEquals("OFFERED", row(b, batchId).status);
        });
    }

    @Test
    void relistingAWithdrawnBatchCreatesACleanListingOnce() {
        long batchId = standardBatch(north);
        BatchForm form = new BatchForm("重新上架", "bread", "面包", "小麦", 500, 1500, 1,
                T.plusSeconds(1500), T.plusSeconds(1800), T.plusSeconds(3600));
        engine.reserve(a, batchId);
        reject(409, "CANNOT_RELIST", () -> engine.relist(baker, batchId, form));

        engine.withdraw(baker, batchId);
        reject(403, "WRONG_STORE", () -> engine.relist(barista, batchId, form));
        long next = engine.relist(baker, batchId, form);
        reject(409, "CANNOT_RELIST", () -> engine.relist(baker, batchId, form));
        engine.reserve(a, next);

        tx.executeWithoutResult(status -> {
            assertNotNull(em.find(Batch.class, batchId).hiddenAt);
            assertEquals("CANCELLED", row(a, batchId).status);
            assertEquals("RESERVED", row(a, next).status);
        });
    }

    @Test
    void bookingIsRefusedUntilTheStartTime() {
        long batchId = standardBatch(north);
        engine.edit(baker, batchId, new BatchForm("当日面包", "bread", "面包", "小麦", 690, 1500, 1,
                T.plusSeconds(1200), T.plusSeconds(1800), T.plusSeconds(3600), T.plusSeconds(600)));
        reject(409, "BATCH_NOT_OPEN", () -> engine.reserve(a, batchId));
        reject(409, "BATCH_NOT_OPEN", () -> engine.waitlist(a, batchId));

        clock.now = T.plusSeconds(600);
        engine.reserve(a, batchId);
        tx.executeWithoutResult(status -> assertEquals("RESERVED", row(a, batchId).status));
    }

    @Test
    void relistingKeepsTheOldListingWhenAnOrderWasCollected() {
        long batchId = standardBatch(north);
        engine.reserve(a, batchId);
        clock.now = T.plusSeconds(1800);
        String code = tx.execute(status -> row(a, batchId).pickupCode);
        engine.redeem(baker, code);
        engine.withdraw(baker, batchId);
        BatchForm form = new BatchForm("重新上架", "bread", "面包", "小麦", 500, 1500, 1,
                T.plusSeconds(2400), T.plusSeconds(2700), T.plusSeconds(3600));
        engine.relist(baker, batchId, form);
        reject(409, "CANNOT_RELIST", () -> engine.relist(baker, batchId, form));

        tx.executeWithoutResult(status -> {
            assertNull(em.find(Batch.class, batchId).hiddenAt);
            assertEquals("PICKED_UP", row(a, batchId).status);
        });
    }

    @Test
    void walletPaysOnBookingAndRefundsOnCancellationAndWithdrawal() {
        long batchId = standardBatch(north);
        tx.executeWithoutResult(status -> em.find(Account.class, a).balanceCents = 0);
        reject(409, "INSUFFICIENT_BALANCE", () -> engine.reserve(a, batchId));
        reject(400, "INVALID_AMOUNT", () -> engine.topUp(a, 50));
        engine.topUp(a, 1000);
        tx.executeWithoutResult(status -> assertEquals(1L, events("TOPUP")));
        engine.reserve(a, batchId);
        engine.reserve(a, batchId);
        tx.executeWithoutResult(status -> assertEquals(310, em.find(Account.class, a).balanceCents));
        long id = tx.execute(status -> row(a, batchId).id);
        engine.cancel(a, id);
        engine.cancel(a, id);
        tx.executeWithoutResult(status -> assertEquals(1000, em.find(Account.class, a).balanceCents));

        long other = standardBatch(north);
        engine.reserve(a, other);
        engine.withdraw(baker, other);
        tx.executeWithoutResult(status -> assertEquals(1000, em.find(Account.class, a).balanceCents));
        tx.executeWithoutResult(status -> assertEquals(2L, events("REFUND")));
    }

    @Test
    void cancelledStudentsCanBookAgainAndRejoinAtTheBackOfTheQueue() {
        long batchId = standardBatch(north);
        engine.reserve(a, batchId);
        Booking first = tx.execute(status -> row(a, batchId));
        engine.cancel(a, first.id);
        engine.reserve(a, batchId);
        Booking again = tx.execute(status -> row(a, batchId));
        assertEquals(first.id, again.id);
        assertEquals("RESERVED", again.status);
        assertNotEquals(first.pickupCode, again.pickupCode);
        tx.executeWithoutResult(status -> assertEquals(100_000 - 690, em.find(Account.class, a).balanceCents));

        engine.waitlist(b, batchId);
        engine.waitlist(c, batchId);
        engine.cancel(b, tx.execute(status -> row(b, batchId)).id);
        engine.waitlist(b, batchId);
        tx.executeWithoutResult(status -> assertTrue(row(b, batchId).queueNo > row(c, batchId).queueNo));
    }

    @Test
    void refundShrinksAfterTheCutOffAndCancellingClosesBeforeServingEnds() {
        Instant close = T.plusSeconds(600), start = T.plusSeconds(1200), end = T.plusSeconds(3600);
        long half = batch(north, close, start, end);
        long none = batch(north, close, start, end);
        long late = batch(north, close, start, end);
        engine.reserve(a, half);
        engine.reserve(a, none);
        engine.reserve(a, late);

        clock.now = close;
        engine.cancel(a, tx.execute(status -> row(a, half)).id);
        tx.executeWithoutResult(status -> assertEquals(345, row(a, half).refundedCents));

        clock.now = start;
        engine.cancel(a, tx.execute(status -> row(a, none)).id);
        tx.executeWithoutResult(status -> assertEquals(0, row(a, none).refundedCents));

        clock.now = end.minusSeconds(900);
        long id = tx.execute(status -> row(a, late)).id;
        reject(409, "CANCEL_CLOSED", () -> engine.cancel(a, id));
        tx.executeWithoutResult(status -> assertEquals(100_000 - 3 * 690 + 345, em.find(Account.class, a).balanceCents));
    }

    @Test
    void finishedBatchesCanBeSoldAgainAndStayAsRecords() {
        long batchId = standardBatch(north);
        engine.reserve(a, batchId);
        BatchForm form = new BatchForm("面包", "bread", "说明", "含小麦", 690, 1800, 3,
                T.plusSeconds(7200), T.plusSeconds(7800), T.plusSeconds(9000));
        reject(409, "CANNOT_RELIST", () -> engine.relist(baker, batchId, form));

        clock.now = T.plusSeconds(3600);
        long first = engine.relist(baker, batchId, form);
        long second = engine.relist(baker, batchId, form);
        assertNotEquals(first, second);
        tx.executeWithoutResult(status -> {
            assertNull(em.find(Batch.class, batchId).hiddenAt);
            assertNull(em.find(Batch.class, batchId).relistedAt);
        });
    }

    @Test
    void severalFinishedBatchesAreDeletedTogetherOrNotAtAll() {
        long one = standardBatch(north), two = standardBatch(north);
        long live = batch(north, T.plusSeconds(7200), T.plusSeconds(7800), T.plusSeconds(9000));
        clock.now = T.plusSeconds(3600);
        reject(409, "BATCH_ACTIVE", () -> engine.hideAll(baker, java.util.List.of(one, live)));
        tx.executeWithoutResult(status -> assertNull(em.find(Batch.class, one).hiddenAt));
        engine.hideAll(baker, java.util.List.of(one, two));
        tx.executeWithoutResult(status -> {
            assertNotNull(em.find(Batch.class, one).hiddenAt);
            assertNotNull(em.find(Batch.class, two).hiddenAt);
        });
    }

    private long store(String name) {
        Store store = new Store();
        store.name = name;
        store.location = "校园";
        em.persist(store);
        return store.id;
    }

    private long account(String username, Long storeId) {
        Account user = new Account();
        user.username = user.name = username;
        user.storeId = storeId;
        user.role = storeId == null ? "STUDENT" : "MERCHANT";
        user.passwordHash = "unused-in-service-tests";
        user.balanceCents = 100_000;
        em.persist(user);
        return user.id;
    }

    private long standardBatch(long storeId) {
        return batch(storeId, T.plusSeconds(1200), T.plusSeconds(1800), T.plusSeconds(3600));
    }

    private long reserveEndingAt(long storeId, Instant end) {
        clock.now = end.minusSeconds(3600);
        long batchId = batch(storeId, end.minusSeconds(2400), end.minusSeconds(1800), end);
        engine.reserve(a, batchId);
        return batchId;
    }

    private long batch(long storeId, Instant close, Instant start, Instant end) {
        return tx.execute(status -> {
            Batch batch = new Batch();
            batch.storeId = storeId;
            batch.title = "当日面包";
            batch.category = "烘焙";
            batch.allergens = "小麦";
            batch.description = "测试批次";
            batch.priceCents = 690;
            batch.originalPriceCents = 1500;
            batch.capacity = 1;
            batch.closeAt = close;
            batch.pickupStart = start;
            batch.pickupEnd = end;
            em.persist(batch);
            return batch.id;
        });
    }

    private Booking row(long studentId, long batchId) {
        return em.createQuery("select b from Booking b where b.studentId = :student and b.batchId = :batch",
                        Booking.class).setParameter("student", studentId).setParameter("batch", batchId)
                .getSingleResult();
    }

    private long events(String type) {
        return em.createQuery("select count(e) from BookingEvent e where e.type = :type", Long.class)
                .setParameter("type", type).getSingleResult();
    }

    private static RuleViolation reject(int status, String code, Executable action) {
        RuleViolation ex = assertThrows(RuleViolation.class, action);
        assertEquals(status, ex.httpStatus);
        assertEquals(code, ex.code);
        return ex;
    }
}
