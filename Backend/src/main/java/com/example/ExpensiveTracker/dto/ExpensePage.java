package com.example.ExpensiveTracker.dto;

import com.example.ExpensiveTracker.model.Expense;

import java.math.BigDecimal;
import java.util.List;

/** One page of results. totalItems and totalAmount cover every match, not just this page. */
public record ExpensePage(
        List<Expense> items,
        int page,
        int size,
        long totalItems,
        int totalPages,
        BigDecimal totalAmount
) {
}
