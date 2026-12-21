package foodrescue.core;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import org.springframework.stereotype.Component;

/** One shared campus clock. In local demo mode its offset can be advanced explicitly. */
@Component
public class CampusClock extends Clock {
    private volatile long offsetSeconds;
    @Override public ZoneId getZone() { return ZoneId.of("Asia/Shanghai"); }
    @Override public Instant instant() { return Instant.now().plusSeconds(offsetSeconds); }
    @Override public Clock withZone(ZoneId zone) {
        return Clock.offset(Clock.system(zone), java.time.Duration.ofSeconds(offsetSeconds));
    }
    long offset() { return offsetSeconds; }
    void restore(long offsetSeconds) { this.offsetSeconds=offsetSeconds; }
}
