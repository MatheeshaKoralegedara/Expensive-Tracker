package com.example.ExpensiveTracker.model;

import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "user")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false)
    private String username;

    @Column(nullable = false)
    private String password;

    @Column(unique = true, nullable = false)
    private String email;

    @Column(nullable = false)
    private String firstName;

    @Column(nullable = false)
    private String lastName;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "is_email_verified", nullable = false)
    private Boolean isEmailVerified = false;

    @Column(name = "email_verification_token")
    private String emailVerificationToken;

    /** When the last verification email went out; null when none was delivered. */
    @Column(name = "verification_sent_at")
    private LocalDateTime verificationSentAt;

    /** BCrypt hash of the 6-digit code in the last verification email. */
    @Column(name = "verification_code_hash")
    private String verificationCodeHash;

    /** Tries used on that code; null counts as none. */
    @Column(name = "verification_code_attempts")
    private Integer verificationCodeAttempts;

    @Column(name = "weekly_budget", nullable = false, precision = 10, scale = 2)
    private BigDecimal weeklyBudget = BigDecimal.ZERO;

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
        if (weeklyBudget == null) {
            weeklyBudget = BigDecimal.ZERO;
        }
    }

}
