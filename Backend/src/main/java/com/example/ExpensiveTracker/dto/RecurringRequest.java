package com.example.ExpensiveTracker.dto;

import com.example.ExpensiveTracker.model.Frequency;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.LocalDate;

public record RecurringRequest(
        @NotBlank(message = "Title is required")
        @Size(max = 100, message = "Title must be at most 100 characters")
        String title,

        @NotNull(message = "Amount is required")
        @DecimalMin(value = "0.01", message = "Amount must be greater than zero")
        @Digits(integer = 10, fraction = 2, message = "Amount can have at most 2 decimal places")
        BigDecimal amount,

        @NotBlank(message = "Category is required")
        @Size(max = 50, message = "Category must be at most 50 characters")
        String category,

        @Pattern(regexp = "Cash|Card|Bank transfer", message = "Choose Cash, Card or Bank transfer")
        String paymentMethod,

        @NotNull(message = "Choose how often it repeats")
        Frequency frequency,

        @NotNull(message = "Next date is required")
        LocalDate nextDate,

        LocalDate endDate,

        boolean autoAdd
) {
}
