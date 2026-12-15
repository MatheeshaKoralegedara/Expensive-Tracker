package com.example.ExpensiveTracker.dto;

import com.example.ExpensiveTracker.model.Expense;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * Everything the dashboard shows for one month.
 *
 * @param total        all spending dated in the month
 * @param limit        overall monthly limit, or null when not set
 * @param comparison   spending against the month before
 * @param daily        one entry for every day of the month
 * @param categories   categories with spending or a limit, highest spending first
 * @param week         the weekly budget; null unless one is set and this is the current month
 */
public record MonthSummary(
        String month,
        BigDecimal total,
        long count,
        BigDecimal limit,
        BigDecimal averagePerDay,
        Comparison comparison,
        List<Day> daily,
        List<Category> categories,
        Week week,
        List<Expense> recent
) {
    /** For the current month both amounts stop at the same day, so the comparison is fair. */
    public record Comparison(BigDecimal current, BigDecimal previous, LocalDate previousFrom, LocalDate previousTo) {
    }

    public record Day(LocalDate date, BigDecimal amount) {
    }

    public record Category(String name, BigDecimal spent, BigDecimal limit) {
    }

    public record Week(BigDecimal spent, BigDecimal limit) {
    }
}
