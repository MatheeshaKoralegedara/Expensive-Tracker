package com.example.ExpensiveTracker.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;

/** Something the user is saving for. What has been saved is the sum of its {@link GoalEntry} rows. */
@Entity
@Table(name = "goal")
@Getter
@Setter
@NoArgsConstructor
public class Goal {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal target;

    /** When the user wants to reach it, or null. */
    @Column(name = "target_date")
    private LocalDate targetDate;

    @Column(name = "created_on", nullable = false, updatable = false)
    private LocalDate createdOn;
}
