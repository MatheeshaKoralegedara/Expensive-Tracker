package com.example.ExpensiveTracker.service;

import com.example.ExpensiveTracker.dto.ExpenseRequest;
import com.example.ExpensiveTracker.exception.ResourceNotFoundException;
import com.example.ExpensiveTracker.model.Expense;
import com.example.ExpensiveTracker.model.User;
import com.example.ExpensiveTracker.repository.ExpenseRepository;
import com.example.ExpensiveTracker.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class ExpenseService {

    /** "This week" and the trend both cover today and the 6 days before it. */
    private static final int WEEK_DAYS = 7;

    private final ExpenseRepository expenseRepository;
    private final UserRepository userRepository;

    public ExpenseService(ExpenseRepository expenseRepository, UserRepository userRepository) {
        this.expenseRepository = expenseRepository;
        this.userRepository = userRepository;
    }

    @Transactional
    public Expense saveExpense(ExpenseRequest request, Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        Expense expense = new Expense();
        apply(request, expense);
        expense.setUser(user);
        return expenseRepository.save(expense);
    }

    public List<Expense> getAllExpenses(Long userId) {
        return expenseRepository.findByUserId(userId);
    }

    @Transactional
    public void deleteExpense(Long id, Long userId) {
        expenseRepository.delete(findOwned(id, userId));
    }

    @Transactional
    public Expense updateExpense(Long id, ExpenseRequest request, Long userId) {
        Expense existing = findOwned(id, userId);
        apply(request, existing);
        return expenseRepository.save(existing);
    }

    public List<Expense> getExpensesByCategory(String category, Long userId) {
        return expenseRepository.findByUserIdAndCategory(userId, category);
    }

    public List<Expense> getExpensesByDateRange(LocalDate start, LocalDate end, Long userId) {
        return expenseRepository.findByUserIdAndDateBetween(userId, start, end);
    }

    public BigDecimal getWeeklySummary(Long userId) {
        LocalDate today = LocalDate.now();
        return expenseRepository.sumByUserIdAndDateBetween(userId, today.minusDays(WEEK_DAYS - 1), today);
    }

    public BigDecimal getTotalExpenses(Long userId) {
        return expenseRepository.sumByUserId(userId);
    }

    public Map<String, BigDecimal> getExpensesByCategorySummary(Long userId) {
        Map<String, BigDecimal> summary = new HashMap<>();
        for (Object[] row : expenseRepository.sumByCategory(userId)) {
            summary.put((String) row[0], (BigDecimal) row[1]);
        }
        return summary;
    }

    /** One query for the whole week, then totals per day (days with no spend are 0). */
    public Map<LocalDate, BigDecimal> getWeeklyTrend(Long userId) {
        LocalDate today = LocalDate.now();
        LocalDate start = today.minusDays(WEEK_DAYS - 1);

        Map<LocalDate, BigDecimal> trend = new LinkedHashMap<>();
        for (LocalDate day = start; !day.isAfter(today); day = day.plusDays(1)) {
            trend.put(day, BigDecimal.ZERO);
        }
        for (Expense e : expenseRepository.findByUserIdAndDateBetween(userId, start, today)) {
            trend.merge(e.getDate(), e.getAmount(), BigDecimal::add);
        }
        return trend;
    }

    /** Another user's expense is reported as not found, so ids cannot be probed. */
    private Expense findOwned(Long id, Long userId) {
        return expenseRepository.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Expense not found"));
    }

    private static void apply(ExpenseRequest request, Expense expense) {
        expense.setTitle(request.title().trim());
        expense.setAmount(request.amount());
        expense.setCategory(request.category().trim());
        expense.setDate(request.date());
    }
}
