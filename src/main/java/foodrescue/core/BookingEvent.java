package foodrescue.core;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name="booking_events", indexes={
    @Index(name="idx_pending_events",columnList="delivered,last_sent_at"),
    @Index(name="idx_booking_event_type",columnList="booking_id,type")
})
public class BookingEvent {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) public Long id;
    public Long bookingId;
    public Long batchId;
    public Long studentId;
    @Column(nullable=false,length=32) public String type;
    @Column(nullable=false,length=512) public String detail;
    @Column(nullable=false) public Instant createdAt;
    public Instant lastSentAt;
    public boolean delivered;
}
