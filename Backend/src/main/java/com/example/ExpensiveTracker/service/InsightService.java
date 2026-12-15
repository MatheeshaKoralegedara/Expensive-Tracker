package com.example.ExpensiveTracker.service;

import com.example.ExpensiveTracker.dto.Insight;
import com.example.ExpensiveTracker.repository.ExpenseRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import java.util.function.Predicate;

/**
 * Short facts about a month, from simple sums. Each one is left out when there is not enough
 * data for it to be fair.
 */
@Service
public class InsightService {

    private static final int MAX_INSIGHTS = 4;
    /** "Usual" is the average of up to this many months before, and needs at least two. */
    private static final int HISTORY_MONTHS = 3;
    private static final int MIN_HISTORY_MONTHS = 2;
    /** A category counts as different from 25%, when that is also 5% or more of all spending. */
    private static final BigDecimal MIN_CHANGE = new BigDecimal("0.25");
    private static final BigDecimal MIN_SHARE = new BigDecimal("0.05");
    private static final int MIN_DAY_FOR_EXPECTED = 5;
    private static final int MIN_EXPENSES_FOR_BIGGEST = 3;
    /** Whole weeks, so every weekday is counted equally often. */
    private static final int WEEKDAY_DAYS = 12 * 7;
    private static final int MIN_DAYS_FOR_WEEKDAY = 20;
    private static final BigDecimal MIN_WEEKDAY_SHARE = new BigDecimal("0.25");

    private final ExpenseRepository expenseRepository;

    public InsightService(ExpenseRepository expenseRepository) {
        this.expenseRepository = expenseRepository;
    }

    private record Spent(LocalDate date, String category, BigDecimal amount) {
    }

    @Transactional(readOnly = true)
    public List<Insight> getInsights(YearMonth month, LocalDate today, Long userId) {
        boolean isCurrent = month.equals(YearMonth.from(today));
        LocalDate until = isCurrent ? today : month.atEndOfMonth();
        LocalDate from = month.minusMonths(HISTORY_MONTHS).atDay(1);
        List<Spent> spent = expenseRepository.sumByDayAndCategory(userId, from, until).stream()
                .map(row -> new Spent((LocalDate) row[0], Objects.toString(row[1], "Other"), (BigDecimal) row[2]))
                .toList();

        List<YearMonth> history = new ArrayList<>();
        for (int back = 1; back <= HISTORY_MONTHS; back++) {
            YearMonth m = month.minusMonths(back);
            if (spent.stream().anyMatch(s -> YearMonth.from(s.date()).equals(m))) {
                history.add(m);
            }
        }

        List<Insight> insights = new ArrayList<>();
        List<Insight> changes = history.size() >= MIN_HISTORY_MONTHS
                ? categoryChanges(spent, month, history, until, isCurrent) : List.of();
        changes.stream().filter(i -> i.type() == Insight.Type.CATEGORY_UP).findFirst().ifPresent(insights::add);
        if (isCurrent && history.size() >= MIN_HISTORY_MONTHS) {
            expectedTotal(spent, month, history, today).ifPresent(insights::add);
        }
        changes.stream().filter(i -> i.type() == Insight.Type.CATEGORY_DOWN).findFirst().ifPresent(insights::add);
        if (expenseRepository.countByUserIdAndDateBetween(userId, month.atDay(1), until) >= MIN_EXPENSES_FOR_BIGGEST) {
            expenseRepository.findFirstByUserIdAndDateBetweenOrderByAmountDescIdDesc(userId, month.atDay(1), until)
                    .ifPresent(e -> insights.add(new Insight(Insight.Type.BIGGEST, e.getTitle(), e.getAmount(), null)));
        }
        weekday(spent, until).ifPresent(insights::add);
        return insights.stream().limit(MAX_INSIGHTS).toList();
    }

