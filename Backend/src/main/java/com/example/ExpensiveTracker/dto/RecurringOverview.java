package com.example.ExpensiveTracker.dto;

import com.example.ExpensiveTracker.model.Frequency;
import com.example.ExpensiveTracker.model.RecurringExpense;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * @param monthlyCost  what the active ones cost in an average month
 * @param dueThisMonth total still to come, or waiting, with a due date in this month
 * @param upcoming     what is waiting and what is due in the next 14 days, earliest first
 */
public record RecurringOverview(
        List<Item> items,
        BigDecimal monthlyCost,
        BigDecimal dueThisMonth,
        List<Bill> upcoming
) {
    public record Item(Long id, String title, BigDecimal amount, String category, String paymentMethod,
                       Frequency frequency, LocalDate nextDate, LocalDate endDate, boolean autoAdd,
                       boolean paused, boolean ended) {

        public static Item of(RecurringExpense r) {
            return new Item(r.getId(), r.getTitle(), r.getAmount(), r.getCategory(), r.getPaymentMethod(),
                    r.getFrequency(), r.getNextDate(), r.getEndDate(), r.isAutoAdd(), r.isPaused(),
                    r.hasEndedBy(r.getNextDate()));
        }
    }

    /**
     * @param payable whether the user can pay or skip it now: only the earliest date of a bill that
     *                is not added automatically
     * @param waiting how many due dates of this bill have arrived, counting this one; 0 if none has
     */
    public record Bill(Long id, String title, BigDecimal amount, String category, LocalDate date,
                       boolean payable, int waiting) {
    }
}
