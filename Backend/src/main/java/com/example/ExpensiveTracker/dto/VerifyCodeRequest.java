package com.example.ExpensiveTracker.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

public record VerifyCodeRequest(
    @NotBlank(message = "Email is required")
    @Email(message = "Email should be valid")
    String email,

    @NotNull(message = "Enter the 6-digit code")
    @Pattern(regexp = "[0-9]{6}", message = "Enter the 6-digit code")
    String code) {
}
