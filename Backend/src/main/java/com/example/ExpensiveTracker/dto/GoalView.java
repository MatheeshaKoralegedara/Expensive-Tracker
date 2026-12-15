package com.example.ExpensiveTracker.dto;

import com.example.ExpensiveTracker.model.Goal;
import com.example.ExpensiveTracker.model.GoalEntry;

import java.math.BigDecimal;
import java.time.LocalDate;

public record GoalView(Long id, String name, BigDecimal target, LocalDate targetDate, LocalDate createdOn,
                       BigDecimal saved) {

    public static GoalView of(Goal goal, BigDecimal saved) {
        return new GoalView(goal.getId(), goal.getName(), goal.getTarget(), goal.getTargetDate(),
                goal.getCreatedOn(), saved);
    }

    public record Entry(Long id, BigDecimal amount, LocalDate date) {
        public static Entry of(GoalEntry entry) {
            return new Entry(entry.getId(), entry.getAmount(), entry.getDate());
        }
    }
}
