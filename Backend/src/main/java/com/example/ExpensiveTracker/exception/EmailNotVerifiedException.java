package com.example.ExpensiveTracker.exception;

import lombok.Getter;

/** The password was right, but the account's email is not verified yet. */
@Getter
public class EmailNotVerifiedException extends RuntimeException {
    private final String email;

    public EmailNotVerifiedException(String email) {
        super("Please verify your email before logging in.");
        this.email = email;
    }
}
