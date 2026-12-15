package com.example.ExpensiveTracker;

import com.example.ExpensiveTracker.model.Expense;
import com.example.ExpensiveTracker.model.Frequency;
import com.example.ExpensiveTracker.model.RecurringExpense;
import com.example.ExpensiveTracker.model.User;
import com.example.ExpensiveTracker.repository.ExpenseRepository;
import com.example.ExpensiveTracker.repository.RecurringExpenseRepository;
import com.example.ExpensiveTracker.repository.UserRepository;
import com.example.ExpensiveTracker.security.JwtService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Recurring expenses (dated around the real today, which the API checks) and the monthly insights. */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class RecurringAndInsightsApiTests {

    private static final LocalDate TODAY = LocalDate.now();

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private UserRepository users;
    @Autowired private ExpenseRepository expenses;
    @Autowired private RecurringExpenseRepository recurring;
    @Autowired private JwtService jwtService;
    @Autowired private EntityManager em;

    private User alice;
    private User bob;

    @BeforeEach
    void setUp() {
        alice = createUser("alice");
        bob = createUser("bob");
    }

    @Test
    void monthEndDatesRecover() {
        LocalDate feb = Frequency.MONTHLY.next(LocalDate.parse("2027-01-31"), 31);
        assertThat(feb).isEqualTo("2027-02-28");
        assertThat(Frequency.MONTHLY.next(feb, 31)).isEqualTo("2027-03-31");
        assertThat(Frequency.YEARLY.next(LocalDate.parse("2028-02-29"), 29)).isEqualTo("2029-02-28");
        assertThat(Frequency.YEARLY.next(LocalDate.parse("2031-02-28"), 29)).isEqualTo("2032-02-29");
        assertThat(Frequency.WEEKLY.next(LocalDate.parse("2026-12-28"), 28)).isEqualTo("2027-01-04");
    }

    @Test
    void addsEveryMissedDateOnce() throws Exception {
        create(alice, "Gym", "500.00", "WEEKLY", TODAY.minusDays(14), null, true).andExpect(status().isNoContent());
        assertThat(dates(alice)).containsExactly(TODAY.minusDays(14), TODAY.minusDays(7), TODAY);
        assertThat(run(alice)).isZero();
        assertThat(dates(alice)).hasSize(3);
        assertThat(overview(alice).at("/items/0/nextDate").asText()).isEqualTo(TODAY.plusDays(7).toString());
    }

    @Test
    void stopsAtTheEndDate() throws Exception {
        create(alice, "Course", "10.00", "WEEKLY", TODAY.minusDays(14), TODAY.minusDays(7), true);
        assertThat(dates(alice)).hasSize(2);
        JsonNode o = overview(alice);
        assertThat(o.at("/items/0/ended").asBoolean()).isTrue();
        assertThat(o.get("upcoming")).isEmpty();
        assertMoney(o.get("monthlyCost"), "0");
    }

    @Test
    void askFirstBillsWaitAndArePaidOnce() throws Exception {
        create(alice, "Electricity", "5000.00", "WEEKLY", TODAY.minusDays(7), null, false);
        assertThat(dates(alice)).isEmpty();
        JsonNode bill = overview(alice).at("/upcoming/0");
        assertThat(bill.get("waiting").asInt()).isEqualTo(2);
        assertThat(bill.get("payable").asBoolean()).isTrue();
        long id = bill.get("id").asLong();

        String pay = "{\"dueDate\":\"%s\",\"amount\":4321.50,\"date\":\"%s\"}".formatted(TODAY.minusDays(7), TODAY);
        send(post("/api/recurring/" + id + "/pay"), alice, pay).andExpect(status().isNoContent());
        send(post("/api/recurring/" + id + "/pay"), alice, pay).andExpect(status().isBadRequest());
        assertThat(expenses.findByUserId(alice.getId())).singleElement().satisfies(e -> {
            assertThat(e.getAmount()).isEqualByComparingTo("4321.50");
            assertThat(e.getDate()).isEqualTo(TODAY);
            assertThat(e.getPaymentMethod()).isEqualTo("Card");
        });

        send(post("/api/recurring/" + id + "/skip?dueDate=" + TODAY), alice, null).andExpect(status().isNoContent());
        assertThat(dates(alice)).hasSize(1);
        assertThat(overview(alice).at("/upcoming/0/waiting").asInt()).isZero();
    }

    @Test
    void pausingDropsTheMissedDates() throws Exception {
        create(alice, "Gym", "500.00", "WEEKLY", TODAY.plusDays(1), null, true);
        RecurringExpense r = recurring.findByUserIdOrderByNextDateAscIdAsc(alice.getId()).get(0);
        paused(r.getId(), true);
        r.reschedule(TODAY.minusDays(20));
        assertThat(run(alice)).isZero();
        assertThat(overview(alice).get("upcoming")).isEmpty();
        paused(r.getId(), false);
        assertThat(dates(alice)).isEmpty();
        assertThat(overview(alice).at("/items/0/nextDate").asText()).isEqualTo(TODAY.plusDays(1).toString());
    }

    @Test
    void editingKeepsTheDayUnlessTheDateOrFrequencyChanges() throws Exception {
        create(alice, "Rent", "100.00", "MONTHLY", TODAY.plusDays(3), null, false);
        RecurringExpense r = recurring.findByUserIdOrderByNextDateAscIdAsc(alice.getId()).get(0);
        r.setDueDay(31);
        edit(r.getId(), "House rent", "MONTHLY", TODAY.plusDays(3)).andExpect(status().isNoContent());
        assertThat(r.getTitle()).isEqualTo("House rent");
        assertThat(r.getDueDay()).isEqualTo(31);
        edit(r.getId(), "House rent", "YEARLY", TODAY.plusDays(3));
        assertThat(r.getDueDay()).isEqualTo(TODAY.plusDays(3).getDayOfMonth());
        send(delete("/api/recurring/" + r.getId()), alice, null).andExpect(status().isNoContent());
        assertThat(overview(alice).get("items")).isEmpty();
    }

    @Test
    void addsUpTheMonthlyCost() throws Exception {
        create(alice, "Weekly", "120.00", "WEEKLY", TODAY.plusDays(1), null, true);
        create(alice, "Monthly", "1000.00", "MONTHLY", TODAY.plusDays(1), null, true);
        create(alice, "Yearly", "1200.00", "YEARLY", TODAY.plusDays(1), null, true);
        assertMoney(overview(alice).get("monthlyCost"), "1620.00");
        assertThat(overview(alice).get("upcoming")).hasSize(4); // the weekly one twice
    }

    @Test
    void refusesBadInputAndOtherUsers() throws Exception {
        create(alice, "Old", "1.00", "WEEKLY", TODAY.minusYears(5), null, true).andExpect(status().isBadRequest());
        create(alice, "Ends early", "1.00", "WEEKLY", TODAY, TODAY.minusDays(1), true).andExpect(status().isBadRequest());
        create(alice, "", "0", "WEEKLY", TODAY, null, true).andExpect(status().isUnprocessableEntity());
        create(alice, "Daily", "1.00", "DAILY", TODAY, null, true).andExpect(status().isBadRequest());
        send(post("/api/recurring/run?today=" + TODAY.plusYears(1)), alice, null).andExpect(status().isBadRequest());

        create(alice, "Rent", "1.00", "MONTHLY", TODAY, null, false);
        long id = recurring.findByUserIdOrderByNextDateAscIdAsc(alice.getId()).get(0).getId();
        edit(bob, id, "Mine", "MONTHLY", TODAY).andExpect(status().isNotFound());
        send(post("/api/recurring/" + id + "/skip?dueDate=" + TODAY), bob, null).andExpect(status().isNotFound());
        send(delete("/api/recurring/" + id), bob, null).andExpect(status().isNotFound());
        assertThat(overview(bob).get("items")).isEmpty();
    }

    @Test
    void insightsNeedHistory() throws Exception {
        add(alice, "Lunch", "100.00", "Food", "2026-12-02");
        add(alice, "Old lunch", "10.00", "Food", "2026-11-02");
        assertThat(insights("2026-12", "2026-12-15")).isEmpty();
    }

    @Test
    void comparesWithTheUsualMonthUpToTheSameDay() throws Exception {
        for (String m : List.of("2026-10", "2026-11")) {
            add(alice, "Rent", "50000.00", "Bills", m + "-01");
            add(alice, "Food", "10000.00", "Food", m + "-10");
            add(alice, "Taxi", "6000.00", "Transportation", m + "-11");
            add(alice, "Late food", "8000.00", "Food", m + "-20");
        }
        add(alice, "Rent", "50000.00", "Bills", "2026-12-01");
        add(alice, "Food", "14000.00", "Food", "2026-12-05");
        add(alice, "Taxi", "1000.00", "Transportation", "2026-12-06");

        JsonNode found = insights("2026-12", "2026-12-15");
        assertThat(types(found)).containsExactly("CATEGORY_UP", "EXPECTED_TOTAL", "CATEGORY_DOWN", "BIGGEST");
        assertThat(found.get(0).get("name").asText()).isEqualTo("Food");
        assertMoney(found.get(0).get("usual"), "10000");
        assertMoney(found.get(1).get("amount"), "73000"); // 65,000 so far and the usual 8,000 after the 15th
        assertMoney(found.get(1).get("usual"), "74000");
        assertThat(found.get(2).get("name").asText()).isEqualTo("Transportation");
        assertThat(found.get(3).get("name").asText()).isEqualTo("Rent");

        // A finished month is compared as a whole, and nothing is left to expect.
        assertThat(types(insights("2026-12", "2027-01-15"))).doesNotContain("EXPECTED_TOTAL", "CATEGORY_UP");
    }

    @Test
    void findsTheExpensiveWeekday() throws Exception {
        LocalDate until = LocalDate.parse("2026-12-15");
        for (int i = 0; i < 30; i++) {
            LocalDate date = until.minusDays(i);
            add(alice, "Day", date.getDayOfWeek().name().equals("SATURDAY") ? "900.00" : "100.00", "Food", date.toString());
        }
        add(alice, "Rent", "90000.00", "Bills", "2026-12-01");
        JsonNode weekday = insights("2026-12", "2026-12-15").get(1);
        assertThat(weekday.get("type").asText()).isEqualTo("WEEKDAY");
        assertThat(weekday.get("name").asText()).isEqualTo("SATURDAY");
    }

    private ResultActions create(User user, String title, String amount, String frequency, LocalDate next,
                                 LocalDate end, boolean auto) throws Exception {
        return send(post("/api/recurring?today=" + TODAY), user, body(title, amount, frequency, next, end, auto));
    }

    private ResultActions edit(Long id, String title, String frequency, LocalDate next) throws Exception {
        return edit(alice, id, title, frequency, next);
    }

    private ResultActions edit(User user, Long id, String title, String frequency, LocalDate next) throws Exception {
        return send(put("/api/recurring/" + id + "?today=" + TODAY), user, body(title, "100.00", frequency, next, null, false));
    }

    private static String body(String title, String amount, String frequency, LocalDate next, LocalDate end, boolean auto) {
        return """
                {"title":"%s","amount":%s,"category":"Bills","paymentMethod":"Card","frequency":"%s",
                 "nextDate":"%s","endDate":%s,"autoAdd":%s}"""
                .formatted(title, amount, frequency, next, end == null ? null : "\"" + end + "\"", auto);
    }

    private void paused(Long id, boolean value) throws Exception {
        send(put("/api/recurring/" + id + "/paused?value=" + value + "&today=" + TODAY), alice, null)
                .andExpect(status().isNoContent());
    }

    private int run(User user) throws Exception {
        return read(send(post("/api/recurring/run?today=" + TODAY), user, null)).get("added").asInt();
    }

    private JsonNode overview(User user) throws Exception {
        em.flush();
        return read(send(get("/api/recurring?today=" + TODAY), user, null).andExpect(status().isOk()));
    }

    private JsonNode insights(String month, String today) throws Exception {
        return read(send(get("/api/insights?month=" + month + "&today=" + today), alice, null).andExpect(status().isOk()));
    }

    private List<LocalDate> dates(User user) {
        return expenses.findByUserId(user.getId()).stream().map(Expense::getDate).sorted().toList();
    }

    private static List<String> types(JsonNode insights) {
        List<String> types = new ArrayList<>();
        insights.forEach(i -> types.add(i.get("type").asText()));
        return types;
    }

    private static void assertMoney(JsonNode actual, String expected) {
        assertThat(actual.decimalValue()).isEqualByComparingTo(expected);
    }

    private ResultActions send(MockHttpServletRequestBuilder request, User user, String body) throws Exception {
        request.header("Authorization", "Bearer " + jwtService.generateToken(user.getId()));
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return mvc.perform(request);
    }

    private JsonNode read(ResultActions result) throws Exception {
        return json.readTree(result.andReturn().getResponse().getContentAsString());
    }

    private void add(User user, String title, String amount, String category, String date) {
        Expense e = new Expense();
        e.setTitle(title);
        e.setAmount(new BigDecimal(amount));
        e.setCategory(category);
        e.setDate(LocalDate.parse(date));
        e.setUser(user);
        expenses.save(e);
    }

    private User createUser(String username) {
        User user = new User();
        user.setUsername(username);
        user.setEmail(username + "@example.com");
        user.setFirstName(username);
        user.setLastName("Test");
        user.setPassword("unused");
        user.setIsEmailVerified(true);
        return users.save(user);
    }
}
