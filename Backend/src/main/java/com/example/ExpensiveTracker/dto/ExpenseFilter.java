package com.example.ExpensiveTracker.dto;

import org.springframework.format.annotation.DateTimeFormat;

import java.math.BigDecimal;
import java.time.LocalDate;

/** Optional search filters, read from query parameters. Null or blank means "any". */
public record ExpenseFilter(
        String q,
        String category,
        String paymentMethod,
        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
        BigDecimal min,
        BigDecimal max
) {
}
