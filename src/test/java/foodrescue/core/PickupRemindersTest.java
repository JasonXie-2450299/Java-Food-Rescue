package foodrescue.core;

import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;

import java.time.Duration;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;

import static org.awaitility.Awaitility.await;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(properties={
    "spring.datasource.url=jdbc:h2:mem:api;DB_CLOSE_DELAY=-1;LOCK_TIMEOUT=20000",
    "foodrescue.jobs=false", "foodrescue.demo=true","spring.artemis.embedded.server-id=55"
})
@AutoConfigureMockMvc
class PickupRemindersTest {
    @Autowired DemoData data;
    @Autowired BookingEngine engine;
    @Autowired Outbox outbox;
    @Autowired EntityManager em;
    @Autowired AccountRepository accounts;
    @Autowired CampusClock clock;
    private Batch batch;
    private Booking booking;

    @BeforeEach
    void reserve() {
        data.reset();
        long student = accounts.findByUsername("lin").orElseThrow().id;
        batch = em.createQuery("select f from Batch f where f.title = '晚间面包盲盒'", Batch.class)
                .getSingleResult();
        engine.topUp(student, 5000);
        engine.reserve(student, batch.id);
        booking = em.createQuery("select b from Booking b where b.studentId = :id", Booking.class)
                .setParameter("id", student).getSingleResult();
    }

    @Test
    void repeatedScansAndJmsRedeliveryCreateOnlyOnePersonalReminder() {
        data.advance(29);
        assertTrue(reminders().isEmpty());
        data.advance(1);
        engine.sweep();
        assertEquals(1, reminders().size());
        BookingEvent event = reminders().get(0);
        assertEquals(booking.id, event.bookingId);
        assertEquals(booking.studentId, event.studentId);
        assertTrue(event.detail.contains(batch.title));
        assertTrue(event.detail.contains("春禾苑西点部"));
        String deadline = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss")
                .withZone(ZoneId.of("Asia/Shanghai")).format(batch.pickupEnd);
        assertTrue(event.detail.contains("北京时间 " + deadline));
        assertFalse(event.detail.contains(booking.pickupCode));

        outbox.relay();
        await().atMost(Duration.ofSeconds(12)).until(() -> notices(event).size() == 1);
        outbox.consume(event.id.toString());
        engine.sweep();
        assertEquals(1, reminders().size());
        assertEquals(1, notices(event).size());
        assertEquals(booking.studentId, notices(event).get(0).studentId);
        assertEquals(event.detail, notices(event).get(0).message);
    }

    @Test
    void jumpingAcrossTheWholeWindowDoesNotInviteALatePickup() {
        data.advance(60);
        assertEquals("NO_SHOW", em.find(Booking.class, booking.id).status);
        assertTrue(reminders().isEmpty());
    }

    @Test
    void earlyPickupSkipsTheSuggestedTimeReminderAndNeverBecomesAMiss() {
        engine.redeem(accounts.findByUsername("bakery").orElseThrow().id, booking.pickupCode);
        data.advance(30);
        assertTrue(reminders().isEmpty());
        data.advance(30);
        assertEquals("PICKED_UP", em.find(Booking.class, booking.id).status);
    }

    @Test
    void redemptionSuppressesAnUndeliveredReminder() {
        data.advance(30);
        BookingEvent event = reminders().get(0);
        engine.redeem(accounts.findByUsername("bakery").orElseThrow().id, booking.pickupCode);
        outbox.consume(event.id.toString());
        assertTrue(notices(event).isEmpty());
        assertTrue(em.find(BookingEvent.class, event.id).delivered);
    }

    @Test
    void lateDeliveryIsSuppressedEvenBeforeTheExpiryJobRuns() {
        data.advance(30);
        BookingEvent event = reminders().get(0);
        long previous = clock.offset();
        try {
            clock.restore(previous + 1800);
            assertEquals("RESERVED", em.find(Booking.class, booking.id).status);
            outbox.consume(event.id.toString());
            assertTrue(notices(event).isEmpty());
            assertTrue(em.find(BookingEvent.class, event.id).delivered);
        } finally {
            clock.restore(previous);
        }
    }

    private List<BookingEvent> reminders() {
        return em.createQuery("select e from BookingEvent e where e.type = 'PICKUP_REMINDER'", BookingEvent.class)
                .getResultList();
    }

    private List<Notice> notices(BookingEvent event) {
        return em.createQuery("select n from Notice n where n.eventId = :event", Notice.class)
                .setParameter("event", event.id).getResultList();
    }
}
