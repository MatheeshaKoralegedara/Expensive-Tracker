package com.example.ExpensiveTracker.service;

import com.example.ExpensiveTracker.dto.MonthSummary;
import com.example.ExpensiveTracker.exception.ResourceNotFoundException;
import com.example.ExpensiveTracker.model.Budget;
import com.example.ExpensiveTracker.model.User;
import com.example.ExpensiveTracker.repository.ExpenseRepository;
import com.example.ExpensiveTracker.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class SummaryService {

    private final ExpenseRepository expenseRepository;
    private final UserRepository userRepository;
    private final BudgetService budgetService;

    public SummaryService(ExpenseRepository expenseRepository, UserRepository userRepository,
                          BudgetService budgetService) {
        this.expenseRepository = expenseRepository;
        this.userRepository = userRepository;
        this.budgetService = budgetService;
    }

    /** {@code today} is the user's own date: the server may be in another time zone. */
    @Transactional(readOnly = true)
    public MonthSummary getMonth(YearMonth month, LocalDate today, Long userId) {
        LocalDate start = month.atDay(1);
        LocalDate end = month.atEndOfMonth();

        Map<LocalDate, BigDecimal> byDay = new HashMap<>();
        for (Object[] row : expenseRepository.sumByDay(userId, start, end)) {
            byDay.put((LocalDate) row[0], (BigDecimal) row[1]);
        }
        boolean isCurrent = month.equals(YearMonth.from(today));
        LocalDate countedTo = isCurrent ? today : end;
        BigDecimal total = BigDecimal.ZERO;
        BigDecimal soFar = BigDecimal.ZERO;
        List<MonthSummary.Day> daily = new ArrayList<>();
        for (LocalDate day = start; !day.isAfter(end); day = day.plusDays(1)) {
            BigDecimal amount = byDay.getOrDefault(day, BigDecimal.ZERO);
            daily.add(new MonthSummary.Day(day, amount));
            total = total.add(amount);
            if (!day.isAfter(countedTo)) {
                soFar = soFar.add(amount);
            }
        }

        YearMonth previous = month.minusMonths(1);
        LocalDate previousFrom = previous.atDay(1);
        LocalDate previousTo = isCurrent
                ? previous.atDay(Math.min(today.getDayOfMonth(), previous.lengthOfMonth()))
                : previous.atEndOfMonth();

        Map<String, BigDecimal> limits = budgetService.getLimits(userId);
        BigDecimal overall = limits.remove(Budget.OVERALL);

        return new MonthSummary(
                month.toString(),
                total,
                expenseRepository.countByUserIdAndDateBetween(userId, start, end),
                overall,
                soFar.divide(BigDecimal.valueOf(countedTo.getDayOfMonth()), 2, RoundingMode.HALF_UP),
                new MonthSummary.Comparison(soFar,
                        expenseRepository.sumByUserIdAndDateBetween(userId, previousFrom, previousTo),
                        previousFrom, previousTo),
                daily,
                categories(userId, start, end, limits),
                isCurrent ? week(userId, today) : null,
                expenseRepository.findTop5ByUserIdAndDateBetweenOrderByDateDescIdDesc(userId, start, end));
    }

    private List<MonthSummary.Category> categories(Long userId, LocalDate start, LocalDate end,
                                                   Map<String, BigDecimal> limits) {
        List<MonthSummary.Category> categories = new ArrayList<>();
        Map<String, BigDecimal> unspent = new HashMap<>(limits);
        for (Object[] row : expenseRepository.sumByCategoryBetween(userId, start, end)) {
            String name = (String) row[0];
            categories.add(new MonthSummary.Category(name, (BigDecimal) row[1], unspent.remove(name)));
        }
        unspent.forEach((name, limit) -> categories.add(new MonthSummary.Category(name, BigDecimal.ZERO, limit)));
        categories.sort(Comparator.comparing(MonthSummary.Category::spent).reversed()
                .thenComparing(MonthSummary.Category::name, Comparator.nullsLast(Comparator.naturalOrder())));
        return categories;
    }

    private MonthSummary.Week week(Long userId, LocalDate today) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        BigDecimal limit = user.getWeeklyBudget();
        if (limit == null || limit.signum() == 0) {
            return null;
        }
        return new MonthSummary.Week(
                expenseRepository.sumByUserIdAndDateBetween(userId, today.minusDays(6), today), limit);
    }
}
