package com.example.ExpensiveTracker.exception;

/** An email could not be handed to the mail provider. The message is shown to the user. */
public class EmailDeliveryException extends RuntimeException {
    public EmailDeliveryException(String message, Throwable cause) {
        super(message, cause);
    }
}
