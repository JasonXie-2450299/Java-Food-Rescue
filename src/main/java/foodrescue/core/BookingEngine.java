package foodrescue.core;

import foodrescue.booking.NoShowPolicy;
import foodrescue.booking.NoShowPolicy.Decision;
import foodrescue.booking.NoShowPolicy.NoShow;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;

/**
 * Every writer takes the allocation gate before reading the clock or any bookings.
 * This serializes even cross-store eligibility changes in the first release.
 * Rule violations are raised before applying the requested mutation, so expiration
 * and reassignment discovered on the way in can still commit. Infrastructure
 * failures must propagate and roll back the whole transaction.
 */
@Service
@Transactional(isolation = Isolation.READ_COMMITTED, noRollbackFor = RuleViolation.class)
public class BookingEngine {
    private static final String WAITING = "WAITING", OFFERED = "OFFERED", RESERVED = "RESERVED",
            PICKED_UP = "PICKED_UP", CANCELLED = "CANCELLED", EXPIRED = "EXPIRED", NO_SHOW = "NO_SHOW";
    private static final Duration OFFER_DURATION = Duration.ofMinutes(5);
    private static final DateTimeFormatter LOCAL_TIME = DateTimeFormatter
            .ofPattern("yyyy-MM-dd HH:mm:ss").withZone(ZoneId.of("Asia/Shanghai"));

    @PersistenceContext
    private EntityManager em;
    private final Clock clock;
    private final NoShowPolicy policy;
    private final EventLog events;
    private final SecureRandom random = new SecureRandom();

    public BookingEngine(Clock clock, NoShowPolicy policy, EventLog events) {
        this.clock = clock;
        this.policy = policy;
        this.events = events;
    }

    public void sweep() {
        begin();
    }

    public void reserve(long userId, long batchId) {
        apply(userId, batchId, false);
    }

    public void waitlist(long userId, long batchId) {
        apply(userId, batchId, true);
    }

    private void apply(long userId, long batchId, boolean joinQueue) {
        Round round = begin();
        requireRole(userId, "STUDENT");
        Batch batch = round.batches.get(batchId);
        if (batch == null) {
            throw new RuleViolation(404, "BATCH_NOT_FOUND", "找不到该批次。");
        }
        round.requireEligible(userId);
        round.requireOpen(batch);
        List<Booking> rows = round.rows(batchId);
        for (Booking row : rows) {
            if (row.studentId != userId) {
                continue;
            }
            // A repeat request must not change the original queue position or pickup code.
            if (joinQueue && row.fromWaitlist && active(row)) return;
            if (!joinQueue && RESERVED.equals(row.status)) return;
            throw conflict("ALREADY_PARTICIPATED", "每人每批只能参与一次，请查看我的预订。");
        }
        int free = round.remaining(batch);
        if (joinQueue && free > 0) {
            throw conflict("STOCK_AVAILABLE", "还有可订份数，请直接预订。");
        }
        if (!joinQueue && free <= 0) {
            throw conflict("SOLD_OUT", "本批次已售罄，可以选择加入候补。");
        }

        Booking row = new Booking();
        row.studentId = userId;
        row.batchId = batchId;
        row.createdAt = row.updatedAt = round.now;
        row.fromWaitlist = joinQueue;
        row.status = joinQueue ? WAITING : RESERVED;
        if (joinQueue) {
            row.queueNo = rows.stream().map(b -> b.queueNo).filter(Objects::nonNull)
                    .mapToLong(Long::longValue).max().orElse(0) + 1;
        } else {
            row.pickupCode = newPickupCode();
        }
        em.persist(row);
        round.log(row, joinQueue ? "已加入候补，排队序号为 " + row.queueNo + "。"
                : "预订成功，请在取餐时段到店领取。");
    }

    public void cancel(long userId, long bookingId) {
        Round round = begin();
        Booking row = ownedBooking(userId, bookingId);
        if (CANCELLED.equals(row.status)) return;
        Batch batch = round.batches.get(row.batchId);
        round.requireOpen(batch);
        String reason = switch (row.status) {
            case WAITING -> "已退出候补";
            case OFFERED -> "已放弃递补资格";
            case RESERVED -> "已取消预订";
            default -> throw conflict("CANNOT_CANCEL", "这条记录已结束，无法取消。");
        };
        round.transition(row, CANCELLED, reason, reason + "。");
        round.allocate(batch);
    }

    public void confirm(long userId, long bookingId) {
        Round round = begin();
        Booking row = ownedBooking(userId, bookingId);
        round.requireEligible(userId);
        round.requireOpen(round.batches.get(row.batchId));
        if (row.fromWaitlist && RESERVED.equals(row.status)) return;
        // begin() already expired any offer whose deadline is at or before this instant.
        if (!OFFERED.equals(row.status)) {
            throw conflict("OFFER_UNAVAILABLE", "当前没有可确认的递补资格。");
        }
        row.pickupCode = newPickupCode();
        round.transition(row, RESERVED, null, "递补已确认，请在取餐时段到店领取。");
    }

