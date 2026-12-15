package com.example.ExpensiveTracker.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

public record ImportRequest(
        @NotEmpty(message = "Choose at least one expense")
        @Size(max = 1000, message = "Import at most 1,000 expenses at a time")
        List<@NotNull @Valid ExpenseRequest> expenses
) {
}
