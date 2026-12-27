package foodrescue.core;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name="bookings",
    uniqueConstraints=@UniqueConstraint(name="uq_student_per_batch",columnNames={"batch_id","student_id"}),
    indexes={@Index(name="idx_waitlist",columnList="batch_id,status,queue_no"),
             @Index(name="idx_active_batches",columnList="status,batch_id"),
             @Index(name="idx_student_history",columnList="student_id,status")})
public class Booking {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) public Long id;
    @Column(nullable=false) public Long batchId;
    @Column(nullable=false) public Long studentId;
    @Column(nullable=false, length=16) public String status;
    public Long queueNo;
    public Instant offerUntil;
    @Column(unique=true, length=8) public String pickupCode;
    public String reason;
    @Column(nullable=false) public Instant createdAt;
    @Column(nullable=false) public Instant updatedAt;
    public Instant pickupAt;
    public boolean fromWaitlist;
    public Integer paidCents;
    public Integer refundedCents;
}
