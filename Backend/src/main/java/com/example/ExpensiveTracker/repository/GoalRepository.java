package com.example.ExpensiveTracker.repository;

import com.example.ExpensiveTracker.model.Goal;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface GoalRepository extends JpaRepository<Goal, Long> {

    List<Goal> findByUserIdOrderById(Long userId);

    Optional<Goal> findByIdAndUserId(Long id, Long userId);

    /** Locked while its entries change, so two withdrawals at once cannot take out more than there is. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select g from Goal g where g.id = :id and g.user.id = :userId")
    Optional<Goal> lockOne(@Param("id") Long id, @Param("userId") Long userId);
}
