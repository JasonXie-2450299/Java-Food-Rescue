package foodrescue.core;

import jakarta.persistence.*;

@Entity
@Table(name="stores")
public class Store {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) public Long id;
    @Column(nullable=false) public String name;
    @Column(nullable=false) public String location;
}
