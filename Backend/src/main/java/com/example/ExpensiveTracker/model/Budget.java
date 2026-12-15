package com.example.ExpensiveTracker.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;

/** A monthly spending limit. It applies to every month until it is changed. */
@Entity
@Table(name = "budget", uniqueConstraints =
        @UniqueConstraint(name = "uk_budget_user_category", columnNames = {"user_id", "category"}))
@Getter
@Setter
@NoArgsConstructor
public class Budget {

    /** Stored as the category of the limit on all spending. */
    public static final String OVERALL = "*";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(nullable = false, length = 50)
    private String category;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal amount;

    public Budget(User user, String category) {
        this.user = user;
        this.category = category;
    }
}