    /** Categories well above or below usual, biggest difference first. A running month is compared up to the same day. */
    private static List<Insight> categoryChanges(List<Spent> spent, YearMonth month, List<YearMonth> history,
                                                 LocalDate until, boolean isCurrent) {
        int lastDay = isCurrent ? until.getDayOfMonth() : 31;
        BigDecimal usualTotal = average(spent, history, s -> s.date().getDayOfMonth() <= lastDay);
        Set<String> categories = new HashSet<>();
        spent.forEach(s -> categories.add(s.category()));

        List<Insight> changes = new ArrayList<>();
        for (String category : categories) {
            BigDecimal usual = average(spent, history,
                    s -> s.category().equals(category) && s.date().getDayOfMonth() <= lastDay);
            BigDecimal now = sum(spent, s -> s.category().equals(category) && YearMonth.from(s.date()).equals(month));
            BigDecimal difference = now.subtract(usual);
            if (usual.signum() > 0
                    && difference.abs().compareTo(usual.multiply(MIN_CHANGE)) >= 0
                    && difference.abs().compareTo(usualTotal.multiply(MIN_SHARE)) >= 0) {
                changes.add(new Insight(difference.signum() > 0 ? Insight.Type.CATEGORY_UP : Insight.Type.CATEGORY_DOWN,
                        category, now, usual));
            }
        }
        changes.sort(Comparator.comparing((Insight i) -> i.amount().subtract(i.usual()).abs()).reversed()
                .thenComparing(Insight::name));
        return changes;
    }

    /**
     * Spending so far plus what is usually spent in the rest of a month. Multiplying the daily average
     * instead would count a rent paid on the 1st again for every remaining day.
     */
    private static Optional<Insight> expectedTotal(List<Spent> spent, YearMonth month, List<YearMonth> history,
                                                   LocalDate today) {
        if (today.getDayOfMonth() < MIN_DAY_FOR_EXPECTED || today.equals(month.atEndOfMonth())) {
            return Optional.empty();
        }
        BigDecimal soFar = sum(spent, s -> YearMonth.from(s.date()).equals(month));
        if (soFar.signum() == 0) {
            return Optional.empty();
        }
        BigDecimal rest = average(spent, history, s -> s.date().getDayOfMonth() > today.getDayOfMonth());
        return Optional.of(new Insight(Insight.Type.EXPECTED_TOTAL, null, soFar.add(rest),
                average(spent, history, s -> true)));
    }

    /** The weekday with the most spending in the last 12 weeks. Bills are left out: their dates are not a choice. */
    private static Optional<Insight> weekday(List<Spent> spent, LocalDate until) {
        LocalDate after = until.minusDays(WEEKDAY_DAYS);
        Map<DayOfWeek, BigDecimal> byDay = new TreeMap<>();
        Set<LocalDate> days = new HashSet<>();
        BigDecimal total = BigDecimal.ZERO;
        for (Spent s : spent) {
            if (s.date().isAfter(after) && !s.category().equals("Bills")) {
                byDay.merge(s.date().getDayOfWeek(), s.amount(), BigDecimal::add);
                days.add(s.date());
                total = total.add(s.amount());
            }
        }
        if (days.size() < MIN_DAYS_FOR_WEEKDAY) {
            return Optional.empty();
        }
        Map.Entry<DayOfWeek, BigDecimal> top = byDay.entrySet().stream().max(Map.Entry.comparingByValue()).orElseThrow();
        if (top.getValue().compareTo(total.multiply(MIN_WEEKDAY_SHARE)) < 0) {
            return Optional.empty();
        }
        return Optional.of(new Insight(Insight.Type.WEEKDAY, top.getKey().name(),
                top.getValue().divide(BigDecimal.valueOf(WEEKDAY_DAYS / 7), 2, RoundingMode.HALF_UP), null));
    }

    /** Average per month of history. */
    private static BigDecimal average(List<Spent> spent, List<YearMonth> history, Predicate<Spent> which) {
        return sum(spent, which.and(s -> history.contains(YearMonth.from(s.date()))))
                .divide(BigDecimal.valueOf(history.size()), 2, RoundingMode.HALF_UP);
    }

    private static BigDecimal sum(List<Spent> spent, Predicate<Spent> which) {
        return spent.stream().filter(which).map(Spent::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
