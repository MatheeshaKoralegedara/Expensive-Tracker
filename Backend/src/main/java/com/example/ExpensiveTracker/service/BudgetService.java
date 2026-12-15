package com.example.ExpensiveTracker.service;

import com.example.ExpensiveTracker.dto.BudgetRequest;
import com.example.ExpensiveTracker.exception.BadRequestException;
import com.example.ExpensiveTracker.exception.ResourceNotFoundException;
import com.example.ExpensiveTracker.model.Budget;
import com.example.ExpensiveTracker.model.User;
import com.example.ExpensiveTracker.repository.BudgetRepository;
import com.example.ExpensiveTracker.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;

@Service
public class BudgetService {

    /** Same list as frontend/src/lib/categories.js. */
    private static final Set<String> CATEGORIES =
            Set.of("Food", "Transportation", "Bills", "Entertainment", "Health", "Other");

    private final BudgetRepository budgetRepository;
    private final UserRepository userRepository;

    public BudgetService(BudgetRepository budgetRepository, UserRepository userRepository) {
        this.budgetRepository = budgetRepository;
        this.userRepository = userRepository;
    }

    /** Limits by category, with the overall one under {@link Budget#OVERALL}. */
    @Transactional(readOnly = true)
    public Map<String, BigDecimal> getLimits(Long userId) {
        Map<String, BigDecimal> limits = new HashMap<>();
        budgetRepository.findByUserId(userId).forEach(b -> limits.put(b.getCategory(), b.getAmount()));
        return limits;
    }

    /** Replaces all of the user's limits. */
    @Transactional
    public void saveLimits(BudgetRequest request, Long userId) {
        Map<String, BigDecimal> wanted = new HashMap<>();
        if (request.categories() != null) {
            if (!CATEGORIES.containsAll(request.categories().keySet())) {
                throw new BadRequestException("Unknown category");
            }
            wanted.putAll(request.categories());
        }
        wanted.put(Budget.OVERALL, request.overall());
        wanted.values().removeIf(amount -> amount == null || amount.signum() == 0);

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        // Existing rows are updated in place: deleting and re-adding would break the unique key.
        for (Budget budget : budgetRepository.findByUserId(userId)) {
            BigDecimal amount = wanted.remove(budget.getCategory());
            if (amount == null) {
                budgetRepository.delete(budget);
            } else {
                budget.setAmount(amount);
            }
        }
        wanted.forEach((category, amount) -> {
            Budget budget = new Budget(user, category);
            budget.setAmount(amount);
            budgetRepository.save(budget);
        });
    }
}
