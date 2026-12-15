package com.example.ExpensiveTracker.repository;

import com.example.ExpensiveTracker.dto.ExpenseFilter;
import com.example.ExpensiveTracker.model.Expense;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import org.springframework.data.jpa.domain.Specification;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public final class ExpenseSpecs {

    private static final char ESCAPE = '!';

    private ExpenseSpecs() {
    }

    /** The user's own expenses that match every filter that is set. */
    public static Specification<Expense> matching(ExpenseFilter filter, Long userId) {
        return (root, query, cb) -> {
            List<Predicate> all = new ArrayList<>();
            all.add(cb.equal(root.get("user").get("id"), userId));

            if (hasText(filter.q())) {
                String text = filter.q().trim().toLowerCase(Locale.ROOT);
                // A subquery, not a join: a join would repeat expenses that have several matching tags.
                Subquery<Long> tagged = query.subquery(Long.class);
                Root<Expense> other = tagged.from(Expense.class);
                tagged.select(other.get("id"))
                        .where(cb.like(cb.lower(other.join("tags").as(String.class)),
                                contains(text.replaceFirst("^#+", "")), ESCAPE));
                all.add(cb.or(
                        cb.like(cb.lower(root.get("title")), contains(text), ESCAPE),
                        cb.like(cb.lower(root.get("note")), contains(text), ESCAPE),
                        root.get("id").in(tagged)));
            }
            if (hasText(filter.category())) {
                all.add(cb.equal(root.get("category"), filter.category()));
            }
            if (hasText(filter.paymentMethod())) {
                all.add(cb.equal(root.get("paymentMethod"), filter.paymentMethod()));
            }
            if (filter.from() != null) {
                all.add(cb.greaterThanOrEqualTo(root.get("date"), filter.from()));
            }
            if (filter.to() != null) {
                all.add(cb.lessThanOrEqualTo(root.get("date"), filter.to()));
            }
            if (filter.min() != null) {
                all.add(cb.greaterThanOrEqualTo(root.get("amount"), filter.min()));
            }
            if (filter.max() != null) {
                all.add(cb.lessThanOrEqualTo(root.get("amount"), filter.max()));
            }
            return cb.and(all.toArray(new Predicate[0]));
        };
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    /** LIKE pattern in which the user's own % and _ are ordinary characters. */
    private static String contains(String text) {
        return "%" + text.replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
    }
}
