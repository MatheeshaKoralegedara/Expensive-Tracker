package com.example.ExpensiveTracker.controller;

import com.example.ExpensiveTracker.dto.ExpenseRequest;
import com.example.ExpensiveTracker.model.Expense;
import com.example.ExpensiveTracker.service.ExpenseService;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/**
 * Every handler gets the caller's id from the verified JWT (the security principal),
 * never from anything the client sends.
 */
@RestController
@RequestMapping("/api/expenses")
public class ExpenseController {

    private final ExpenseService expenseService;

    public ExpenseController(ExpenseService expenseService) {
        this.expenseService = expenseService;
    }

    @PostMapping
    public Expense addExpense(@Valid @RequestBody ExpenseRequest request, @AuthenticationPrincipal Long userId) {
        return expenseService.saveExpense(request, userId);
    }

    @GetMapping
    public List<Expense> getAllExpenses(@AuthenticationPrincipal Long userId) {
        return expenseService.getAllExpenses(userId);
    }

    @DeleteMapping("/{id}")
    public String deleteExpense(@PathVariable Long id, @AuthenticationPrincipal Long userId) {
        expenseService.deleteExpense(id, userId);
        return "Deleted Successfully";
    }

    @PutMapping("/{id}")
    public Expense updateExpense(@PathVariable Long id, @Valid @RequestBody ExpenseRequest request,
                                 @AuthenticationPrincipal Long userId) {
        return expenseService.updateExpense(id, request, userId);
    }

    @GetMapping("/category/{category}")
    public List<Expense> getExpensesByCategory(@PathVariable String category, @AuthenticationPrincipal Long userId) {
        return expenseService.getExpensesByCategory(category, userId);
    }

    @GetMapping("/weekly-summary")
    public BigDecimal getWeeklySummary(@AuthenticationPrincipal Long userId) {
        return expenseService.getWeeklySummary(userId);
    }

    @GetMapping("/total")
    public BigDecimal getTotalExpenses(@AuthenticationPrincipal Long userId) {
        return expenseService.getTotalExpenses(userId);
    }

    @GetMapping("/category-summary")
    public Map<String, BigDecimal> getCategorySummary(@AuthenticationPrincipal Long userId) {
        return expenseService.getExpensesByCategorySummary(userId);
    }

    @GetMapping("/weekly-trend")
    public Map<LocalDate, BigDecimal> getWeeklyTrend(@AuthenticationPrincipal Long userId) {
        return expenseService.getWeeklyTrend(userId);
    }

    @GetMapping("/filter")
    public List<Expense> filterByDate(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate start,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate end,
            @AuthenticationPrincipal Long userId) {
        return expenseService.getExpensesByDateRange(start, end, userId);
    }
}
