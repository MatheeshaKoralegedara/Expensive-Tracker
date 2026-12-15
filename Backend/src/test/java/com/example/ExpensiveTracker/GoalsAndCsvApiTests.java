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
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.Collections;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Savings goals, and CSV export and import. */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class GoalsAndCsvApiTests {

    private static final String ROW = "{\"title\":\"%s\",\"amount\":%s,\"category\":\"Food\",\"date\":\"2026-12-01\",\"tags\":[\"trip\"]}";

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

    @Test
    void savesMoneyInAGoal() throws Exception {
        long id = goal("Laptop", "250000");
        entry(alice, id, "10000.50").andExpect(status().isNoContent());
        entry(alice, id, "5000").andExpect(status().isNoContent());
        entry(alice, id, "-3000").andExpect(status().isNoContent());

        JsonNode goal = goals(alice).get(0);
        assertThat(goal.get("saved").decimalValue()).isEqualByComparingTo("12000.50");
        assertThat(goal.get("createdOn").asText()).isEqualTo(LocalDate.now().toString());
        assertThat(entries(id)).hasSize(3);
        assertThat(expenses.findByUserId(alice.getId())).isEmpty();
    }

    @Test
    void neverGoesBelowZero() throws Exception {
        long id = goal("Trip", "1000");
        entry(alice, id, "100");
        entry(alice, id, "-100.01").andExpect(status().isBadRequest());
        entry(alice, id, "0").andExpect(status().isBadRequest());
        entry(alice, id, "-60").andExpect(status().isNoContent());

        long first = entries(id).get(1).get("id").asLong();
        long withdrawal = entries(id).get(0).get("id").asLong();
        send(delete("/api/goals/" + id + "/entries/" + first), alice, null).andExpect(status().isBadRequest());
        send(delete("/api/goals/" + id + "/entries/" + withdrawal), alice, null).andExpect(status().isNoContent());
        assertThat(goals(alice).get(0).get("saved").decimalValue()).isEqualByComparingTo("100");
    }

    @Test
    void editsAndDeletesAGoalWithItsHistory() throws Exception {
        long id = goal("Trip", "1000");
        entry(alice, id, "100");
        send(put("/api/goals/" + id), alice, "{\"name\":\"Big trip\",\"target\":2000,\"targetDate\":\"2027-06-01\"}")
                .andExpect(status().isNoContent());
        assertThat(goals(alice).get(0).get("name").asText()).isEqualTo("Big trip");
        assertThat(goals(alice).get(0).get("targetDate").asText()).isEqualTo("2027-06-01");
        send(delete("/api/goals/" + id), alice, null).andExpect(status().isNoContent());
        assertThat(goals(alice)).isEmpty();
    }

    @Test
    void goalsAreCheckedAndPrivate() throws Exception {
        send(post("/api/goals"), alice, "{\"name\":\" \",\"target\":0}").andExpect(status().isUnprocessableEntity());
        long id = goal("Secret", "1000");
        entry(alice, id, "100");
        long entryId = entries(id).get(0).get("id").asLong();
        assertThat(goals(bob)).isEmpty();
        entry(bob, id, "5").andExpect(status().isNotFound());
        send(get("/api/goals/" + id + "/entries"), bob, null).andExpect(status().isNotFound());
        send(put("/api/goals/" + id), bob, "{\"name\":\"Mine\",\"target\":1}").andExpect(status().isNotFound());
        send(delete("/api/goals/" + id), bob, null).andExpect(status().isNotFound());

        long other = goal("Other", "10");
        send(delete("/api/goals/" + other + "/entries/" + entryId), alice, null).andExpect(status().isNotFound());
    }

    @Test
    void exportsEveryMatchSafely() throws Exception {
        add(alice, "Tea, \"milk\"", "Food", "line 1\nline 2", Set.of("b", "a"));
        add(alice, "=HYPERLINK(1)", "Food", "@cmd", Set.of());
        add(alice, "කිරි பால்", "Food", null, Set.of());
        add(alice, "Bus", "Transportation", null, Set.of());
        add(bob, "Bob's", "Food", null, Set.of());

        String csv = send(get("/api/expenses/export?category=Food&sort=title&dir=asc"), alice, null)
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(csv).startsWith("\uFEFFDate,Title,Category,Amount,Paid with,Note,Tags\r\n");
        assertThat(csv).contains("2026-12-01,\"Tea, \"\"milk\"\"\",Food,10.50,Card,\"line 1\nline 2\",\"a, b\"\r\n");
        assertThat(csv).contains(",'=HYPERLINK(1),").contains(",'@cmd,").contains("කිරි பால்");
        assertThat(csv).doesNotContain("Bus").doesNotContain("Bob");
        send(get("/api/expenses/export?sort=password"), alice, null).andExpect(status().isBadRequest());
    }

    @Test
    void importsAllRowsOrNone() throws Exception {
        String good = ROW.formatted("Lunch", "100.25");
        send(post("/api/expenses/import"), alice, list(good, ROW.formatted("Bad", "0")))
                .andExpect(status().isUnprocessableEntity());
        assertThat(expenses.findByUserId(alice.getId())).isEmpty();

        JsonNode result = read(send(post("/api/expenses/import"), alice, list(good, ROW.formatted("Tea", "5"))));
        assertThat(result.get("imported").asInt()).isEqualTo(2);
        assertThat(expenses.findByUserId(alice.getId())).hasSize(2)
                .allSatisfy(e -> assertThat(e.getTags()).containsExactly("trip"));
    }

    @Test
    void limitsTheSizeOfAnImport() throws Exception {
        send(post("/api/expenses/import"), alice, list()).andExpect(status().isUnprocessableEntity());
        String[] rows = Collections.nCopies(1001, ROW.formatted("Lunch", "1")).toArray(String[]::new);
        send(post("/api/expenses/import"), alice, list(rows)).andExpect(status().isUnprocessableEntity());
    }

    private static String list(String... rows) {
        return "{\"expenses\":[" + String.join(",", rows) + "]}";
    }

    private long goal(String name, String target) throws Exception {
        send(post("/api/goals"), alice, "{\"name\":\"" + name + "\",\"target\":" + target + "}")
                .andExpect(status().isNoContent());
        JsonNode all = goals(alice);
        return all.get(all.size() - 1).get("id").asLong();
    }

    private ResultActions entry(User user, long id, String amount) throws Exception {
        return send(post("/api/goals/" + id + "/entries"), user, "{\"amount\":" + amount + ",\"date\":\"2026-12-01\"}");
    }

    private JsonNode goals(User user) throws Exception {
        return read(send(get("/api/goals"), user, null).andExpect(status().isOk()));
    }

    private JsonNode entries(long id) throws Exception {
        return read(send(get("/api/goals/" + id + "/entries"), alice, null).andExpect(status().isOk()));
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

    private void add(User user, String title, String category, String note, Set<String> tags) {
        Expense e = new Expense();
        e.setTitle(title);
        e.setAmount(new BigDecimal("10.50"));
        e.setCategory(category);
        e.setPaymentMethod("Card");
        e.setNote(note);
        e.getTags().addAll(tags);
        e.setDate(LocalDate.parse("2026-12-01"));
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
