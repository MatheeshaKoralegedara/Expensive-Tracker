package com.example.ExpensiveTracker.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;

/** Money added to a goal, or taken out when the amount is negative. */
@Entity
@Table(name = "goal_entry")
@Getter
@NoArgsConstructor
public class GoalEntry {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "goal_id", nullable = false)
    private Goal goal;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal amount;

    @Column(nullable = false)
    private LocalDate date;

    public GoalEntry(Goal goal, BigDecimal amount, LocalDate date) {
        this.goal = goal;
        this.amount = amount;
        this.date = date;
    }
}
