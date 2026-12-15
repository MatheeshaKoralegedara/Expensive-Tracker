package com.example.ExpensiveTracker.dto;

/** A title used before, with the category and payment method it was last saved with. */
public record ExpenseSuggestion(String title, String category, String paymentMethod) {
}
