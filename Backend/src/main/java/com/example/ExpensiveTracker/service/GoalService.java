package com.example.ExpensiveTracker.service;

import com.example.ExpensiveTracker.dto.GoalEntryRequest;
import com.example.ExpensiveTracker.dto.GoalRequest;
import com.example.ExpensiveTracker.dto.GoalView;
import com.example.ExpensiveTracker.exception.BadRequestException;
import com.example.ExpensiveTracker.exception.ResourceNotFoundException;
import com.example.ExpensiveTracker.model.Goal;
import com.example.ExpensiveTracker.model.GoalEntry;
import com.example.ExpensiveTracker.repository.GoalEntryRepository;
import com.example.ExpensiveTracker.repository.GoalRepository;
import com.example.ExpensiveTracker.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Savings goals. Money put into a goal is not an expense and does not count towards budgets. */
@Service
public class GoalService {

    private final GoalRepository goalRepository;
    private final GoalEntryRepository entryRepository;
    private final UserRepository userRepository;

    public GoalService(GoalRepository goalRepository, GoalEntryRepository entryRepository,
                       UserRepository userRepository) {
        this.goalRepository = goalRepository;
        this.entryRepository = entryRepository;
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public List<GoalView> getGoals(Long userId) {
        Map<Long, BigDecimal> saved = new HashMap<>();
        for (Object[] row : entryRepository.sumByGoal(userId)) {
            saved.put((Long) row[0], (BigDecimal) row[1]);
        }
        return goalRepository.findByUserIdOrderById(userId).stream()
                .map(g -> GoalView.of(g, saved.getOrDefault(g.getId(), BigDecimal.ZERO)))
                .toList();
    }

    @Transactional
    public void create(GoalRequest request, Long userId) {
        Goal goal = new Goal();
        goal.setUser(userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found")));
        goal.setCreatedOn(LocalDate.now());
        apply(request, goal);
        goalRepository.save(goal);
    }

    @Transactional
    public void update(Long id, GoalRequest request, Long userId) {
        apply(request, lockOwned(id, userId));
    }

    @Transactional
    public void delete(Long id, Long userId) {
        Goal goal = lockOwned(id, userId);
        entryRepository.deleteAll(entryRepository.lockByGoalId(id));
        goalRepository.delete(goal);
    }

    @Transactional(readOnly = true)
    public List<GoalView.Entry> getEntries(Long id, Long userId) {
        goalRepository.findByIdAndUserId(id, userId).orElseThrow(GoalService::notFound);
        return entryRepository.findByGoalIdOrderByDateDescIdDesc(id).stream().map(GoalView.Entry::of).toList();
    }

    @Transactional
    public void addEntry(Long id, GoalEntryRequest request, Long userId) {
        if (request.amount().signum() == 0) {
            throw new BadRequestException("Enter an amount above zero");
        }
        Goal goal = lockOwned(id, userId);
        if (request.amount().signum() < 0 && saved(id).add(request.amount()).signum() < 0) {
            throw new BadRequestException("You can't take out more than you have saved");
        }
        entryRepository.save(new GoalEntry(goal, request.amount(), request.date()));
    }

    @Transactional
    public void deleteEntry(Long id, Long entryId, Long userId) {
        lockOwned(id, userId);
        GoalEntry entry = entryRepository.findById(entryId)
                .filter(e -> e.getGoal().getId().equals(id))
                .orElseThrow(() -> new ResourceNotFoundException("Entry not found"));
        if (saved(id).subtract(entry.getAmount()).signum() < 0) {
            throw new BadRequestException("Removing this would leave less than zero, because some of it was taken out later");
        }
        entryRepository.delete(entry);
    }

    private BigDecimal saved(Long goalId) {
        return entryRepository.lockByGoalId(goalId).stream().map(GoalEntry::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private Goal lockOwned(Long id, Long userId) {
        return goalRepository.lockOne(id, userId).orElseThrow(GoalService::notFound);
    }

    /** Another user's goal is reported as not found, so ids cannot be probed. */
    private static ResourceNotFoundException notFound() {
        return new ResourceNotFoundException("Goal not found");
    }

    private static void apply(GoalRequest request, Goal goal) {
        goal.setName(request.name().trim());
        goal.setTarget(request.target());
        goal.setTargetDate(request.targetDate());
    }
}
