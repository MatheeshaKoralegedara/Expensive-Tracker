package com.example.ExpensiveTracker.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;

/** A bill that comes back: rent, a subscription. Each time it is due it becomes an {@link Expense}. */
@Entity
@Table(name = "recurring_expense")
@Getter
@Setter
@NoArgsConstructor
public class RecurringExpense {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(nullable = false, length = 100)
    private String title;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal amount;

    @Column(nullable = false, length = 50)
    private String category;

    @Column(name = "payment_method", length = 20)
    private String paymentMethod;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10, columnDefinition = "varchar(10)")
    private Frequency frequency;

    /** The earliest due date that has not been added, paid or skipped. */
    @Column(name = "next_date", nullable = false)
    private LocalDate nextDate;

    /** Day of the month the bill is meant for; see {@link Frequency#next}. */
    @Column(name = "due_day", nullable = false)
    private int dueDay;

    /** Last day it can be due, or null when it has no end. */
    @Column(name = "end_date")
    private LocalDate endDate;

    /** True: saved as an expense on the due date. False: waits for the user to pay or skip it. */
    @Column(name = "auto_add", nullable = false)
    private boolean autoAdd;

    @Column(nullable = false)
    private boolean paused;

    /** A new next date also sets the day of the month for the dates after it. */
    public void reschedule(LocalDate date) {
        nextDate = date;
        dueDay = date.getDayOfMonth();
    }

    /** Moves on to the due date after the current one. */
    public void advance() {
        nextDate = after(nextDate);
    }

    public LocalDate after(LocalDate date) {
        return frequency.next(date, dueDay);
    }

    /** Whether it is due on or before {@code day}. */
    public boolean isDueBy(LocalDate day) {
        return !nextDate.isAfter(day) && !hasEndedBy(nextDate);
    }

    public boolean hasEndedBy(LocalDate date) {
        return endDate != null && date.isAfter(endDate);
    }
}
