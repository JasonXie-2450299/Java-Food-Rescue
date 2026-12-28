package foodrescue.core;

import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

@Service
public class PickupReminders {
    static final String TYPE = "PICKUP_REMINDER";
    private static final DateTimeFormatter DEADLINE = DateTimeFormatter
            .ofPattern("yyyy-MM-dd HH:mm:ss").withZone(ZoneId.of("Asia/Shanghai"));

    private final EntityManager em;
    private final EventLog events;

    public PickupReminders(EntityManager em, EventLog events) {
        this.em = em;
        this.events = events;
    }

    /**
     * Called by BookingEngine.sweep while holding the allocation gate. The persisted
     * event, including one still awaiting JMS delivery, prevents repeat reminders.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void issueDue(Instant now) {
        var due = em.createQuery("""
                select b, f.title, f.pickupEnd, s.name
                from Booking b join Batch f on f.id = b.batchId join Store s on s.id = f.storeId
                where b.status = 'RESERVED' and f.pickupStart <= :now and f.pickupEnd > :now
                  and not exists (select e.id from BookingEvent e
                                  where e.bookingId = b.id and e.type = :type)
                """, Object[].class).setParameter("now", now).setParameter("type", TYPE).getResultList();
        for (Object[] row : due) {
            String text = "【%s】已到推荐取餐时间，请在北京时间 %s 前到%s出示取餐码领取。"
                    .formatted(row[1], DEADLINE.format((Instant) row[2]), row[3]);
            events.record((Booking) row[0], TYPE, text, now);
        }
    }
}
