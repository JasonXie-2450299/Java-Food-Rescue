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
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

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
    private static final Duration CANCEL_MARGIN = Duration.ofMinutes(15);
    private static final String WITHDRAWN_REASON = "商家已下架";
    private static final int MAX_TOPUP_CENTS = 50_000, MAX_BALANCE_CENTS = 200_000;
    private static final DateTimeFormatter LOCAL_TIME = DateTimeFormatter
            .ofPattern("yyyy-MM-dd HH:mm:ss").withZone(ZoneId.of("Asia/Shanghai"));

    @PersistenceContext
    private EntityManager em;
    private final Clock clock;
    private final NoShowPolicy policy;
    private final EventLog events;
    private final PickupReminders reminders;
    private final SecureRandom random = new SecureRandom();

    public BookingEngine(Clock clock, NoShowPolicy policy, EventLog events, PickupReminders reminders) {
        this.clock = clock;
        this.policy = policy;
        this.events = events;
        this.reminders = reminders;
    }

    public void sweep() {
        Round round = begin();
        reminders.issueDue(round.now);
    }

    public void topUp(long userId, int amountCents) {
        Round round = begin();
        Account student = requireRole(userId, "STUDENT");
        em.refresh(student);
        if (amountCents < 100 || amountCents > MAX_TOPUP_CENTS) {
            throw new RuleViolation(400, "INVALID_AMOUNT", "单次充值金额为 ¥1 至 ¥500。");
        }
        if (student.balanceCents + amountCents > MAX_BALANCE_CENTS) {
            throw conflict("BALANCE_LIMIT", "钱包余额最多为 ¥2000。");
        }
        round.record(student, null, "TOPUP", "钱包充值", amountCents);
        BookingEvent event = new BookingEvent();
        event.studentId = userId;
        event.type = "TOPUP";
        event.detail = "充值 ¥%.2f 已到账，当前余额 ¥%.2f。".formatted(amountCents / 100.0, student.balanceCents / 100.0);
        event.createdAt = round.now;
        em.persist(event);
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
        Batch batch = round.batch(batchId);
        if (batch == null) {
            throw new RuleViolation(404, "BATCH_NOT_FOUND", "找不到该批次。");
        }
        if (batch.withdrawnAt == null && batch.openAt != null && round.now.isBefore(batch.openAt)) {
            throw conflict("BATCH_NOT_OPEN", "该批次尚未开始预订。");
        }
        round.requireEligible(userId);
        round.requireOpen(batch);
        List<Booking> rows = round.rows(batchId);
        Booking previous = null;
        for (Booking row : rows) {
            if (row.studentId != userId) {
                continue;
            }
            if (CANCELLED.equals(row.status)) {
                previous = row;
                continue;
            }
            // A repeat request must not change the original queue position or pickup code.
            if (joinQueue && row.fromWaitlist && active(row)) return;
            if (!joinQueue && RESERVED.equals(row.status)) return;
            throw conflict("ALREADY_PARTICIPATED", "你已参与过该批次，请查看我的预订。");
        }
        int free = round.remaining(batch);
        if (joinQueue && free > 0) {
            throw conflict("STOCK_AVAILABLE", "还有可订份数，请直接预订。");
        }
        if (!joinQueue && free <= 0) {
            throw conflict("SOLD_OUT", "本批次已售罄，可以选择加入候补。");
        }

        if (!joinQueue) round.requireFunds(userId, batch.priceCents);

        Booking row = previous == null ? new Booking() : previous;
        row.studentId = userId;
        row.batchId = batchId;
        row.createdAt = row.updatedAt = round.now;
        row.fromWaitlist = joinQueue;
        row.status = joinQueue ? WAITING : RESERVED;
        row.queueNo = null;
        row.pickupCode = null;
        row.offerUntil = null;
        row.reason = null;
        row.paidCents = null;
        row.refundedCents = null;
        if (joinQueue) {
            row.queueNo = rows.stream().map(b -> b.queueNo).filter(Objects::nonNull)
                    .mapToLong(Long::longValue).max().orElse(0) + 1;
        } else {
            row.pickupCode = newPickupCode();
        }
        if (previous == null) em.persist(row);
        if (!joinQueue) round.charge(row, batch);
        round.log(row, joinQueue ? "已加入候补，排队序号为 " + row.queueNo + "。"
                : "预订成功，请在取餐时段到店领取。");
    }

    public void cancel(long userId, long bookingId) {
        Round round = begin();
        Booking row = ownedBooking(userId, bookingId);
        if (CANCELLED.equals(row.status)) return;
        Batch batch = round.batch(row.batchId);
        if (!RESERVED.equals(row.status)) {
            round.requireOpen(batch);
        } else if (!round.now.isBefore(cancelUntil(batch))) {
            throw conflict("CANCEL_CLOSED", "已超过可取消时间，请按时领取。");
        }
        String reason = switch (row.status) {
            case WAITING -> "已退出候补";
            case OFFERED -> "已放弃递补资格";
            case RESERVED -> "已取消预订";
            default -> throw conflict("CANNOT_CANCEL", "这条记录已结束，无法取消。");
        };
        round.transition(row, CANCELLED, reason, reason + "。");
        round.allocate(batch);
    }

    static Instant cancelUntil(Batch batch) {
        Instant late = batch.pickupEnd.minus(CANCEL_MARGIN);
        return late.isAfter(batch.closeAt) ? late : batch.closeAt;
    }

    public void withdraw(long userId, long batchId) {
        Round round = begin();
        Account merchant = requireRole(userId, "MERCHANT");
        Batch batch = round.batch(batchId);
        if (batch == null) {
            throw new RuleViolation(404, "BATCH_NOT_FOUND", "找不到该批次。");
        }
        if (merchant.storeId == null || !merchant.storeId.equals(batch.storeId)) {
            throw new RuleViolation(403, "WRONG_STORE", "只能下架本店的批次。");
        }
        if (batch.withdrawnAt != null) return;
        if (!round.now.isBefore(batch.pickupEnd)) {
            throw conflict("BATCH_ENDED", "取餐时段已结束，无需下架。");
        }
        batch.withdrawnAt = round.now;
        for (Booking row : round.rows(batchId)) {
            if (active(row)) {
                round.transition(row, CANCELLED, WITHDRAWN_REASON,
                        "商家已下架该餐品，你的预订或候补已取消，不计入未取餐次数。");
            }
        }
    }

    public void hide(long userId, long batchId) {
        hideAll(userId, List.of(batchId));
    }

    public void hideAll(long userId, List<Long> batchIds) {
        Round round = begin();
        Account merchant = requireRole(userId, "MERCHANT");
        List<Batch> batches = new ArrayList<>();
        for (long batchId : batchIds) {
            Batch batch = round.batch(batchId);
            if (batch == null) {
                throw new RuleViolation(404, "BATCH_NOT_FOUND", "找不到该批次。");
            }
            if (merchant.storeId == null || !merchant.storeId.equals(batch.storeId)) {
                throw new RuleViolation(403, "WRONG_STORE", "只能删除本店的批次。");
            }
            if (batch.hiddenAt == null && batch.withdrawnAt == null && round.now.isBefore(batch.pickupEnd)) {
                throw conflict("BATCH_ACTIVE", "该批次仍在进行中，请先下架。");
            }
            batches.add(batch);
        }
        for (Batch batch : batches) {
            if (batch.hiddenAt == null) batch.hiddenAt = round.now;
        }
    }

    public void edit(long userId, long batchId, BatchForm form) {
        Round round = begin();
        Account merchant = requireRole(userId, "MERCHANT");
        Batch batch = round.batch(batchId);
        if (batch == null) {
            throw new RuleViolation(404, "BATCH_NOT_FOUND", "找不到该批次。");
        }
        if (merchant.storeId == null || !merchant.storeId.equals(batch.storeId)) {
            throw new RuleViolation(403, "WRONG_STORE", "只能编辑本店的批次。");
        }
        round.requireOpen(batch);
        Batch next = form.toEntity(batch.storeId, round.now);
        boolean claimed = round.rows(batchId).stream()
                .anyMatch(row -> active(row) || PICKED_UP.equals(row.status));
        if (claimed) {
            boolean changesTerms = !batch.title.equals(next.title) || !batch.category.equals(next.category)
                    || !batch.allergens.equals(next.allergens) || batch.priceCents != next.priceCents
                    || batch.originalPriceCents != next.originalPriceCents || !batch.closeAt.equals(next.closeAt)
                    || !batch.pickupStart.equals(next.pickupStart) || !batch.pickupEnd.equals(next.pickupEnd)
                    || !java.util.Objects.equals(batch.openAt, next.openAt);
            if (changesTerms || next.capacity < batch.capacity) {
                throw conflict("FIELDS_LOCKED", "已有学生预订或候补，只能修改介绍或增加份数。请返回后重新编辑。");
            }
        }
        batch.title = next.title;
        batch.category = next.category;
        batch.description = next.description;
        batch.allergens = next.allergens;
        batch.priceCents = next.priceCents;
        batch.originalPriceCents = next.originalPriceCents;
        batch.capacity = next.capacity;
        batch.openAt = next.openAt;
        batch.closeAt = next.closeAt;
        batch.pickupStart = next.pickupStart;
        batch.pickupEnd = next.pickupEnd;
        round.allocate(batch);
    }

    public long relist(long userId, long batchId, BatchForm form) {
        Round round = begin();
        Account merchant = requireRole(userId, "MERCHANT");
        Batch old = round.batch(batchId);
        if (old == null) {
            throw new RuleViolation(404, "BATCH_NOT_FOUND", "找不到该批次。");
        }
        if (merchant.storeId == null || !merchant.storeId.equals(old.storeId)) {
            throw new RuleViolation(403, "WRONG_STORE", "只能重新上架本店的批次。");
        }
        boolean ended = !round.now.isBefore(old.pickupEnd);
        if (old.hiddenAt != null || (!ended && (old.withdrawnAt == null || old.relistedAt != null))) {
            throw conflict("CANNOT_RELIST", "该批次无法重新上架，请刷新列表。");
        }
        Batch next = form.toEntity(old.storeId, round.now);
        em.persist(next);
        if (!ended) {
            old.relistedAt = round.now;
            if (round.rows(batchId).stream().noneMatch(row -> PICKED_UP.equals(row.status))) {
                old.hiddenAt = round.now;
            }
        }
        return next.id;
    }

    public void confirm(long userId, long bookingId) {
        Round round = begin();
        Booking row = ownedBooking(userId, bookingId);
        round.requireEligible(userId);
        round.requireOpen(round.batch(row.batchId));
        if (row.fromWaitlist && RESERVED.equals(row.status)) return;
        // begin() already expired any offer whose deadline is at or before this instant.
        if (!OFFERED.equals(row.status)) {
            throw conflict("OFFER_UNAVAILABLE", "当前没有可确认的递补资格。");
        }
        Batch batch = round.batch(row.batchId);
        round.requireFunds(userId, batch.priceCents);
        row.pickupCode = newPickupCode();
        round.charge(row, batch);
        round.transition(row, RESERVED, null, "递补已确认，请在取餐时段到店领取。");
    }

    public record Receipt(boolean ok, String title, int priceCents, boolean paid) {}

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
        Batch batch = round.batch(row.batchId);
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
        return new Receipt(true,batch.title,batch.priceCents,row.paidCents != null);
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
        private final Map<Long, List<Booking>> byBatch = new HashMap<>();
        private final Map<Long, List<NoShow>> history = new HashMap<>();
        private final Map<Long, Decision> eligibility = new HashMap<>();

        Round(Instant now) {
            this.now = now;
        }

        Batch batch(long id) {
            return em.find(Batch.class, id);
        }

        void settle() {
            // Fetch the batch in the same query, so batch(id) is served by the persistence context.
            // Closed history and reservations not yet due do not enter this transaction.
            var pending = em.createQuery("""
                    select r,f from Booking r join Batch f on f.id=r.batchId
                    where r.status in ('WAITING','OFFERED')
                       or (r.status='RESERVED' and f.pickupEnd<=:now)
                    order by f.pickupEnd,r.id
                    """, Object[].class).setParameter("now",now).getResultList();
            if (pending.isEmpty()) return;
            List<Booking> overdue = new ArrayList<>();
            List<Booking> queues = new ArrayList<>();
            for (Object[] pair : pending) {
                Booking row = (Booking) pair[0];
                Batch batch = (Batch) pair[1];
                if (RESERVED.equals(row.status)) {
                    if (now.isBefore(batch.pickupEnd)) continue;
                    overdue.add(row);
                } else {
                    queues.add(row);
                }
                history.computeIfAbsent(row.studentId, ignored -> new ArrayList<>());
            }
            loadHistory(history.keySet());

            // Settle in deadline order, even after downtime. An old queue position must
            // not revive if a complete cooldown elapsed before the next sweep.
            Map<Long, Instant> interruptedUntil = new HashMap<>();
            for (Booking row : overdue) {
                Instant end = batch(row.batchId).pickupEnd;
                history.get(row.studentId).add(new NoShow(row.id.toString(), end));
                Decision atEnd = policy.evaluate(history.get(row.studentId), end);
                String text = "取餐时段已结束，未按时领取。";
                if (atEnd.canBook()) {
                    text += "本轮累计未取餐 " + atEnd.countedNoShows() + " 次，无法到店时请提前取消。";
                } else {
                    Instant resume = atEnd.resumeAt().orElseThrow();
                    interruptedUntil.put(row.studentId, resume);
                    text += "本轮恢复申请时间为 " + LOCAL_TIME.format(resume) + "。";
                }
                transition(row, NO_SHOW, "逾期未取", text);
            }

            // No eligibility is cached until all stores' missed pickups have been recorded.
            var released = new LinkedHashSet<Long>();
            for (Booking row : queues) {
                Batch batch = batch(row.batchId);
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
                if (OFFERED.equals(row.status) && now.isBefore(batch.closeAt)) released.add(batch.id);
                transition(row, EXPIRED, reason, "候补资格已失效，原因是" + reason + "。");
            }
            // A waiting entry never holds stock. Only a released offer (or an explicit
            // cancellation in cancel()) can create a free place on an open batch.
            for (long id : released) allocate(batch(id));
        }

        private void loadHistory(Set<Long> ids) {
            if (ids.isEmpty()) return;
            // Do not truncate to 30 days. A past cooldown changes which later misses count.
            for (Object[] r : em.createQuery("""
                    select b.studentId,b.id,f.pickupEnd from Booking b join Batch f on f.id=b.batchId
                    where b.status='NO_SHOW' and b.studentId in :ids
                    """,Object[].class).setParameter("ids",ids).getResultList()) {
                history.get((Long)r[0]).add(new NoShow(r[1].toString(), (Instant)r[2]));
            }
        }

        private Decision decision(long userId) {
            if (!history.containsKey(userId)) {
                history.put(userId, new ArrayList<>());
                loadHistory(Set.of(userId));
            }
            return eligibility.computeIfAbsent(userId, id -> policy.evaluate(history.get(id), now));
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
            if (batch.withdrawnAt != null) {
                throw conflict("BATCH_WITHDRAWN", "商家已下架该批次。");
            }
            if (!now.isBefore(batch.closeAt)) {
                throw conflict("BATCH_CLOSED", "已过预订截止时间。");
            }
        }

        List<Booking> rows(long batchId) {
            return byBatch.computeIfAbsent(batchId, id -> em.createQuery("""
                    select b from Booking b where b.batchId=:id order by b.queueNo,b.id
                    """, Booking.class).setParameter("id", id).getResultList());
        }

        int remaining(Batch batch) {
            if (batch.withdrawnAt != null || !now.isBefore(batch.closeAt)) return 0;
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

        void requireFunds(long userId, int cents) {
            Account student = em.find(Account.class, userId);
            em.refresh(student);
            if (student.balanceCents < cents) {
                throw conflict("INSUFFICIENT_BALANCE", "钱包余额不足，请先充值。");
            }
        }

        void charge(Booking row, Batch batch) {
            row.paidCents = batch.priceCents;
            record(em.find(Account.class, row.studentId), row.id, "PAYMENT", batch.title, -batch.priceCents);
        }

        void record(Account student, Long bookingId, String type, String title, int cents) {
            student.balanceCents += cents;
            WalletEntry entry = new WalletEntry();
            entry.studentId = student.id;
            entry.bookingId = bookingId;
            entry.type = type;
            entry.title = title;
            entry.amountCents = cents;
            entry.balanceCents = student.balanceCents;
            entry.createdAt = now;
            em.persist(entry);
        }

        void transition(Booking row, String status, String reason, String detail) {
            int refund = 0;
            if (CANCELLED.equals(status) && row.paidCents != null && row.refundedCents == null) {
                Batch batch = batch(row.batchId);
                int percent = WITHDRAWN_REASON.equals(reason) || now.isBefore(batch.closeAt) ? 100
                        : now.isBefore(batch.pickupStart) ? 50 : 0;
                row.refundedCents = row.paidCents * percent / 100;
                if (row.refundedCents > 0) {
                    Account student = em.find(Account.class, row.studentId);
                    em.refresh(student);
                    record(student, row.id, "REFUND", batch.title, row.refundedCents);
                    refund = row.refundedCents;
                } else {
                    detail += "取餐已开始，本次不退款，不计入未取餐次数。";
                }
            }
            row.status = status;
            row.updatedAt = now;
            row.reason = reason;
            if (!OFFERED.equals(status)) row.offerUntil = null;
            log(row, detail);
            if (refund > 0) {
                events.record(row, "REFUND", "【%s】退款 ¥%.2f 已到账钱包。".formatted(batch(row.batchId).title, refund / 100.0), now);
            }
        }

        void log(Booking row, String detail) {
            events.record(row, row.status, "【" + batch(row.batchId).title + "】" + detail, now);
        }
    }
}
