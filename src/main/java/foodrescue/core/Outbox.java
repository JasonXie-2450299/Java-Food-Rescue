package foodrescue.core;

import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import org.springframework.jms.annotation.JmsListener;
import org.springframework.jms.core.JmsTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.Instant;

/**
 * At-least-once relay. If the broker or process stops mid-flight, an unacknowledged
 * row becomes eligible again. Retry timing uses wall time, independent of demo time.
 */
@Service
public class Outbox {
    public static final String QUEUE = "foodrescue.notifications";
    private final EntityManager em;
    private final JmsTemplate jms;
    private final java.time.Clock clock;

    public Outbox(EntityManager em, JmsTemplate jms, java.time.Clock clock) {
        this.em=em;
        this.jms=jms;
        this.clock=clock;
    }

    @Scheduled(fixedDelayString="${foodrescue.relay-ms:1200}")
    @Transactional
    public void relay() {
        Instant sent = Instant.now();
        var pending = em.createQuery("""
            select e from BookingEvent e where e.delivered=false
              and (e.lastSentAt is null or e.lastSentAt < :before) order by e.id
            """, BookingEvent.class).setParameter("before",sent.minusSeconds(15))
                .setMaxResults(80).setLockMode(LockModeType.PESSIMISTIC_WRITE).getResultList();
        for (BookingEvent event : pending) {
            jms.convertAndSend(QUEUE, event.id.toString());
            event.lastSentAt = sent;
        }
    }

    @JmsListener(destination=QUEUE)
    @Transactional
    public void consume(String id) {
        BookingEvent event = em.find(BookingEvent.class, Long.parseLong(id), LockModeType.PESSIMISTIC_WRITE);
        if (event == null || event.delivered) return;
        event.delivered = true;
        // The student might have timed out or accepted while the listener was offline.
        if ("OFFERED".equals(event.type)) {
            Booking booking = em.find(Booking.class,event.bookingId);
            if (booking == null || !"OFFERED".equals(booking.status) ||
                    !clock.instant().isBefore(booking.offerUntil)) return;
        }
        Notice notice = new Notice();
        notice.eventId = event.id;
        notice.studentId = event.studentId;
        notice.message = event.detail;
        notice.createdAt = event.createdAt;
        em.persist(notice);
    }
}
