package com.example.ExpensiveTracker;

import com.example.ExpensiveTracker.model.User;
import com.example.ExpensiveTracker.repository.UserRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Runs against a small local server that stands in for Brevo, so the real HTTP call is tested. */
@SpringBootTest
@AutoConfigureMockMvc
class EmailVerificationApiTests {

    private static final HttpServer BREVO = startBrevo();
    private static final List<String> SENT = new CopyOnWriteArrayList<>();
    private static volatile String apiKeySeen;
    private static volatile int answer = 201;

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private UserRepository users;

    private static HttpServer startBrevo() {
        try {
            HttpServer server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
            server.createContext("/v3/smtp/email", exchange -> {
                apiKeySeen = exchange.getRequestHeaders().getFirst("api-key");
                String body = new String(exchange.getRequestBody().readAllBytes(), "UTF-8");
                if (answer == 201) SENT.add(body);
                byte[] reply = "{}".getBytes();
                exchange.sendResponseHeaders(answer, reply.length);
                exchange.getResponseBody().write(reply);
                exchange.close();
            });
            server.start();
            return server;
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    @DynamicPropertySource
    static void brevo(DynamicPropertyRegistry registry) {
        registry.add("app.brevo.api-key", () -> "test-key");
        registry.add("app.brevo.url", () -> "http://localhost:" + BREVO.getAddress().getPort() + "/v3");
        registry.add("spring.mail.from", () -> "sender@example.com");
    }

    @BeforeEach
    void reset() {
        SENT.clear();
        answer = 201;
    }

    @AfterEach
    void removeUser() {
        User user = users.findByUsername("newbie");
        if (user != null) users.delete(user);
    }

    @AfterAll
    static void stop() {
        BREVO.stop(0);
    }

    private ResultActions postJson(String path, String body) throws Exception {
        return mvc.perform(post("/api/auth/" + path).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private ResultActions register() throws Exception {
        return postJson("register", """
            {"username":"newbie","email":"newbie@example.com","firstName":"<b>New</b>","lastName":"Person",
             "password":"Secret@123","confirmPassword":"Secret@123","agreeToTerms":true}""");
    }

    private ResultActions login() throws Exception {
        return postJson("login", "{\"username\":\"newbie\",\"password\":\"Secret@123\"}");
    }

    private ResultActions resend() throws Exception {
        return postJson("resend-verification", "{\"email\":\"Newbie@example.com\"}");
    }

    private ResultActions verify(String token) throws Exception {
        return mvc.perform(post("/api/auth/verify-email").param("token", token));
    }

    private User user() {
        return users.findByUsername("newbie");
    }

    private void lastSent(LocalDateTime time) {
        users.setVerificationSentAt(user().getId(), time);
    }

    @Test
    void registrationSendsTheLinkThroughBrevoAndTheLinkWorksOnce() throws Exception {
        register().andExpect(status().isOk()).andExpect(jsonPath("$.verificationEmailSent").value(true));

        assertThat(apiKeySeen).isEqualTo("test-key");
        assertThat(SENT).hasSize(1);
        JsonNode mail = json.readTree(SENT.get(0));
        assertThat(mail.at("/to/0/email").asText()).isEqualTo("newbie@example.com");
        assertThat(mail.at("/sender/email").asText()).isEqualTo("sender@example.com");
        String token = user().getEmailVerificationToken();
        assertThat(mail.get("htmlContent").asText())
                .contains("http://localhost:3000/verify-email?token=" + token)
                .contains("&lt;b&gt;New&lt;/b&gt;").doesNotContain("<b>New</b>");

        login().andExpect(status().isForbidden()).andExpect(jsonPath("$.unverifiedEmail").value("newbie@example.com"));
        verify(token).andExpect(status().isOk());
        login().andExpect(status().isOk());
        verify(token).andExpect(status().isBadRequest());
    }

    @Test
    void failedEmailIsReportedAndCanBeRetriedAtOnce() throws Exception {
        answer = 401;
        register().andExpect(status().isOk()).andExpect(jsonPath("$.verificationEmailSent").value(false));
        resend().andExpect(status().isServiceUnavailable());

        answer = 201;
        resend().andExpect(status().isOk());
        assertThat(SENT).hasSize(1);
        verify(user().getEmailVerificationToken()).andExpect(status().isOk());
    }

    @Test
    void wrongPasswordDoesNotRevealTheEmail() throws Exception {
        register();
        postJson("login", "{\"username\":\"newbie\",\"password\":\"nope\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.unverifiedEmail").doesNotExist());
    }

    @Test
    void resendWaitsAMinuteAndKeepsAWorkingLink() throws Exception {
        register();
        String token = user().getEmailVerificationToken();
        resend().andExpect(status().isTooManyRequests());

        lastSent(LocalDateTime.now().minusMinutes(2));
        resend().andExpect(status().isOk());
        assertThat(user().getEmailVerificationToken()).isEqualTo(token);
        assertThat(SENT).hasSize(2);
    }

    @Test
    void linkExpiresAfterADayAndResendGivesANewOne() throws Exception {
        register();
        String old = user().getEmailVerificationToken();
        lastSent(LocalDateTime.now().minusHours(25));
        verify(old).andExpect(status().isBadRequest());
        assertThat(user().getIsEmailVerified()).isFalse();

        resend().andExpect(status().isOk());
        String fresh = user().getEmailVerificationToken();
        assertThat(fresh).isNotEqualTo(old);
        verify(old).andExpect(status().isBadRequest());
        verify(fresh).andExpect(status().isOk());
    }

    @Test
    void simultaneousResendsSendOneEmail() throws Exception {
        register();
        lastSent(null);
        SENT.clear();
        ExecutorService pool = Executors.newFixedThreadPool(8);
        try {
            List<Future<Integer>> results = new ArrayList<>();
            for (int i = 0; i < 8; i++) {
                results.add(pool.submit(() -> resend().andReturn().getResponse().getStatus()));
            }
            int ok = 0;
            for (Future<Integer> result : results) {
                if (result.get() == 200) ok++;
            }
            assertThat(ok).isEqualTo(1);
        } finally {
            pool.shutdown();
        }
        assertThat(SENT).hasSize(1);
    }

    @Test
    void resendSaysTheSameForUnknownAndVerifiedAddresses() throws Exception {
        String unknown = postJson("resend-verification", "{\"email\":\"nobody@example.com\"}")
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        register();
        verify(user().getEmailVerificationToken());
        SENT.clear();
        String verified = resend().andExpect(status().isOk()).andReturn().getResponse().getContentAsString();

        assertThat(verified).isEqualTo(unknown);
        assertThat(SENT).isEmpty();
        postJson("resend-verification", "{\"email\":\"not-an-email\"}").andExpect(status().isUnprocessableEntity());
    }

    // ---- 6-digit code ---------------------------------------------------

    private String lastCode() throws Exception {
        String html = json.readTree(SENT.get(SENT.size() - 1)).get("htmlContent").asText();
        var match = java.util.regex.Pattern.compile(">([0-9]{6})</p>").matcher(html);
        assertThat(match.find()).isTrue();
        return match.group(1);
    }

    private static String otherThan(String code) {
        return code.equals("111111") ? "222222" : "111111";
    }

    private ResultActions verifyCode(String code) throws Exception {
        return postJson("verify-code", "{\"email\":\"Newbie@example.com\",\"code\":\"" + code + "\"}");
    }

    @Test
    void codeFromTheEmailVerifiesOnceAndIsStoredHashed() throws Exception {
        register();
        String code = lastCode();
        assertThat(user().getVerificationCodeHash()).startsWith("$2").doesNotContain(code);
        String token = user().getEmailVerificationToken();

        verifyCode(otherThan(code)).andExpect(status().isBadRequest());
        verifyCode("12ab").andExpect(status().isUnprocessableEntity());
        verifyCode(code).andExpect(status().isOk());
        login().andExpect(status().isOk());
        verifyCode(code).andExpect(status().isBadRequest());
        verify(token).andExpect(status().isBadRequest());
    }

    @Test
    void codeExpiresAfter15MinutesButTheLinkStillWorks() throws Exception {
        register();
        lastSent(LocalDateTime.now().minusMinutes(16));
        verifyCode(lastCode()).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("This code has expired. Ask for a new one."));
        verify(user().getEmailVerificationToken()).andExpect(status().isOk());
    }

    @Test
    void fiveWrongTriesBlockTheCodeUntilANewOneIsSent() throws Exception {
        register();
        String first = lastCode();
        ExecutorService pool = Executors.newFixedThreadPool(8);
        try {
            List<Future<String>> results = new ArrayList<>();
            for (int i = 0; i < 12; i++) {
                results.add(pool.submit(() -> verifyCode(otherThan(first)).andReturn().getResponse().getContentAsString()));
            }
            int compared = 0;
            for (Future<String> result : results) {
                if (result.get().contains("isn't right")) compared++;
            }
            assertThat(compared).isEqualTo(5);
        } finally {
            pool.shutdown();
        }
        verifyCode(first).andExpect(status().isBadRequest());

        lastSent(LocalDateTime.now().minusMinutes(2));
        resend().andExpect(status().isOk());
        String second = lastCode();
        if (!second.equals(first)) verifyCode(first).andExpect(status().isBadRequest());
        verifyCode(second).andExpect(status().isOk());
    }

    @Test
    void failedResendKeepsTheEarlierCode() throws Exception {
        register();
        lastSent(LocalDateTime.now().minusMinutes(2));
        answer = 500;
        resend().andExpect(status().isServiceUnavailable());
        verifyCode(lastCode()).andExpect(status().isOk());
    }

    @Test
    void unknownEmailGetsTheSameAnswerAsAWrongCode() throws Exception {
        register();
        String wrong = json.readTree(verifyCode(otherThan(lastCode())).andReturn().getResponse().getContentAsString()).get("message").asText();
        postJson("verify-code", "{\"email\":\"nobody@example.com\",\"code\":\"123456\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value(wrong));
    }
}
