package com.example.ExpensiveTracker.repository;

import com.example.ExpensiveTracker.model.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {

    User findByUsername(String username);

    Optional<User> findByEmail(String email);

    Optional<User> findByEmailVerificationToken(String token);

    Optional<User> findByUsernameOrEmail(String username, String email);

    /**
     * Reserves the next verification email in one statement, so simultaneous requests send only one.
     * Returns 0 when one was sent after {@code cutoff} or the account is already verified.
     */
    @Transactional
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update User u set u.verificationSentAt = :now, u.emailVerificationToken = :token, "
        + "u.verificationCodeHash = :codeHash, u.verificationCodeAttempts = 0 "
        + "where u.id = :id and u.isEmailVerified = false "
        + "and (u.verificationSentAt is null or u.verificationSentAt < :cutoff)")
    int claimVerificationEmail(@Param("id") Long id, @Param("token") String token, @Param("codeHash") String codeHash,
                               @Param("now") LocalDateTime now, @Param("cutoff") LocalDateTime cutoff);

    @Transactional
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update User u set u.verificationSentAt = :sentAt where u.id = :id")
    void setVerificationSentAt(@Param("id") Long id, @Param("sentAt") LocalDateTime sentAt);

    /** Puts the earlier code back after a new email could not be sent. */
    @Transactional
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update User u set u.verificationSentAt = :sentAt, u.verificationCodeHash = :codeHash, "
        + "u.verificationCodeAttempts = :attempts where u.id = :id and u.isEmailVerified = false")
    void restoreVerificationCode(@Param("id") Long id, @Param("sentAt") LocalDateTime sentAt,
                                 @Param("codeHash") String codeHash, @Param("attempts") Integer attempts);

    /**
     * Uses up one try before the code is compared, in one statement, so simultaneous guesses
     * can't get past the limit. Returns 0 when no try is left.
     */
    @Transactional
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update User u set u.verificationCodeAttempts = coalesce(u.verificationCodeAttempts, 0) + 1 "
        + "where u.id = :id and coalesce(u.verificationCodeAttempts, 0) < :limit")
    int useCodeAttempt(@Param("id") Long id, @Param("limit") int limit);

}