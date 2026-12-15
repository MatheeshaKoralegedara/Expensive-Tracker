package com.example.ExpensiveTracker.controller;

import com.example.ExpensiveTracker.model.User;
import com.example.ExpensiveTracker.service.UserService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/users")
public class UserController {

    @Autowired
    private UserService userService;

    @GetMapping("/me")
    public ResponseEntity<Map<String, Object>> getCurrentUser(
            @AuthenticationPrincipal Long userId) {
        User user = userService.getUserById(userId);
        return ResponseEntity.ok(toProfileResponse(user));
    }

    @PutMapping("/me/budget")
    public ResponseEntity<Map<String, Object>> updateWeeklyBudget(
            @RequestBody Map<String, BigDecimal> request,
            @AuthenticationPrincipal Long userId) {
        BigDecimal weeklyBudget = request.get("weeklyBudget");
        User user = userService.updateWeeklyBudget(userId, weeklyBudget);
        return ResponseEntity.ok(toProfileResponse(user));
    }

    private Map<String, Object> toProfileResponse(User user) {
        Map<String, Object> response = new HashMap<>();
        response.put("id", user.getId());
        response.put("username", user.getUsername());
        response.put("email", user.getEmail());
        response.put("firstName", user.getFirstName());
        response.put("lastName", user.getLastName());
        response.put("createdAt", user.getCreatedAt());
        response.put("isEmailVerified", user.getIsEmailVerified());
        response.put("weeklyBudget", user.getWeeklyBudget());
        return response;
    }
}
