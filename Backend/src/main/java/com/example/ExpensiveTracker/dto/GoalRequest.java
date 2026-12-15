package com.example.ExpensiveTracker.dto;

import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.LocalDate;

public record GoalRequest(
        @NotBlank(message = "Name is required")
        @Size(max = 100, message = "Name must be at most 100 characters")
        String name,

        @NotNull(message = "Target amount is required")
        @DecimalMin(value = "0.01", message = "Target must be greater than zero")
        @Digits(integer = 10, fraction = 2, message = "Target can have at most 2 decimal places")
        BigDecimal target,

        LocalDate targetDate
) {
}
