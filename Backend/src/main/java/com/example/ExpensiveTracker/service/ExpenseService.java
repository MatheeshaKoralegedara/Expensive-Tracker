package com.example.ExpensiveTracker.service;

import com.example.ExpensiveTracker.dto.BulkExpenseRequest;
import com.example.ExpensiveTracker.dto.ExpenseFilter;
import com.example.ExpensiveTracker.dto.ExpensePage;
import com.example.ExpensiveTracker.dto.ExpenseRequest;
import com.example.ExpensiveTracker.dto.ExpenseSuggestion;
import com.example.ExpensiveTracker.exception.BadRequestException;
import com.example.ExpensiveTracker.exception.ResourceNotFoundException;
import com.example.ExpensiveTracker.model.Expense;
import com.example.ExpensiveTracker.model.User;
import com.example.ExpensiveTracker.repository.ExpenseRepository;
import com.example.ExpensiveTracker.repository.ExpenseSpecs;
import com.example.ExpensiveTracker.repository.UserRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Root;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@Service
public class ExpenseService {

    /** "This week" and the trend both cover today and the 6 days before it. */
    private static final int WEEK_DAYS = 7;
    private static final int MAX_PAGE_SIZE = 100;
    private static final int MAX_SUGGESTIONS = 100;
    private static final int MAX_TAGS = 10;
    private static final int MAX_TAG_LENGTH = 30;
    private static final int MAX_CATEGORY_LENGTH = 50;
    private static final Set<String> SORTABLE = Set.of("date", "amount", "title", "category");

    private final ExpenseRepository expenseRepository;
    private final UserRepository userRepository;
    private final EntityManager entityManager;

    public ExpenseService(ExpenseRepository expenseRepository, UserRepository userRepository,
                          EntityManager entityManager) {
        this.expenseRepository = expenseRepository;
        this.userRepository = userRepository;
        this.entityManager = entityManager;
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

    @Transactional(readOnly = true)
    public ExpensePage search(ExpenseFilter filter, String sort, String dir, int page, int size, Long userId) {
        Sort order = order(sort, dir);
        int pageSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);

        Specification<Expense> spec = ExpenseSpecs.matching(filter, userId);
        Page<Expense> result = expenseRepository.findAll(spec, PageRequest.of(Math.max(page, 0), pageSize, order));
        return new ExpensePage(result.getContent(), result.getNumber(), result.getSize(),
                result.getTotalElements(), result.getTotalPages(), sum(spec));
    }

    private static Sort order(String sort, String dir) {
        if (!SORTABLE.contains(sort)) {
            throw new BadRequestException("Cannot sort by that field");
        }
        Sort.Direction direction = "asc".equalsIgnoreCase(dir) ? Sort.Direction.ASC : Sort.Direction.DESC;
        // The id breaks ties, so rows never repeat or go missing between pages.
        return Sort.by(direction, sort).and(Sort.by(Sort.Direction.DESC, "id"));
    }

    /** Every match as CSV, in the same order as the search. */
    @Transactional(readOnly = true)
    public String exportCsv(ExpenseFilter filter, String sort, String dir, Long userId) {
        return ExpenseCsv.write(expenseRepository.findAll(ExpenseSpecs.matching(filter, userId), order(sort, dir)));
    }

    /** Saves all of them, or none when one fails. */
    @Transactional
    public int importAll(List<ExpenseRequest> requests, Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        List<Expense> expenses = requests.stream().map(request -> {
            Expense expense = new Expense();
            apply(request, expense);
            expense.setUser(user);
            return expense;
        }).toList();
        return expenseRepository.saveAll(expenses).size();
    }

    private BigDecimal sum(Specification<Expense> spec) {
        CriteriaBuilder cb = entityManager.getCriteriaBuilder();
        CriteriaQuery<BigDecimal> query = cb.createQuery(BigDecimal.class);
        Root<Expense> root = query.from(Expense.class);
        query.select(cb.sum(root.<BigDecimal>get("amount"))).where(spec.toPredicate(root, query, cb));
        BigDecimal total = entityManager.createQuery(query).getSingleResult();
        return total == null ? BigDecimal.ZERO : total;
    }

