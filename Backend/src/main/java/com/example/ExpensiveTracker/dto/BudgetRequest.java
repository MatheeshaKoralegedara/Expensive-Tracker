package com.example.ExpensiveTracker.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;

import java.math.BigDecimal;
import java.util.Map;

/** All of a user's monthly limits. A limit that is missing, null or 0 is turned off. */
public record BudgetRequest(
        @DecimalMin(value = "0", message = "Enter zero or a positive amount")
        @Digits(integer = 10, fraction = 2, message = "Use at most 10 digits and 2 decimal places")
        BigDecimal overall,

        Map<String,
                @DecimalMin(value = "0", message = "Enter zero or a positive amount")
                @Digits(integer = 10, fraction = 2, message = "Use at most 10 digits and 2 decimal places")
                BigDecimal> categories
) {
}
