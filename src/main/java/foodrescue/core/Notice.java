package foodrescue.core;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name="notifications", indexes=@Index(name="idx_inbox",columnList="student_id,created_at"))
public class Notice {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) public Long id;
    @Column(nullable=false,unique=true) public Long eventId;
    @Column(nullable=false) public Long studentId;
    @Column(nullable=false,length=512) public String message;
    @Column(nullable=false) public Instant createdAt;
    public boolean seen;
}