    /** Recent distinct titles with the category and payment method each was last saved with. */
    @Transactional(readOnly = true)
    public List<ExpenseSuggestion> getSuggestions(Long userId) {
        Map<String, ExpenseSuggestion> latest = new LinkedHashMap<>();
        for (Expense e : expenseRepository.findTop200ByUserIdOrderByDateDescIdDesc(userId)) {
            if (e.getTitle() != null) {
                latest.putIfAbsent(e.getTitle().toLowerCase(Locale.ROOT),
                        new ExpenseSuggestion(e.getTitle(), e.getCategory(), e.getPaymentMethod()));
            }
        }
        return latest.values().stream().limit(MAX_SUGGESTIONS).toList();
    }

    /** Applies one action to several expenses. All of them must belong to the user, or nothing changes. */
    @Transactional
    public int bulk(BulkExpenseRequest request, Long userId) {
        Set<Long> ids = new HashSet<>(request.ids());
        List<Expense> owned = expenseRepository.findByIdInAndUserId(ids, userId);
        if (owned.size() != ids.size()) {
            throw new ResourceNotFoundException("Some of those expenses were not found. Nothing was changed.");
        }
        switch (request.action()) {
            case DELETE -> expenseRepository.deleteAll(owned);
            case SET_CATEGORY -> setCategory(owned, request.value());
            case ADD_TAG -> addTag(owned, request.value());
        }
        return owned.size();
    }

    private static void setCategory(List<Expense> expenses, String value) {
        String category = value == null ? "" : value.trim();
        if (category.isEmpty() || category.length() > MAX_CATEGORY_LENGTH) {
            throw new BadRequestException("Choose a category");
        }
        expenses.forEach(e -> e.setCategory(category));
    }

    private static void addTag(List<Expense> expenses, String value) {
        Set<String> tag = cleanTags(value == null ? null : List.of(value));
        if (tag.isEmpty() || tag.iterator().next().length() > MAX_TAG_LENGTH) {
            throw new BadRequestException("Enter a tag of at most " + MAX_TAG_LENGTH + " characters");
        }
        // Check them all first, so a refusal leaves every expense as it was.
        for (Expense e : expenses) {
            if (e.getTags().size() >= MAX_TAGS && !e.getTags().containsAll(tag)) {
                throw new BadRequestException("'" + e.getTitle() + "' already has " + MAX_TAGS
                        + " tags. Nothing was changed.");
            }
        }
        expenses.forEach(e -> {
            if (e.getTags().stream().noneMatch(t -> withoutAccents(t).equals(withoutAccents(tag.iterator().next())))) {
                e.getTags().addAll(tag);
            }
        });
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
        expense.setPaymentMethod(request.paymentMethod());
        expense.setNote(request.note() == null || request.note().isBlank() ? null : request.note().trim());
        Set<String> tags = cleanTags(request.tags());
        expense.getTags().retainAll(tags);
        expense.getTags().addAll(tags);
    }

    /** MySQL treats "café" and "cafe" as equal, so one expense cannot have both. */
    private static String withoutAccents(String tag) {
        return Normalizer.normalize(tag, Normalizer.Form.NFD).replaceAll("\\p{InCombiningDiacriticalMarks}", "");
    }

    /** "#Family " and "family" are the same tag: trimmed, lower case, without the leading #. */
    private static Set<String> cleanTags(Collection<String> tags) {
        Set<String> clean = new LinkedHashSet<>();
        Set<String> seen = new HashSet<>();
        if (tags != null) {
            for (String tag : tags) {
                String value = tag.trim().replaceFirst("^#+", "").trim().toLowerCase(Locale.ROOT);
                if (!value.isEmpty() && seen.add(withoutAccents(value))) {
                    clean.add(value);
                }
            }
        }
        return clean;
    }
}
