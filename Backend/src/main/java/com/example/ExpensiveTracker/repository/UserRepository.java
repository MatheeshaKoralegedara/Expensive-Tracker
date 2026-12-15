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
    @Query("update User u set u.verificationSentAt = :now, u.emailVerificationToken = :token "
        + "where u.id = :id and u.isEmailVerified = false "
        + "and (u.verificationSentAt is null or u.verificationSentAt < :cutoff)")
    int claimVerificationEmail(@Param("id") Long id, @Param("token") String token,
                               @Param("now") LocalDateTime now, @Param("cutoff") LocalDateTime cutoff);

    @Transactional
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update User u set u.verificationSentAt = :sentAt where u.id = :id")
    void setVerificationSentAt(@Param("id") Long id, @Param("sentAt") LocalDateTime sentAt);

}