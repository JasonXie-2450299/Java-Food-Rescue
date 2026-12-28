package foodrescue.core;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name="food_batches", indexes={
    @Index(name="idx_store_close", columnList="store_id,close_at"),
    @Index(name="idx_batch_close", columnList="close_at"),
    @Index(name="idx_pickup_end", columnList="pickup_end")})
public class Batch {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) public Long id;
    @Column(nullable=false) public Long storeId;
    @Column(nullable=false, length=50) public String title;
    @Column(nullable=false, length=16) public String category;
    @Column(nullable=false, length=300) public String description;
    @Column(nullable=false, length=150) public String allergens;
    public int priceCents;
    public int originalPriceCents;
    public int capacity;
    public Instant openAt;
    @Column(nullable=false) public Instant closeAt;
    /** Suggested pickup time, used for reminders and the partial refund cutoff. */
    @Column(nullable=false) public Instant pickupStart;
    @Column(nullable=false) public Instant pickupEnd;
    public Instant withdrawnAt;
    public Instant hiddenAt;
    public Instant relistedAt;
}
