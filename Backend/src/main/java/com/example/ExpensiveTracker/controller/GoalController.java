package com.example.ExpensiveTracker.controller;

import com.example.ExpensiveTracker.dto.GoalEntryRequest;
import com.example.ExpensiveTracker.dto.GoalRequest;
import com.example.ExpensiveTracker.dto.GoalView;
import com.example.ExpensiveTracker.service.GoalService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/goals")
public class GoalController {

    private final GoalService goalService;

    public GoalController(GoalService goalService) {
        this.goalService = goalService;
    }

    @GetMapping
    public List<GoalView> getGoals(@AuthenticationPrincipal Long userId) {
        return goalService.getGoals(userId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void create(@Valid @RequestBody GoalRequest request, @AuthenticationPrincipal Long userId) {
        goalService.create(request, userId);
    }

    @PutMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void update(@PathVariable Long id, @Valid @RequestBody GoalRequest request,
                       @AuthenticationPrincipal Long userId) {
        goalService.update(id, request, userId);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id, @AuthenticationPrincipal Long userId) {
        goalService.delete(id, userId);
    }

    @GetMapping("/{id}/entries")
    public List<GoalView.Entry> getEntries(@PathVariable Long id, @AuthenticationPrincipal Long userId) {
        return goalService.getEntries(id, userId);
    }

    @PostMapping("/{id}/entries")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void addEntry(@PathVariable Long id, @Valid @RequestBody GoalEntryRequest request,
                         @AuthenticationPrincipal Long userId) {
        goalService.addEntry(id, request, userId);
    }

    @DeleteMapping("/{id}/entries/{entryId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteEntry(@PathVariable Long id, @PathVariable Long entryId, @AuthenticationPrincipal Long userId) {
        goalService.deleteEntry(id, entryId, userId);
    }
}
