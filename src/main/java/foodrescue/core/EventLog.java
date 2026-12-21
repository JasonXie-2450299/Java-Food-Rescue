package foodrescue.core;

import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import java.time.Instant;

/** The booking changes and their outbox rows share the same database transaction. */
@Component
public class EventLog {
    private final EntityManager em;
    public EventLog(EntityManager em) { this.em = em; }

    @Transactional(propagation=Propagation.MANDATORY)
    public void record(Booking booking, String type, String detail, Instant now) {
        BookingEvent event = new BookingEvent();
        event.batchId = booking.batchId;
        event.bookingId = booking.id;
        event.studentId = booking.studentId;
        event.type = type;
        event.detail = detail;
        event.createdAt = now;
        em.persist(event);
    }
}
