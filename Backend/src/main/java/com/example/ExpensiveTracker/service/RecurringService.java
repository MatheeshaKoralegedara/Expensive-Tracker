package com.example.ExpensiveTracker.service;

import com.example.ExpensiveTracker.dto.PayRequest;
import com.example.ExpensiveTracker.dto.RecurringOverview;
import com.example.ExpensiveTracker.dto.RecurringRequest;
import com.example.ExpensiveTracker.exception.BadRequestException;
import com.example.ExpensiveTracker.exception.ResourceNotFoundException;
import com.example.ExpensiveTracker.model.Expense;
import com.example.ExpensiveTracker.model.RecurringExpense;
import com.example.ExpensiveTracker.repository.ExpenseRepository;
import com.example.ExpensiveTracker.repository.RecurringExpenseRepository;
import com.example.ExpensiveTracker.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * Recurring expenses. There is no background timer, because the server sleeps when nobody uses it:
 * the app calls {@link #addDue} when it opens, which also catches up on due dates that were missed.
 */
@Service
public class RecurringService {

    private static final int UPCOMING_DAYS = 14;
    /** Stops a mistyped year from creating hundreds of expenses. */
    private static final int MAX_DAYS_BACK = 31;
    private static final BigDecimal MONTHS = BigDecimal.valueOf(12);
    private static final BigDecimal WEEKS = BigDecimal.valueOf(52);

    private final RecurringExpenseRepository recurringRepository;
    private final ExpenseRepository expenseRepository;
    private final UserRepository userRepository;

    public RecurringService(RecurringExpenseRepository recurringRepository, ExpenseRepository expenseRepository,
                            UserRepository userRepository) {
        this.recurringRepository = recurringRepository;
        this.expenseRepository = expenseRepository;
        this.userRepository = userRepository;
    }

    /** Saves an expense for every automatic due date that has arrived. Returns how many. */
    @Transactional
    public int addDue(LocalDate clientToday, Long userId) {
        LocalDate today = checked(clientToday);
        int added = 0;
        for (RecurringExpense r : recurringRepository.lockDue(userId, today)) {
            while (r.isDueBy(today)) {
                saveExpense(r, r.getAmount(), r.getNextDate());
                r.advance();
                added++;
            }
        }
        return added;
    }

    @Transactional(readOnly = true)
    public RecurringOverview getOverview(LocalDate clientToday, Long userId) {
        LocalDate today = checked(clientToday);
        List<RecurringExpense> all = recurringRepository.findByUserIdOrderByNextDateAscIdAsc(userId);
        LocalDate soon = today.plusDays(UPCOMING_DAYS);
        YearMonth month = YearMonth.from(today);
        LocalDate last = soon.isAfter(month.atEndOfMonth()) ? soon : month.atEndOfMonth();

        BigDecimal monthlyCost = BigDecimal.ZERO;
        BigDecimal dueThisMonth = BigDecimal.ZERO;
        List<RecurringOverview.Bill> upcoming = new ArrayList<>();
        for (RecurringExpense r : all) {
            if (r.isPaused() || r.hasEndedBy(r.getNextDate())) {
                continue;
            }
            monthlyCost = monthlyCost.add(perMonth(r));
            int waiting = 0;
            for (LocalDate date = r.getNextDate(); !date.isAfter(last) && !r.hasEndedBy(date); date = r.after(date)) {
                if (YearMonth.from(date).equals(month)) {
                    dueThisMonth = dueThisMonth.add(r.getAmount());
                }
                if (!date.isAfter(today)) {
                    waiting++;
                } else if (!date.isAfter(soon)) {
                    upcoming.add(bill(r, date, 0));
                }
            }
            if (waiting > 0) {
                // Several missed dates are shown as one line and handled oldest first.
                upcoming.add(bill(r, r.getNextDate(), waiting));
            }
        }
        upcoming.sort(Comparator.comparing(RecurringOverview.Bill::date).thenComparing(RecurringOverview.Bill::id));
        return new RecurringOverview(all.stream().map(RecurringOverview.Item::of).toList(),
                monthlyCost.setScale(2, RoundingMode.HALF_UP), dueThisMonth, upcoming);
    }

    @Transactional
    public void create(RecurringRequest request, LocalDate clientToday, Long userId) {
        RecurringExpense r = new RecurringExpense();
        r.setUser(userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found")));
        apply(request, r, checked(clientToday));
        recurringRepository.saveAndFlush(r);
        addDue(clientToday, userId);
    }

    @Transactional
    public void update(Long id, RecurringRequest request, LocalDate clientToday, Long userId) {
        apply(request, lockOwned(id, userId), checked(clientToday));
        recurringRepository.flush();
        addDue(clientToday, userId);
    }

    @Transactional
    public void delete(Long id, Long userId) {
        recurringRepository.delete(lockOwned(id, userId));
    }

    /** Due dates that passed during a pause are dropped when it is resumed. */
    @Transactional
    public void setPaused(Long id, boolean paused, LocalDate clientToday, Long userId) {
        LocalDate today = checked(clientToday);
        RecurringExpense r = lockOwned(id, userId);
        if (r.isPaused() && !paused) {
            while (r.getNextDate().isBefore(today)) {
                r.advance();
            }
        }
        r.setPaused(paused);
        recurringRepository.flush();
        addDue(clientToday, userId);
    }

    @Transactional
    public void pay(Long id, PayRequest request, Long userId) {
        RecurringExpense r = lockPayable(id, request.dueDate(), userId);
        saveExpense(r, request.amount(), request.date());
        r.advance();
    }

    @Transactional
    public void skip(Long id, LocalDate dueDate, Long userId) {
        lockPayable(id, dueDate, userId).advance();
    }

    private RecurringExpense lockPayable(Long id, LocalDate dueDate, Long userId) {
        RecurringExpense r = lockOwned(id, userId);
        if (r.isPaused() || !r.getNextDate().equals(dueDate) || r.hasEndedBy(dueDate)) {
            throw new BadRequestException("This bill has already been paid, skipped or changed");
        }
        return r;
    }

    /** Another user's recurring expense is reported as not found, so ids cannot be probed. */
    private RecurringExpense lockOwned(Long id, Long userId) {
        return recurringRepository.lockOne(id, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Recurring expense not found"));
    }

    private static void apply(RecurringRequest request, RecurringExpense r, LocalDate today) {
        // An unchanged date may be an old unpaid bill, or the 28th standing in for the 31st.
        boolean sameDate = request.nextDate().equals(r.getNextDate());
        if (!sameDate && request.nextDate().isBefore(today.minusDays(MAX_DAYS_BACK))) {
            throw new BadRequestException("The next date can be at most " + MAX_DAYS_BACK + " days ago");
        }
        if (!sameDate || request.frequency() != r.getFrequency()) {
            r.reschedule(request.nextDate());
        }
        if (request.endDate() != null && request.endDate().isBefore(request.nextDate())) {
            throw new BadRequestException("The end date must be on or after the next date");
        }
        r.setTitle(request.title().trim());
        r.setAmount(request.amount());
        r.setCategory(request.category().trim());
        r.setPaymentMethod(request.paymentMethod());
        r.setFrequency(request.frequency());
        r.setEndDate(request.endDate());
        r.setAutoAdd(request.autoAdd());
    }

    private void saveExpense(RecurringExpense r, BigDecimal amount, LocalDate date) {
        Expense expense = new Expense();
        expense.setUser(r.getUser());
        expense.setTitle(r.getTitle());
        expense.setAmount(amount);
        expense.setCategory(r.getCategory());
        expense.setPaymentMethod(r.getPaymentMethod());
        expense.setDate(date);
        expenseRepository.save(expense);
    }

    private static RecurringOverview.Bill bill(RecurringExpense r, LocalDate date, int waiting) {
        return new RecurringOverview.Bill(r.getId(), r.getTitle(), r.getAmount(), r.getCategory(), date,
                !r.isAutoAdd() && date.equals(r.getNextDate()), waiting);
    }

    private static BigDecimal perMonth(RecurringExpense r) {
        return switch (r.getFrequency()) {
            case WEEKLY -> r.getAmount().multiply(WEEKS).divide(MONTHS, 4, RoundingMode.HALF_UP);
            case MONTHLY -> r.getAmount();
            case YEARLY -> r.getAmount().divide(MONTHS, 4, RoundingMode.HALF_UP);
        };
    }

    /** The user's date can differ from the server's by a day; more means a wrong clock on their device. */
    private static LocalDate checked(LocalDate today) {
        LocalDate server = LocalDate.now();
        if (today.isBefore(server.minusDays(1)) || today.isAfter(server.plusDays(1))) {
            throw new BadRequestException("The date on your device looks wrong. Correct it and try again.");
        }
        return today;
    }
}