    public record Receipt(boolean ok, String title, int priceCents) {}

    public Receipt redeem(long userId, String pickupCode) {
        Round round = begin();
        Account merchant = requireRole(userId, "MERCHANT");
        String code = pickupCode == null ? "" : pickupCode.strip();
        if (!code.matches("[0-9]{8}")) {
            throw new RuleViolation(400, "INVALID_CODE", "请输入 8 位数字取餐码。");
        }
        Booking row = em.createQuery("select b from Booking b where b.pickupCode = :code", Booking.class)
                .setParameter("code", code).getResultList().stream().findFirst()
                .orElseThrow(() -> new RuleViolation(404, "CODE_NOT_FOUND", "取餐码不存在。"));
        Batch batch = round.batches.get(row.batchId);
        if (merchant.storeId == null || !merchant.storeId.equals(batch.storeId)) {
            throw new RuleViolation(403, "WRONG_STORE", "只能核销本店的预订。");
        }
        if (PICKED_UP.equals(row.status)) {
            throw conflict("ALREADY_PICKED_UP", "该订单已领取，不能重复核销。");
        }
        if (!RESERVED.equals(row.status)) {
            throw conflict("CODE_INACTIVE", "取餐码已失效。");
        }
        if (round.now.isBefore(batch.pickupStart) || !round.now.isBefore(batch.pickupEnd)) {
            throw conflict("OUTSIDE_PICKUP_WINDOW", "当前不在取餐时段内。");
        }
        // Keep the unique code on the historical row. It can never identify a later order.
        int changed = em.createQuery("""
                update Booking b set b.status = 'PICKED_UP', b.pickupAt = :now, b.updatedAt = :now
                where b.id = :id and b.status = 'RESERVED'
                """).setParameter("now", round.now).setParameter("id", row.id).executeUpdate();
        if (changed != 1) {
            throw conflict("CODE_INACTIVE", "该预订已无法核销。");
        }
        em.refresh(row); // bulk JPQL bypasses the persistence context
        round.log(row, "已到店领取，取餐码已核销。");
        return new Receipt(true,batch.title,batch.priceCents);
    }

    private Account requireRole(long userId, String role) {
        Account account = em.find(Account.class, userId);
        if (account == null || !role.equals(account.role)) {
            throw new RuleViolation(403, "FORBIDDEN", "当前账号没有操作权限。");
        }
        return account;
    }

    private Booking ownedBooking(long userId, long id) {
        requireRole(userId, "STUDENT");
        Booking row = em.find(Booking.class, id);
        if (row == null) throw new RuleViolation(404, "BOOKING_NOT_FOUND", "找不到该预订。");
        if (row.studentId != userId) {
            throw new RuleViolation(403, "NOT_OWNER", "只能操作本人的预订。");
        }
        return row;
    }

    private String newPickupCode() {
        for (int attempt = 0; attempt < 64; attempt++) {
            String code = String.format(Locale.ROOT, "%08d", random.nextInt(100_000_000));
            if (em.createQuery("select count(b) from Booking b where b.pickupCode = :code", Long.class)
                    .setParameter("code", code).getSingleResult() == 0) return code;
        }
        throw new IllegalStateException("Unable to allocate a unique pickup code");
    }

    private static RuleViolation conflict(String code, String message) {
        return new RuleViolation(409, code, message);
    }

    private static boolean active(Booking row) {
        return WAITING.equals(row.status) || OFFERED.equals(row.status) || RESERVED.equals(row.status);
    }

    private Round begin() {
        if (em.find(Gate.class, 1L, LockModeType.PESSIMISTIC_WRITE) == null) {
            throw new IllegalStateException("Allocation gate not initialized");
        }
        Round round = new Round(clock.instant());
        round.settle();
        return round;
    }

    /** One consistent view of time and managed entities, local to this command. */
    private final class Round {
        private final Instant now;
        private final Map<Long, Batch> batches = new LinkedHashMap<>();
        private final Map<Long, List<Booking>> byBatch = new HashMap<>();
        private final Map<Long, List<NoShow>> history = new HashMap<>();
        private final Map<Long, Decision> eligibility = new HashMap<>();

        Round(Instant now) {
            this.now = now;
        }

