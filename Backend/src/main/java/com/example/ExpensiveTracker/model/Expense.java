package com.example.ExpensiveTracker.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.BatchSize;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.LinkedHashSet;
import java.util.Set;


@Entity
@Data
@NoArgsConstructor
@AllArgsConstructor
public class Expense {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String title;

    @Column(precision = 12, scale = 2)
    private BigDecimal amount;

    private String category;
    private LocalDate date;

    /** Cash, Card or Bank transfer; null when not recorded. */
    @Column(name = "payment_method", length = 20)
    private String paymentMethod;

    @Column(length = 500)
    private String note;

    // Batched, so a page of expenses loads its tags in one extra query rather than one each.
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "expense_tag", joinColumns = @JoinColumn(name = "expense_id"))
    // Not null, so that the table gets a primary key. Aiven's MySQL refuses tables without one.
    @Column(name = "tag", length = 30, nullable = false)
    @BatchSize(size = 100)
    @EqualsAndHashCode.Exclude
    private Set<String> tags = new LinkedHashSet<>();

    // Never serialise the owner: it would expose the password hash and verification token.
    @JsonIgnore
    @ToString.Exclude
    @EqualsAndHashCode.Exclude
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    private User user;
}
