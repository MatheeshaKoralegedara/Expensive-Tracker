package com.example.ExpensiveTracker.exception;

/** Input that is well formed but not acceptable. The message is shown to the user. */
public class BadRequestException extends RuntimeException {
    public BadRequestException(String message) {
        super(message);
    }
}
