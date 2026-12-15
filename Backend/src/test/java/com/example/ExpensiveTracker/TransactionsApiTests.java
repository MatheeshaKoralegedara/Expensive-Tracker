package com.example.ExpensiveTracker;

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
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.net.URI;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Search, paging, suggestions, bulk actions and the payment/note/tag fields. */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class TransactionsApiTests {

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
    void savesCleansAndReplacesPaymentNoteAndTags() throws Exception {
        long id = add(alice, "Keells", "10.00", "Food", "2026-12-01", "Card", "  weekly shop ",
                List.of("#Family", "family ", "Home", "#"));
        JsonNode saved = search(alice, "").get("items").get(0);
        assertThat(saved.get("paymentMethod").asText()).isEqualTo("Card");
        assertThat(saved.get("note").asText()).isEqualTo("weekly shop");
        assertThat(texts(saved.get("tags"))).containsExactlyInAnyOrder("family", "home");

        send(put("/api/expenses/" + id), alice,
                body("Keells", "10.00", "Food", "2026-12-01", null, "", List.of("home", "new")))
                .andExpect(status().isOk());
        saved = search(alice, "").get("items").get(0);
        assertThat(saved.get("paymentMethod").isNull()).isTrue();
        assertThat(saved.get("note").isNull()).isTrue();
        assertThat(texts(saved.get("tags"))).containsExactlyInAnyOrder("home", "new");
    }

    @Test
    void everyTableHasAPrimaryKey() {
        List<?> without = em.createNativeQuery("select t.table_name from information_schema.tables t "
                + "where lower(t.table_schema) = 'public' and t.table_type = 'BASE TABLE' and not exists ("
                + "select 1 from information_schema.table_constraints c where c.table_schema = t.table_schema "
                + "and c.table_name = t.table_name and c.constraint_type = 'PRIMARY KEY')").getResultList();
        assertThat(without).as("Aiven's MySQL refuses these tables").isEmpty();
        assertThat(em.createNativeQuery("select table_name from information_schema.tables "
                + "where lower(table_name) = 'expense_tag'").getResultList()).hasSize(1);
    }

    @Test
    void keepsOneOfTwoTagsThatMySqlTreatsAsEqual() throws Exception {
        add(alice, "Coffee", "10.00", "Food", "2026-12-01", null, null, List.of("caf\u00e9", "cafe", "\u0d9a\u0dd2", "\u0d9a"));
        assertThat(texts(search(alice, "").get("items").get(0).get("tags")))
                .containsExactlyInAnyOrder("caf\u00e9", "\u0d9a\u0dd2", "\u0d9a");
    }

    @Test
    void newFieldsAreOptionalAndValidated() throws Exception {
        add(alice, "Plain", "10.00", "Food", "2026-12-01", null, null, null);
        send(post("/api/expenses"), alice, body("Bad", "1.00", "Food", "2026-12-01", "Cheque", "x".repeat(501),
                List.of("t".repeat(31))))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errors.paymentMethod").exists())
                .andExpect(jsonPath("$.errors.note").exists())
                .andExpect(jsonPath("$.errors['tags[0]']").exists());
    }

    @Test
    void searchLooksInTitleNoteAndTagsWithoutDuplicates() throws Exception {
        add(alice, "Work lunch", "1.00", "Food", "2026-12-01", null, null, null);
        add(alice, "Taxi", "2.00", "Transportation", "2026-12-02", null, "to WORK", null);
        add(alice, "Pens", "4.00", "Other", "2026-12-03", null, null, List.of("work", "homework"));
        add(alice, "Movie", "8.00", "Entertainment", "2026-12-04", null, null, null);
        add(bob, "Bob work", "100.00", "Food", "2026-12-01", null, null, List.of("work"));

        JsonNode found = search(alice, "q=work");
        assertThat(titles(found)).containsExactly("Pens", "Taxi", "Work lunch");
        assertThat(found.get("totalItems").asLong()).isEqualTo(3);
        assertThat(found.get("totalAmount").decimalValue()).isEqualByComparingTo("7.00");
        assertThat(titles(search(alice, "q=%23homework"))).containsExactly("Pens");
    }

    @Test
    void percentAndUnderscoreAreSearchedLiterally() throws Exception {
        add(alice, "50% off!", "1.00", "Other", "2026-12-01", null, null, null);
        add(alice, "Full price", "1.00", "Other", "2026-12-01", null, null, null);
        assertThat(titles(search(alice, "q=%25"))).containsExactly("50% off!");
        assertThat(titles(search(alice, "q=off!"))).containsExactly("50% off!");
        assertThat(titles(search(alice, "q=_"))).isEmpty();
    }

    @Test
    void combinesFilters() throws Exception {
        add(alice, "Match", "50.00", "Food", "2026-12-10", "Cash", null, null);
        add(alice, "Wrong category", "50.00", "Bills", "2026-12-10", "Cash", null, null);
        add(alice, "Wrong payment", "50.00", "Food", "2026-12-10", "Card", null, null);
        add(alice, "Too early", "50.00", "Food", "2026-12-04", "Cash", null, null);
        add(alice, "Too late", "50.00", "Food", "2026-12-16", "Cash", null, null);
        add(alice, "Too small", "49.99", "Food", "2026-12-10", "Cash", null, null);
        add(alice, "Too big", "50.01", "Food", "2026-12-10", "Cash", null, null);

        assertThat(titles(search(alice,
                "category=Food&paymentMethod=Cash&from=2026-12-05&to=2026-12-15&min=50&max=50")))
                .containsExactly("Match");
    }

    @Test
    void pagesAndSortsWhileTotalsCoverEveryMatch() throws Exception {
        for (int i = 1; i <= 5; i++) {
            add(alice, "Item " + i, i + ".10", "Food", "2026-12-01", null, null, null);
        }
        List<String> seen = new ArrayList<>();
        for (int page = 0; page < 3; page++) {
            JsonNode result = search(alice, "size=2&page=" + page);
            assertThat(result.get("totalItems").asLong()).isEqualTo(5);
            assertThat(result.get("totalPages").asInt()).isEqualTo(3);
            assertThat(result.get("totalAmount").decimalValue()).isEqualByComparingTo("15.50");
            seen.addAll(titles(result));
        }
        assertThat(seen).containsExactly("Item 5", "Item 4", "Item 3", "Item 2", "Item 1");
        assertThat(titles(search(alice, "sort=amount&dir=asc&size=1"))).containsExactly("Item 1");
        assertThat(search(alice, "q=nothing").get("totalAmount").decimalValue()).isEqualByComparingTo("0");

        send(get("/api/expenses/search?sort=user.password"), alice, null).andExpect(status().isBadRequest());
        send(get("/api/expenses/search?from=yesterday"), alice, null).andExpect(status().is4xxClientError());
    }

    @Test
    void suggestsEachTitleOnceWithItsLatestDetails() throws Exception {
        add(alice, "keells", "1.00", "Other", "2026-12-01", "Cash", null, null);
        add(alice, "Keells", "1.00", "Food", "2026-12-05", "Card", null, null);
        add(bob, "Bob secret", "1.00", "Food", "2026-12-05", null, null, null);

        JsonNode list = read(send(get("/api/expenses/suggestions"), alice, null).andExpect(status().isOk()));
        assertThat(list.size()).isEqualTo(1);
        assertThat(list.get(0).get("title").asText()).isEqualTo("Keells");
        assertThat(list.get(0).get("category").asText()).isEqualTo("Food");
        assertThat(list.get(0).get("paymentMethod").asText()).isEqualTo("Card");
    }

    @Test
    void bulkActionsChangeEverySelectedExpense() throws Exception {
        long a = add(alice, "A", "1.00", "Food", "2026-12-01", null, null, List.of("old"));
        long b = add(alice, "B", "1.00", "Food", "2026-12-01", null, null, null);
        add(alice, "Untouched", "1.00", "Food", "2026-12-01", null, null, null);

        bulk(alice, List.of(a, b), "SET_CATEGORY", "Bills")
                .andExpect(status().isOk()).andExpect(jsonPath("$.affected").value(2));
        bulk(alice, List.of(a, b), "ADD_TAG", "#Trip").andExpect(status().isOk());
        assertThat(titles(search(alice, "category=Bills"))).containsExactly("B", "A");
        assertThat(titles(search(alice, "q=trip"))).containsExactly("B", "A");
        assertThat(titles(search(alice, "q=old"))).containsExactly("A");

        bulk(alice, List.of(a, b), "DELETE", null).andExpect(status().isOk());
        assertThat(titles(search(alice, ""))).containsExactly("Untouched");
    }

    @Test
    void bulkRefusesEverythingIfOneExpenseIsNotYours() throws Exception {
        long mine = add(alice, "Mine", "1.00", "Food", "2026-12-01", null, null, null);
        long bobs = add(bob, "Bobs", "1.00", "Food", "2026-12-01", null, null, null);

        for (String action : List.of("DELETE", "SET_CATEGORY", "ADD_TAG")) {
            bulk(alice, List.of(mine, bobs), action, "Bills").andExpect(status().isNotFound());
        }
        em.flush();
        em.clear();
        assertThat(expenses.findById(mine).orElseThrow().getCategory()).isEqualTo("Food");
        assertThat(expenses.findById(mine).orElseThrow().getTags()).isEmpty();
        assertThat(expenses.findById(bobs).orElseThrow().getCategory()).isEqualTo("Food");
    }

    @Test
    void bulkTagStopsAtTenTagsWithoutChangingAnything() throws Exception {
        long free = add(alice, "Free", "1.00", "Food", "2026-12-01", null, null, null);
        long full = add(alice, "Full", "1.00", "Food", "2026-12-01", null, null,
                List.of("1", "2", "3", "4", "5", "6", "7", "8", "9", "10"));
        bulk(alice, List.of(free, full), "ADD_TAG", "extra").andExpect(status().isBadRequest());
        assertThat(titles(search(alice, "q=extra"))).isEmpty();
    }

    @Test
    void bulkValidatesItsInput() throws Exception {
        long a = add(alice, "A", "1.00", "Food", "2026-12-01", null, null, null);
        bulk(alice, List.of(), "DELETE", null).andExpect(status().isUnprocessableEntity());
        bulk(alice, List.of(a), "SET_CATEGORY", " ").andExpect(status().isBadRequest());
        bulk(alice, List.of(a), "ADD_TAG", "#").andExpect(status().isBadRequest());
        bulk(alice, List.of(a), "EXPLODE", null).andExpect(status().isBadRequest());
        mvc.perform(post("/api/expenses/bulk")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/expenses/search")).andExpect(status().isUnauthorized());
    }

    // ---- helpers --------------------------------------------------------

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

    private String body(String title, String amount, String category, String date,
                        String payment, String note, List<String> tags) throws Exception {
        Map<String, Object> map = new HashMap<>();
        map.put("title", title);
        map.put("amount", new BigDecimal(amount));
        map.put("category", category);
        map.put("date", date);
        map.put("paymentMethod", payment);
        map.put("note", note);
        map.put("tags", tags);
        return json.writeValueAsString(map);
    }

    private long add(User owner, String title, String amount, String category, String date,
                     String payment, String note, List<String> tags) throws Exception {
        return read(send(post("/api/expenses"), owner, body(title, amount, category, date, payment, note, tags))
                .andExpect(status().isOk())).get("id").asLong();
    }

    private ResultActions bulk(User user, List<Long> ids, String action, String value) throws Exception {
        Map<String, Object> map = new HashMap<>();
        map.put("ids", ids);
        map.put("action", action);
        map.put("value", value);
        return send(post("/api/expenses/bulk"), user, json.writeValueAsString(map));
    }

    /** Reads through the database rather than objects cached by earlier calls in the same test. */
    private JsonNode search(User user, String query) throws Exception {
        em.flush();
        em.clear();
        return read(send(get(URI.create("/api/expenses/search?" + query)), user, null).andExpect(status().isOk()));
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

    private static List<String> titles(JsonNode page) {
        List<String> out = new ArrayList<>();
        page.get("items").forEach(e -> out.add(e.get("title").asText()));
        return out;
    }

    private static List<String> texts(JsonNode array) {
        List<String> out = new ArrayList<>();
        array.forEach(n -> out.add(n.asText()));
        return out;
    }
}