        void settle() {
            for (Batch batch : em.createQuery("select b from Batch b order by b.id", Batch.class).getResultList()) {
                batches.put(batch.id, batch);
            }
            List<Booking> overdue = new ArrayList<>();
            // Queue numbers are immutable, including after withdrawal or confirmation.
            for (Booking row : em.createQuery(
                    "select b from Booking b order by b.batchId, b.queueNo, b.id", Booking.class).getResultList()) {
                byBatch.computeIfAbsent(row.batchId, key -> new ArrayList<>()).add(row);
                Instant end = batches.get(row.batchId).pickupEnd;
                if (NO_SHOW.equals(row.status)) addMiss(row, end);
                if (RESERVED.equals(row.status) && !now.isBefore(end)) overdue.add(row);
            }

            // Settle in deadline order, even after downtime. An old queue position must
            // not revive if a complete cooldown elapsed before the next sweep.
            overdue.sort(Comparator.comparing((Booking b) -> batches.get(b.batchId).pickupEnd)
                    .thenComparing(b -> b.id));
            Map<Long, Instant> interruptedUntil = new HashMap<>();
            for (Booking row : overdue) {
                Instant end = batches.get(row.batchId).pickupEnd;
                addMiss(row, end);
                Decision atEnd = policy.evaluate(history.get(row.studentId), end);
                String text = "取餐时段已结束，未按时领取。";
                if (atEnd.canBook()) {
                    text += "本轮累计未取餐 " + atEnd.countedNoShows() + " 次，请在预订截止前及时取消。";
                } else {
                    Instant resume = atEnd.resumeAt().orElseThrow();
                    interruptedUntil.put(row.studentId, resume);
                    text += "本轮恢复申请时间为 " + LOCAL_TIME.format(resume) + "。";
                }
                transition(row, NO_SHOW, "逾期未取", text);
            }

            // No eligibility is cached until all stores' missed pickups have been recorded.
            for (Batch batch : batches.values()) {
                for (Booking row : rows(batch.id)) {
                    if (!WAITING.equals(row.status) && !OFFERED.equals(row.status)) continue;
                    Instant interruption = interruptedUntil.get(row.studentId);
                    String reason;
                    if (!decision(row.studentId).canBook()
                            || (interruption != null && row.createdAt.isBefore(interruption))) {
                        reason = "未取餐冷却限制";
                    } else if (!now.isBefore(batch.closeAt)) {
                        reason = "预订已截止";
                    } else if (OFFERED.equals(row.status) && !now.isBefore(row.offerUntil)) {
                        reason = "递补确认超时";
                    } else {
                        continue;
                    }
                    transition(row, EXPIRED, reason, "候补资格已失效，原因是" + reason + "。");
                }
                allocate(batch);
            }
        }

        private void addMiss(Booking row, Instant end) {
            history.computeIfAbsent(row.studentId, id -> new ArrayList<>())
                    .add(new NoShow(row.id.toString(), end));
        }

        private Decision decision(long userId) {
            return eligibility.computeIfAbsent(userId,
                    id -> policy.evaluate(history.getOrDefault(id, List.of()), now));
        }

        void requireEligible(long userId) {
            Decision result = decision(userId);
            if (!result.canBook()) {
                Instant resume = result.resumeAt().orElseThrow();
                throw new RuleViolation(403, "NO_SHOW_COOLDOWN",
                        "多次未取餐，暂停新申请。恢复时间为 " + LOCAL_TIME.format(resume) + "。", resume);
            }
        }

        void requireOpen(Batch batch) {
            if (!now.isBefore(batch.closeAt)) {
                throw conflict("BATCH_CLOSED", "已过预订截止时间。");
            }
        }

        List<Booking> rows(long batchId) {
            return byBatch.getOrDefault(batchId, List.of());
        }

        int remaining(Batch batch) {
            if (!now.isBefore(batch.closeAt)) return 0;
            int free = batch.capacity;
            for (Booking row : rows(batch.id)) {
                if (OFFERED.equals(row.status) || RESERVED.equals(row.status) || PICKED_UP.equals(row.status)) {
                    free--;
                }
            }
            return free;
        }

        void allocate(Batch batch) {
            int free = remaining(batch);
            if (free <= 0) return;
            Instant deadline = now.plus(OFFER_DURATION);
            if (batch.closeAt.isBefore(deadline)) deadline = batch.closeAt;
            for (Booking row : rows(batch.id)) {
                if (!WAITING.equals(row.status) || !decision(row.studentId).canBook()) continue;
                row.offerUntil = deadline;
                transition(row, OFFERED, null, "已为你保留一份，请在 " + LOCAL_TIME.format(deadline) + " 前确认。");
                if (--free == 0) break;
            }
        }

        void transition(Booking row, String status, String reason, String detail) {
            row.status = status;
            row.updatedAt = now;
            row.reason = reason;
            if (!OFFERED.equals(status)) row.offerUntil = null;
            log(row, detail);
        }

        void log(Booking row, String detail) {
            events.record(row, row.status, "【" + batches.get(row.batchId).title + "】" + detail, now);
        }
    }
}
