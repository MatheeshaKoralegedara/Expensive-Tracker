package com.example.ExpensiveTracker.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * What a client may send when creating or updating an expense. Using a DTO instead of the
 * entity stops clients from setting the id or the owner.
 */
public record ExpenseRequest(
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

        @NotNull(message = "Date is required")
        LocalDate date,

        @Pattern(regexp = "Cash|Card|Bank transfer", message = "Choose Cash, Card or Bank transfer")
        String paymentMethod,

        @Size(max = 500, message = "Note must be at most 500 characters")
        String note,

        @Size(max = 10, message = "Use at most 10 tags")
        List<@NotNull @Size(max = 30, message = "Each tag must be at most 30 characters") String> tags
) {
}
