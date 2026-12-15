package com.example.ExpensiveTracker.repository;

import com.example.ExpensiveTracker.model.RecurringExpense;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface RecurringExpenseRepository extends JpaRepository<RecurringExpense, Long> {

    List<RecurringExpense> findByUserIdOrderByNextDateAscIdAsc(Long userId);

    // The locks make a second tab wait, and then see that the due date has already moved on.

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from RecurringExpense r where r.user.id = :userId and r.autoAdd = true "
            + "and r.paused = false and r.nextDate <= :today order by r.id")
    List<RecurringExpense> lockDue(@Param("userId") Long userId, @Param("today") LocalDate today);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from RecurringExpense r where r.id = :id and r.user.id = :userId")
    Optional<RecurringExpense> lockOne(@Param("id") Long id, @Param("userId") Long userId);
}
