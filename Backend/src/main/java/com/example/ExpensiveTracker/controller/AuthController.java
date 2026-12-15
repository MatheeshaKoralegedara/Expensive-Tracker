package com.example.ExpensiveTracker.controller;

import com.example.ExpensiveTracker.model.User;
import com.example.ExpensiveTracker.service.UserService;
import com.example.ExpensiveTracker.security.JwtService;
import com.example.ExpensiveTracker.dto.RegistrationRequest;
import com.example.ExpensiveTracker.dto.RegistrationResponse;
import com.example.ExpensiveTracker.dto.ResendVerificationRequest;
import com.example.ExpensiveTracker.dto.VerifyCodeRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import jakarta.validation.Valid;
import java.util.Map;
import java.util.HashMap;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    @Autowired
    private UserService userService;

    @Autowired
    private JwtService jwtService;

    /**
     * Register a new user with advanced validation
     */
    @PostMapping("/register")
    public ResponseEntity<RegistrationResponse> register(@Valid @RequestBody RegistrationRequest request) {
        RegistrationResponse response = userService.registerUser(request);
        return ResponseEntity.ok(response);
    }

    /**
     * Login with username and password
     */
    @PostMapping("/login")
    public ResponseEntity<Map<String, Object>> login(@RequestBody User user) {
        User authenticatedUser = userService.authenticateUser(user.getUsername(), user.getPassword());
        
        Map<String, Object> response = new HashMap<>();
        response.put("token", jwtService.generateToken(authenticatedUser.getId()));
        response.put("user", new HashMap<String, Object>() {{
            put("id", authenticatedUser.getId());
            put("username", authenticatedUser.getUsername());
            put("email", authenticatedUser.getEmail());
            put("firstName", authenticatedUser.getFirstName());
            put("lastName", authenticatedUser.getLastName());
        }});
        response.put("message", "Login successful");
        
        return ResponseEntity.ok(response);
    }

    /**
     * Verify email with token
     */
    @PostMapping("/verify-email")
    public ResponseEntity<Map<String, String>> verifyEmail(@RequestParam String token) {
        userService.verifyEmail(token);
        
        Map<String, String> response = new HashMap<>();
        response.put("message", "Email verified successfully!");
        
        return ResponseEntity.ok(response);
    }

    /**
     * Verify email with the 6-digit code
     */
    @PostMapping("/verify-code")
    public Map<String, String> verifyCode(@Valid @RequestBody VerifyCodeRequest request) {
        userService.verifyCode(request.email(), request.code());
        return Map.of("message", "Email verified successfully!");
    }

    /**
     * Send the verification email again
     */
    @PostMapping("/resend-verification")
    public Map<String, String> resendVerification(@Valid @RequestBody ResendVerificationRequest request) {
        userService.resendVerificationEmail(request.email());
        return Map.of("message", "If that address has an account waiting to be verified, a new email is on its way.");
    }

}
