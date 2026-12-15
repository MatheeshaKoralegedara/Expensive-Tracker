package com.example.ExpensiveTracker.repository;

import com.example.ExpensiveTracker.model.GoalEntry;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface GoalEntryRepository extends JpaRepository<GoalEntry, Long> {

    List<GoalEntry> findByGoalIdOrderByDateDescIdDesc(Long goalId);

    /** A locking read sees entries saved by a request that this one had to wait for. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from GoalEntry e where e.goal.id = :goalId")
    List<GoalEntry> lockByGoalId(@Param("goalId") Long goalId);

    @Query("select e.goal.id, sum(e.amount) from GoalEntry e where e.goal.user.id = :userId group by e.goal.id")
    List<Object[]> sumByGoal(@Param("userId") Long userId);
}
