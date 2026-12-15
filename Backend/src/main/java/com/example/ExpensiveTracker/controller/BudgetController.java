package com.example.ExpensiveTracker.controller;

import com.example.ExpensiveTracker.dto.BudgetRequest;
import com.example.ExpensiveTracker.dto.MonthSummary;
import com.example.ExpensiveTracker.service.BudgetService;
import com.example.ExpensiveTracker.service.SummaryService;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.YearMonth;

/** The monthly view and the limits it is compared with. */
@RestController
@RequestMapping("/api")
public class BudgetController {

    private final SummaryService summaryService;
    private final BudgetService budgetService;

    public BudgetController(SummaryService summaryService, BudgetService budgetService) {
        this.summaryService = summaryService;
        this.budgetService = budgetService;
    }

    /** For example {@code /api/summary?month=2026-12&today=2026-12-15}. */
    @GetMapping("/summary")
    public MonthSummary getMonth(
            @RequestParam @DateTimeFormat(pattern = "yyyy-MM") YearMonth month,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate today,
            @AuthenticationPrincipal Long userId) {
        return summaryService.getMonth(month, today, userId);
    }

    @PutMapping("/budgets")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void saveLimits(@Valid @RequestBody BudgetRequest request, @AuthenticationPrincipal Long userId) {
        budgetService.saveLimits(request, userId);
    }
}
