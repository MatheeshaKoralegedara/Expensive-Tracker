package com.example.ExpensiveTracker.model;

import java.time.LocalDate;
import java.time.YearMonth;

/** How often a recurring expense comes back. */
public enum Frequency {
    WEEKLY, MONTHLY, YEARLY;

    /**
     * The due date after {@code date}. {@code day} is the day of the month the bill is meant for:
     * a bill for the 31st falls on 28 February, then on 31 March again.
     */
    public LocalDate next(LocalDate date, int day) {
        return switch (this) {
            case WEEKLY -> date.plusWeeks(1);
            case MONTHLY -> atDay(YearMonth.from(date).plusMonths(1), day);
            case YEARLY -> atDay(YearMonth.from(date).plusYears(1), day);
        };
    }

    private static LocalDate atDay(YearMonth month, int day) {
        return month.atDay(Math.min(day, month.lengthOfMonth()));
    }
}
