package com.example.ExpensiveTracker.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

/** One action on several expenses. value is the category or tag; DELETE ignores it. */
public record BulkExpenseRequest(
        @NotEmpty(message = "Select at least one expense")
        @Size(max = 100, message = "Select at most 100 expenses")
        List<@NotNull Long> ids,

        @NotNull(message = "Action is required")
        Action action,

        String value
) {
    public enum Action { SET_CATEGORY, ADD_TAG, DELETE }
}
