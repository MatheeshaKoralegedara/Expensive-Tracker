package com.example.ExpensiveTracker;

import com.example.ExpensiveTracker.model.Expense;
import com.example.ExpensiveTracker.model.User;
import com.example.ExpensiveTracker.repository.ExpenseRepository;
import com.example.ExpensiveTracker.repository.UserRepository;
import com.example.ExpensiveTracker.security.JwtService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class SecurityAndExpenseApiTests {

    private static final String PASSWORD = "Secret#123";

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private UserRepository users;
    @Autowired private ExpenseRepository expenses;
    @Autowired private JwtService jwtService;

    private User alice;
    private User bob;

    @BeforeEach
    void setUp() {
        alice = createUser("alice");
        bob = createUser("bob");
    }

    // ---- authentication -------------------------------------------------

    @Test
    void requestWithoutTokenIsRejected() throws Exception {
        mvc.perform(get("/api/expenses")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/users/me")).andExpect(status().isUnauthorized());
    }

    @Test
    void oldGuessableDummyTokenIsRejected() throws Exception {
        mvc.perform(get("/api/expenses").header("Authorization", "Bearer dummy-token-" + bob.getId()))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void tokenSignedWithAnotherKeyIsRejected() throws Exception {
        JwtService attacker = new JwtService("attacker-secret-0123456789abcdefghijklmn", Duration.ofHours(1));
        mvc.perform(get("/api/expenses").header("Authorization", "Bearer " + attacker.generateToken(bob.getId())))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void expiredTokenIsRejected() throws Exception {
        JwtService sameKeyButExpired = new JwtService("test-secret-0123456789abcdefghijklmnopqrstuv", Duration.ofSeconds(-5));
        mvc.perform(get("/api/expenses").header("Authorization", "Bearer " + sameKeyButExpired.generateToken(alice.getId())))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void loginReturnsJwtThatIdentifiesTheUser() throws Exception {
        MvcResult result = mvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"alice\",\"password\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isOk())
                .andReturn();
        String token = json.readTree(result.getResponse().getContentAsString()).get("token").asText();
        assertThat(token).doesNotStartWith("dummy-token").contains(".");

        mvc.perform(get("/api/users/me").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("alice"));
    }

    @Test
    void wrongPasswordIsRejected() throws Exception {
        mvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"alice\",\"password\":\"wrong\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.token").doesNotExist());
    }

    // ---- ownership ------------------------------------------------------

    @Test
    void userCannotReadUpdateOrDeleteAnotherUsersExpense() throws Exception {
        Expense bobs = saveExpense(bob, "Bob's rent", "50000.00", "Bills", LocalDate.now());

        mvc.perform(get("/api/expenses").header("Authorization", bearer(alice)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));

        mvc.perform(put("/api/expenses/" + bobs.getId()).header("Authorization", bearer(alice))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body("Hacked", "1.00", "Other", LocalDate.now())))
                .andExpect(status().isNotFound());

        mvc.perform(delete("/api/expenses/" + bobs.getId()).header("Authorization", bearer(alice)))
                .andExpect(status().isNotFound());

        Expense stillThere = expenses.findById(bobs.getId()).orElseThrow();
        assertThat(stillThere.getTitle()).isEqualTo("Bob's rent");
    }

    @Test
    void clientCannotOverwriteAnotherUsersExpenseBySendingItsId() throws Exception {
        Expense bobs = saveExpense(bob, "Bob's rent", "50000.00", "Bills", LocalDate.now());

        String withId = "{\"id\":" + bobs.getId() + ",\"title\":\"Mine now\",\"amount\":1,"
                + "\"category\":\"Other\",\"date\":\"" + LocalDate.now() + "\"}";
        mvc.perform(post("/api/expenses").header("Authorization", bearer(alice))
                        .contentType(MediaType.APPLICATION_JSON).content(withId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(org.hamcrest.Matchers.not(bobs.getId().intValue())));

        assertThat(expenses.findById(bobs.getId()).orElseThrow().getTitle()).isEqualTo("Bob's rent");
    }

    @Test
    void expenseResponseDoesNotExposeTheOwner() throws Exception {
        mvc.perform(post("/api/expenses").header("Authorization", bearer(alice))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body("Coffee", "450.00", "Food", LocalDate.now())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user").doesNotExist())
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("password"))));
    }

    // ---- validation & money ---------------------------------------------

    @Test
    void invalidExpenseIsRejected() throws Exception {
        mvc.perform(post("/api/expenses").header("Authorization", bearer(alice))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body("", "-5", "Food", LocalDate.now())))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errors.title").exists())
                .andExpect(jsonPath("$.errors.amount").exists());
    }

    @Test
    void totalsAreExactToTheCent() throws Exception {
        LocalDate today = LocalDate.now();
        for (String amount : new String[]{"0.10", "0.20", "1000.05"}) {
            mvc.perform(post("/api/expenses").header("Authorization", bearer(alice))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(body("Item " + amount, amount, "Food", today)))
                    .andExpect(status().isOk());
        }

        assertThat(readDecimal("/api/expenses/total")).isEqualByComparingTo("1000.35");
        assertThat(readDecimal("/api/expenses/weekly-summary")).isEqualByComparingTo("1000.35");

        JsonNode categories = readJson("/api/expenses/category-summary");
        assertThat(categories.get("Food").decimalValue()).isEqualByComparingTo("1000.35");
    }

    @Test
    void weeklyTrendCoversSevenDaysAndIgnoresOlderSpend() throws Exception {
        LocalDate today = LocalDate.now();
        saveExpense(alice, "Today", "100.50", "Food", today);
        saveExpense(alice, "Today too", "0.25", "Food", today);
        saveExpense(alice, "Six days ago", "20.00", "Bills", today.minusDays(6));
        saveExpense(alice, "Too old", "999.00", "Bills", today.minusDays(7));

        JsonNode trend = readJson("/api/expenses/weekly-trend");
        assertThat(trend.size()).isEqualTo(7);
        assertThat(trend.get(today.toString()).decimalValue()).isEqualByComparingTo("100.75");
        assertThat(trend.get(today.minusDays(6).toString()).decimalValue()).isEqualByComparingTo("20.00");
        assertThat(trend.has(today.minusDays(7).toString())).isFalse();
        assertThat(readDecimal("/api/expenses/weekly-summary")).isEqualByComparingTo("120.75");
    }

    // ---- helpers --------------------------------------------------------

    private User createUser(String username) {
        User user = new User();
        user.setUsername(username);
        user.setEmail(username + "@example.com");
        user.setFirstName(username);
        user.setLastName("Test");
        user.setPassword(new BCryptPasswordEncoder().encode(PASSWORD));
        user.setIsEmailVerified(true);
        return users.save(user);
    }

    private Expense saveExpense(User owner, String title, String amount, String category, LocalDate date) {
        Expense expense = new Expense();
        expense.setTitle(title);
        expense.setAmount(new BigDecimal(amount));
        expense.setCategory(category);
        expense.setDate(date);
        expense.setUser(owner);
        return expenses.save(expense);
    }

    private String bearer(User user) {
        return "Bearer " + jwtService.generateToken(user.getId());
    }

    private static String body(String title, String amount, String category, LocalDate date) {
        return "{\"title\":\"" + title + "\",\"amount\":" + amount
                + ",\"category\":\"" + category + "\",\"date\":\"" + date + "\"}";
    }

    private JsonNode readJson(String url) throws Exception {
        String content = mvc.perform(get(url).header("Authorization", bearer(alice)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return json.readTree(content);
    }

    private BigDecimal readDecimal(String url) throws Exception {
        return readJson(url).decimalValue();
    }
}
