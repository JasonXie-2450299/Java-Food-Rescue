package foodrescue.booking;

import foodrescue.booking.NoShowPolicy.Decision;
import foodrescue.booking.NoShowPolicy.NoShow;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

/** Standalone Java 17 checks. No framework or enabled JVM assertions required. */
public final class NoShowPolicyTest {
    private static final Instant T = Instant.parse("2026-12-21T10:00:00Z");
    private static final NoShowPolicy DEFAULT = new NoShowPolicy();
    private static int passed;

    public static void main(String[] args) {
        check("empty", allowed(0), DEFAULT.evaluate(List.of(), T));
        check("future ignored", allowed(0), DEFAULT.evaluate(List.of(
                new NoShow("A", T.plusNanos(1))), T));
        check("counter ages even without a new event", allowed(1), DEFAULT.evaluate(
                List.of(miss("A", -30), miss("B", -29)), T));
        check("open lower bound at the potential trigger", allowed(2), DEFAULT.evaluate(
                List.of(miss("A", -30), miss("B", -1), miss("C", 0)), T));
        check("one nanosecond inside and upper bound included", blocked(day(7)),
                DEFAULT.evaluate(List.of(new NoShow("A", day(-30).plusNanos(1)),
                        miss("B", -1), miss("C", 0)), T));

        var late = List.of(miss("shop3:C", 0), miss("shop1:A", -2),
                miss("shop2:B", -1), miss("shop1:A", -2));
        check("unordered across stores", blocked(day(7)), DEFAULT.evaluate(late, day(3)));
        check("replay has no side effects", blocked(day(7)), DEFAULT.evaluate(late, day(3)));
        check("duplicate booking IDs count once", allowed(2), DEFAULT.evaluate(
                List.of(miss("A", -1), miss("A", -1), miss("B", 0)), T));
        check("earliest conflicting deadline wins", blocked(day(6)), DEFAULT.evaluate(
                List.of(miss("A", 0), miss("B", -2), miss("A", -1), miss("C", -3)), T));
        check("distinct bookings with equal deadlines", blocked(day(7)), DEFAULT.evaluate(
                List.of(miss("A", 0), miss("B", 0), miss("C", 0), miss("D", 0)), T));
        check("trigger depends on events older than today's 30-day window", blocked(day(5)),
                DEFAULT.evaluate(List.of(miss("A", -31), miss("B", -5), miss("C", -2)), T));

        var rounds = List.of(miss("A", -2), miss("B", -1), miss("C", 0),
                miss("D", 1), miss("E", 2), miss("F", 3),
                miss("G", 7), miss("H", 8), miss("I", 9));
        check("cooldown is not extended", blocked(day(7)),
                DEFAULT.evaluate(rounds, day(7).minusNanos(1)));
        check("exact recovery clears the old round", allowed(0), DEFAULT.evaluate(late, day(7)));
        check("a miss at recovery counts", allowed(1), DEFAULT.evaluate(rounds, day(7)));
        check("in-cooldown misses discarded", allowed(2), DEFAULT.evaluate(rounds, day(8)));
        check("independent second round", blocked(day(16)), DEFAULT.evaluate(rounds, day(9)));
        check("second recovery", allowed(0), DEFAULT.evaluate(rounds, day(16)));

        evidence("filter expired entries", List.of("B"),
                List.of(miss("A", -30), miss("B", -29)), T);
        evidence("simultaneous triggers use booking sequence", List.of("2","9","10"),
                List.of(miss("11",0),miss("10",0),miss("2",0),miss("9",0)),T);
        evidence("retain original trigger beyond rolling window", List.of("A","B","C"),
                List.of(miss("A",-31),miss("B",-5),miss("C",-2),miss("D",-1)),T);
        evidence("post recovery starts a new round",List.of("G"),rounds,day(7));
        evidence("only the active cooldown",List.of("G","H","I"),rounds,day(10));
        evidence("recovery hides past triggers",List.of(),rounds,day(16));

        var custom = new NoShowPolicy(2, Duration.ofHours(1), Duration.ofMinutes(15));
        check("custom window", allowed(1), custom.evaluate(
                List.of(new NoShow("A", T.minusSeconds(3600)), miss("B", 0)), T));
        check("custom threshold and cooldown", blocked(T.plusSeconds(900)), custom.evaluate(
                List.of(new NoShow("A", T.minusSeconds(3599)), miss("B", 0)), T));
        reject("threshold", () -> new NoShowPolicy(0, Duration.ofDays(1), Duration.ofDays(1)));
        reject("window", () -> new NoShowPolicy(1, Duration.ZERO, Duration.ofDays(1)));
        reject("cooldown", () -> new NoShowPolicy(1, Duration.ofDays(1), Duration.ofSeconds(-1)));
        reject("blank booking ID", () -> new NoShow(" ", T));
        System.out.println("NoShowPolicy: " + passed + " checks passed.");
    }

    private static Instant day(int offset) {
        return T.plus(Duration.ofDays(offset));
    }

    private static void evidence(String name,List<String> expected,List<NoShow> misses,Instant at) {
        List<String> actual=DEFAULT.assess(misses,at).roundBookingIds();
        if (!expected.equals(actual)) throw new AssertionError(name + ": expected " + expected + ", got " + actual);
        passed++;
    }

    private static NoShow miss(String id, int offset) {
        return new NoShow(id, day(offset));
    }

    private static Decision allowed(int count) {
        return new Decision(true, count, Optional.empty());
    }

    private static Decision blocked(Instant end) {
        return new Decision(false, 0, Optional.of(end));
    }

    private static void check(String name, Decision expected, Decision actual) {
        if (!expected.equals(actual)) {
            throw new AssertionError(name + ": expected " + expected + ", got " + actual);
        }
        passed++;
    }

    private static void reject(String name, Runnable action) {
        try {
            action.run();
        } catch (IllegalArgumentException expected) {
            passed++;
            return;
        }
        throw new AssertionError("Expected invalid " + name + " to be rejected");
    }
}
