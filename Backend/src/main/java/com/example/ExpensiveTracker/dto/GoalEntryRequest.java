package com.example.ExpensiveTracker.dto;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDate;

/** @param amount negative to take money out */
public record GoalEntryRequest(
        @NotNull(message = "Amount is required")
        @Digits(integer = 10, fraction = 2, message = "Amount can have at most 2 decimal places")
        BigDecimal amount,

        @NotNull(message = "Date is required")
        LocalDate date
) {
}
