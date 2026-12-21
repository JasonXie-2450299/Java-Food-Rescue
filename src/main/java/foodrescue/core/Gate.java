package foodrescue.core;

import jakarta.persistence.*;

@Entity
@Table(name="allocation_gate")
public class Gate {
    @Id public Long id;
    public long offsetSeconds;
}
