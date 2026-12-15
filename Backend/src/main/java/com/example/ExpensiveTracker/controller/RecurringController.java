package com.example.ExpensiveTracker.controller;

import com.example.ExpensiveTracker.dto.PayRequest;
import com.example.ExpensiveTracker.dto.RecurringOverview;
import com.example.ExpensiveTracker.dto.RecurringRequest;
import com.example.ExpensiveTracker.service.RecurringService;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.Map;

import static org.springframework.format.annotation.DateTimeFormat.ISO.DATE;

/** {@code today} is the user's own date: the server may be in another time zone. */
@RestController
@RequestMapping("/api/recurring")
public class RecurringController {

    private final RecurringService recurringService;

    public RecurringController(RecurringService recurringService) {
        this.recurringService = recurringService;
    }

    @GetMapping
    public RecurringOverview getOverview(@RequestParam @DateTimeFormat(iso = DATE) LocalDate today,
                                         @AuthenticationPrincipal Long userId) {
        return recurringService.getOverview(today, userId);
    }

    /** Called when the app opens: adds the automatic expenses that have become due. */
    @PostMapping("/run")
    public Map<String, Integer> run(@RequestParam @DateTimeFormat(iso = DATE) LocalDate today,
                                    @AuthenticationPrincipal Long userId) {
        return Map.of("added", recurringService.addDue(today, userId));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void create(@Valid @RequestBody RecurringRequest request,
                       @RequestParam @DateTimeFormat(iso = DATE) LocalDate today,
                       @AuthenticationPrincipal Long userId) {
        recurringService.create(request, today, userId);
    }

    @PutMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void update(@PathVariable Long id, @Valid @RequestBody RecurringRequest request,
                       @RequestParam @DateTimeFormat(iso = DATE) LocalDate today,
                       @AuthenticationPrincipal Long userId) {
        recurringService.update(id, request, today, userId);
    }

    @PutMapping("/{id}/paused")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void setPaused(@PathVariable Long id, @RequestParam boolean value,
                          @RequestParam @DateTimeFormat(iso = DATE) LocalDate today,
                          @AuthenticationPrincipal Long userId) {
        recurringService.setPaused(id, value, today, userId);
    }

    @PostMapping("/{id}/pay")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void pay(@PathVariable Long id, @Valid @RequestBody PayRequest request,
                    @AuthenticationPrincipal Long userId) {
        recurringService.pay(id, request, userId);
    }

    @PostMapping("/{id}/skip")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void skip(@PathVariable Long id, @RequestParam @DateTimeFormat(iso = DATE) LocalDate dueDate,
                     @AuthenticationPrincipal Long userId) {
        recurringService.skip(id, dueDate, userId);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id, @AuthenticationPrincipal Long userId) {
        recurringService.delete(id, userId);
    }
}
