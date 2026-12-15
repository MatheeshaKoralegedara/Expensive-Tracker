package com.example.ExpensiveTracker.controller;

import com.example.ExpensiveTracker.dto.BulkExpenseRequest;
import com.example.ExpensiveTracker.dto.ExpenseFilter;
import com.example.ExpensiveTracker.dto.ExpensePage;
import com.example.ExpensiveTracker.dto.ExpenseRequest;
import com.example.ExpensiveTracker.dto.ExpenseSuggestion;
import com.example.ExpensiveTracker.dto.ImportRequest;
import com.example.ExpensiveTracker.model.Expense;
import com.example.ExpensiveTracker.service.ExpenseService;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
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

    /** Filtered, sorted and paged expenses, with the count and total of everything that matches. */
    @GetMapping("/search")
    public ExpensePage search(
            @ModelAttribute ExpenseFilter filter,
            @RequestParam(defaultValue = "date") String sort,
            @RequestParam(defaultValue = "desc") String dir,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @AuthenticationPrincipal Long userId) {
        return expenseService.search(filter, sort, dir, page, size, userId);
    }

    /** Everything that matches the filters, as a CSV file. */
    @GetMapping("/export")
    public ResponseEntity<byte[]> export(
            @ModelAttribute ExpenseFilter filter,
            @RequestParam(defaultValue = "date") String sort,
            @RequestParam(defaultValue = "desc") String dir,
            @AuthenticationPrincipal Long userId) {
        return ResponseEntity.ok()
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .body(expenseService.exportCsv(filter, sort, dir, userId).getBytes(StandardCharsets.UTF_8));
    }

    @PostMapping("/import")
    public Map<String, Integer> importAll(@Valid @RequestBody ImportRequest request,
                                          @AuthenticationPrincipal Long userId) {
        return Map.of("imported", expenseService.importAll(request.expenses(), userId));
    }

    @GetMapping("/suggestions")
    public List<ExpenseSuggestion> getSuggestions(@AuthenticationPrincipal Long userId) {
        return expenseService.getSuggestions(userId);
    }

    @PostMapping("/bulk")
    public Map<String, Integer> bulk(@Valid @RequestBody BulkExpenseRequest request,
                                     @AuthenticationPrincipal Long userId) {
        return Map.of("affected", expenseService.bulk(request, userId));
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
