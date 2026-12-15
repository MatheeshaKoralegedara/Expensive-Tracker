package com.example.ExpensiveTracker;

import com.example.ExpensiveTracker.model.Expense;
import com.example.ExpensiveTracker.model.User;
import com.example.ExpensiveTracker.repository.ExpenseRepository;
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
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** The monthly summary and the monthly limits. */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class MonthlyBudgetApiTests {

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private UserRepository users;
    @Autowired private ExpenseRepository expenses;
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
    void countsOnlyTheChosenMonthAndUser() throws Exception {
        add(alice, "10.00", "Food", "2026-11-30");
        add(alice, "20.10", "Food", "2026-12-01");
        add(alice, "30.20", "Bills", "2026-12-31");
        add(alice, "40.00", "Food", "2027-01-01");
        add(bob, "500.00", "Food", "2026-12-10");

        JsonNode dec = summary(alice, "2026-12", "2027-02-01");
        assertMoney(dec.get("total"), "50.30");
        assertThat(dec.get("count").asInt()).isEqualTo(2);
        assertThat(dec.get("daily")).hasSize(31);
        assertMoney(dec.get("daily").get(0).get("amount"), "20.10");
        assertMoney(dec.get("daily").get(1).get("amount"), "0");
        assertThat(dec.get("categories").get(0).get("name").asText()).isEqualTo("Bills");
        assertThat(dec.get("recent")).hasSize(2);
        assertThat(dec.get("recent").get(0).get("date").asText()).isEqualTo("2026-12-31");
    }

    @Test
    void currentMonthIsComparedOverTheSameDays() throws Exception {
        add(alice, "100.00", "Food", "2026-11-15");
        add(alice, "900.00", "Food", "2026-11-16");
        add(alice, "150.00", "Food", "2026-12-15");
        add(alice, "60.00", "Food", "2026-12-20"); // dated ahead: in the total, not in the comparison

        JsonNode dec = summary(alice, "2026-12", "2026-12-15");
        assertMoney(dec.get("total"), "210.00");
        assertMoney(dec.at("/comparison/current"), "150.00");
        assertMoney(dec.at("/comparison/previous"), "100.00");
        assertThat(dec.at("/comparison/previousTo").asText()).isEqualTo("2026-11-15");
        assertMoney(dec.get("averagePerDay"), "10.00");

        // Once December is over, whole months are compared.
        JsonNode later = summary(alice, "2026-12", "2027-01-10");
        assertMoney(later.at("/comparison/current"), "210.00");
        assertMoney(later.at("/comparison/previous"), "1000.00");
        assertMoney(later.get("averagePerDay"), "6.77");
    }

    @Test
    void handlesShortMonthsLeapYearsAndTheYearChange() throws Exception {
        assertThat(summary(alice, "2027-03", "2027-03-31").at("/comparison/previousTo").asText()).isEqualTo("2027-02-28");
        assertThat(summary(alice, "2028-02", "2028-06-01").get("daily")).hasSize(29);
        assertThat(summary(alice, "2027-01", "2027-03-01").at("/comparison/previousFrom").asText()).isEqualTo("2026-12-01");
    }

    @Test
    void anEmptyMonthIsAllZeros() throws Exception {
        JsonNode s = summary(alice, "2026-12", "2026-12-01");
        assertMoney(s.get("total"), "0");
        assertMoney(s.get("averagePerDay"), "0");
        assertMoney(s.at("/comparison/previous"), "0");
        assertThat(s.get("limit").isNull()).isTrue();
        assertThat(s.get("week").isNull()).isTrue();
        assertThat(s.get("categories")).isEmpty();
        assertThat(s.get("recent")).isEmpty();
    }

    @Test
    void savesChangesAndRemovesLimits() throws Exception {
        add(alice, "80.00", "Food", "2026-12-02");
        save(alice, "{\"overall\": 1000, \"categories\": {\"Food\": 100.50, \"Bills\": 200, \"Health\": 0}}")
                .andExpect(status().isNoContent());
        JsonNode s = summary(alice, "2026-12", "2026-12-15");
        assertMoney(s.get("limit"), "1000");
        assertThat(s.get("categories")).hasSize(2); // Bills has a limit but no spending
        assertMoney(s.get("categories").get(0).get("limit"), "100.50");
        assertMoney(s.get("categories").get(1).get("spent"), "0");

        save(alice, "{\"categories\": {\"Food\": 90, \"Other\": 5}}").andExpect(status().isNoContent());
        s = summary(alice, "2026-12", "2026-12-15");
        assertThat(s.get("limit").isNull()).isTrue();
        assertThat(s.get("categories")).hasSize(2);
        assertMoney(s.get("categories").get(0).get("limit"), "90");
        assertThat(s.get("categories").get(1).get("name").asText()).isEqualTo("Other");
    }

    @Test
    void limitsBelongToOneUser() throws Exception {
        save(alice, "{\"overall\": 1000, \"categories\": {\"Food\": 100}}");
        save(bob, "{\"overall\": 7}");
        assertMoney(summary(alice, "2026-12", "2026-12-15").get("limit"), "1000");
        JsonNode s = summary(bob, "2026-12", "2026-12-15");
        assertMoney(s.get("limit"), "7");
        assertThat(s.get("categories")).isEmpty();
    }

    @Test
    void refusesBadLimitsAndDates() throws Exception {
        save(alice, "{\"overall\": -1}").andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errors.overall").exists());
        save(alice, "{\"categories\": {\"Food\": 1.555}}").andExpect(status().isUnprocessableEntity());
        save(alice, "{\"categories\": {\"Yachts\": 5}}").andExpect(status().isBadRequest());
        save(alice, "{\"categories\": {\"Food\": \"lots\"}}").andExpect(status().isBadRequest());
        mvc.perform(get("/api/summary?month=nope&today=2026-12-15").header("Authorization", token(alice)))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/summary?month=2026-12&today=2026-12-15")).andExpect(status().is4xxClientError());
    }

    @Test
    void weeklyBudgetShowsOnlyForTheCurrentMonth() throws Exception {
        alice.setWeeklyBudget(new BigDecimal("500"));
        users.saveAndFlush(alice);
        add(alice, "30.00", "Food", "2026-11-28");
        add(alice, "99.00", "Food", "2026-11-25");
        add(alice, "20.00", "Food", "2026-12-02");

        JsonNode week = summary(alice, "2026-12", "2026-12-02").get("week");
        assertMoney(week.get("spent"), "50.00"); // 26 Nov to 2 Dec
        assertMoney(week.get("limit"), "500");
        assertThat(summary(alice, "2026-11", "2026-12-02").get("week").isNull()).isTrue();
    }

    private JsonNode summary(User user, String month, String today) throws Exception {
        em.flush();
        em.clear();
        String body = mvc.perform(get("/api/summary").param("month", month).param("today", today)
                        .header("Authorization", token(user)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readTree(body);
    }

    private ResultActions save(User user, String body) throws Exception {
        return mvc.perform(put("/api/budgets").header("Authorization", token(user))
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private static void assertMoney(JsonNode actual, String expected) {
        assertThat(actual.decimalValue()).isEqualByComparingTo(expected);
    }

    private String token(User user) {
        return "Bearer " + jwtService.generateToken(user.getId());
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

    private void add(User user, String amount, String category, String date) {
        Expense e = new Expense();
        e.setTitle("Test");
        e.setAmount(new BigDecimal(amount));
        e.setCategory(category);
        e.setDate(LocalDate.parse(date));
        e.setUser(user);
        expenses.save(e);
    }
}
