package foodrescue.core;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name="wallet_entries", indexes=@Index(name="idx_wallet_student",columnList="student_id,id"))
public class WalletEntry {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) public Long id;
    @Column(nullable=false) public Long studentId;
    public Long bookingId;
    @Column(nullable=false, length=16) public String type;
    @Column(nullable=false, length=128) public String title;
    @Column(nullable=false) public int amountCents;
    @Column(nullable=false) public int balanceCents;
    @Column(nullable=false) public Instant createdAt;
}
