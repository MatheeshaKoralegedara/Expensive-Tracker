package com.example.ExpensiveTracker.dto;

import java.math.BigDecimal;

/**
 * One fact about a month. The app turns it into a sentence.
 *
 * @param name    category, expense title or weekday (MONDAY…), depending on the type
 * @param amount  what was spent, or is expected to be
 * @param usual   the usual amount it is compared with, or null
 */
public record Insight(Type type, String name, BigDecimal amount, BigDecimal usual) {
    public enum Type { CATEGORY_UP, EXPECTED_TOTAL, CATEGORY_DOWN, BIGGEST, WEEKDAY }
}
