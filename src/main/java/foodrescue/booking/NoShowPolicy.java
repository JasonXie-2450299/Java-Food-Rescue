package foodrescue.booking;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Deque;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

/**
 * Stateless eligibility check for a new reservation, joining a waitlist,
 * accepting an offer or assigning one. Existing pickups are unaffected.
 *
 * <p>Supply one student's complete, final NO_SHOW history across all stores.
 * Do not prefilter to the last 30 days: older events can determine a cooldown
 * or reset the count within that period. Replay uses the pickup window end,
 * never the time a scheduled job happened to mark the booking as missed.
 */
public final class NoShowPolicy {
    public record NoShow(String bookingId, Instant windowEnd) {
        public NoShow {
            if (Objects.requireNonNull(bookingId, "bookingId").isBlank()) {
                throw new IllegalArgumentException("bookingId must not be blank");
            }
            Objects.requireNonNull(windowEnd, "windowEnd");
        }
    }

    /** Count is for the current round only. resumeAt is present only during a cooldown. */
    public record Decision(boolean canBook, int countedNoShows, Optional<Instant> resumeAt) {}

    /** The current round, or the exact orders that triggered a still-active cooldown. */
    public record Assessment(Decision decision, List<String> roundBookingIds) {}

    private final int threshold;
    private final Duration window;
    private final Duration cooldown;

    public NoShowPolicy() {
        this(3, Duration.ofDays(30), Duration.ofDays(7));
    }

    public NoShowPolicy(int threshold, Duration window, Duration cooldown) {
        if (threshold < 1) {
            throw new IllegalArgumentException("threshold must be positive");
        }
        this.threshold = threshold;
        this.window = positive(window, "window");
        this.cooldown = positive(cooldown, "cooldown");
    }

    private static Duration positive(Duration duration, String name) {
        if (Objects.requireNonNull(duration, name).isNegative() || duration.isZero()) {
            throw new IllegalArgumentException(name + " must be positive");
        }
        return duration;
    }

    /**
     * At time t, count eligible events in (t - window, t]. A triggering event
     * consumes the whole round and starts a cooldown [t, t + cooldown).
     * All durations are elapsed time. No local date or system clock is used.
     */
    public Decision evaluate(Iterable<NoShow> history, Instant now) {
        return assess(history, now).decision();
    }

    public Assessment assess(Iterable<NoShow> history, Instant now) {
        Objects.requireNonNull(now, "now");
        Map<String, Instant> byBooking = new HashMap<>();
        for (NoShow event : Objects.requireNonNull(history, "history")) {
            if (!event.windowEnd().isAfter(now)) {
                // Stable under replays and input order, including conflicting duplicates.
                byBooking.merge(event.bookingId(), event.windowEnd(),
                        (a, b) -> a.isBefore(b) ? a : b);
            }
        }

        // The allocation engine processes simultaneous deadlines in numeric ID order.
        var misses = new ArrayList<NoShow>(byBooking.size());
        byBooking.forEach((id, end) -> misses.add(new NoShow(id, end)));
        misses.sort(Comparator.comparing(NoShow::windowEnd)
                .thenComparingInt(miss -> miss.bookingId().length()).thenComparing(NoShow::bookingId));

        Deque<NoShow> round = new ArrayDeque<>();
        Instant resumeAt = null;
        for (NoShow miss : misses) {
            Instant end = miss.windowEnd();
            if (resumeAt != null && end.isBefore(resumeAt)) {
                continue; // A missed pickup during cooldown never extends the penalty.
            }
            expire(round, end);
            round.addLast(miss);
            if (round.size() == threshold) {
                resumeAt = end.plus(cooldown);
                if (now.isBefore(resumeAt)) {
                    // Later misses through 'now' cannot affect the active suspension.
                    return assessment(new Decision(false, 0, Optional.of(resumeAt)), round);
                }
                round.clear();
            }
        }

        expire(round, now);
        return assessment(new Decision(true, round.size(), Optional.empty()), round);
    }

    private static Assessment assessment(Decision decision, Deque<NoShow> round) {
        return new Assessment(decision, round.stream().map(NoShow::bookingId).toList());
    }

    private void expire(Deque<NoShow> round, Instant at) {
        while (!round.isEmpty() && Duration.between(round.getFirst().windowEnd(), at).compareTo(window) >= 0) {
            round.removeFirst();
        }
    }
}
