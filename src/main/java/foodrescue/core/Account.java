package foodrescue.core;

import jakarta.persistence.*;

@Entity
@Table(name="accounts")
public class Account {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) public Long id;
    @Column(nullable=false, unique=true, length=24) public String username;
    @Column(nullable=false, length=24) public String name;
    @Column(nullable=false, length=128) public String passwordHash;
    @Column(nullable=false, length=16) public String role;
    public Long storeId;
    public boolean demoAccount;
    @Column(nullable=false) @org.hibernate.annotations.ColumnDefault("0") public int balanceCents;
}
