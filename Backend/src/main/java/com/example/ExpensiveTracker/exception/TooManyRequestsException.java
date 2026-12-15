package com.example.ExpensiveTracker.exception;

/** The same thing was asked for again too soon. The message is shown to the user. */
public class TooManyRequestsException extends RuntimeException {
    public TooManyRequestsException(String message) {
        super(message);
    }
}
