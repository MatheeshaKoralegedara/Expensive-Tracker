package com.example.ExpensiveTracker.service;

import com.example.ExpensiveTracker.exception.EmailDeliveryException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.HtmlUtils;
import jakarta.mail.internet.MimeMessage;
import lombok.extern.slf4j.Slf4j;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.List;
import java.util.Map;

/**
 * Sends the app's emails. With BREVO_API_KEY set they go through Brevo's HTTPS API, because
 * Render's free plan blocks the SMTP ports. Without it (local development) they go through SMTP.
 * Every failure is reported as an {@link EmailDeliveryException}.
 */
@Service
@Slf4j
public class EmailService {

    private static final String SENDER_NAME = "SpendWise";

    private final JavaMailSender mailSender;
    private final String fromEmail;
    private final String frontendUrl;
    private final String brevoApiKey;
    private final RestClient brevo;

    public EmailService(JavaMailSender mailSender,
                        @Value("${spring.mail.from:noreply@spendwise.com}") String fromEmail,
                        @Value("${app.frontend.url:http://localhost:3000}") String frontendUrl,
                        @Value("${app.brevo.api-key:}") String brevoApiKey,
                        @Value("${app.brevo.url:https://api.brevo.com/v3}") String brevoUrl) {
        this.mailSender = mailSender;
        this.fromEmail = fromEmail.trim();
        this.frontendUrl = frontendUrl.trim().replaceAll("/+$", "");
        this.brevoApiKey = brevoApiKey.trim();

        JdkClientHttpRequestFactory requests = new JdkClientHttpRequestFactory(
            HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
        requests.setReadTimeout(Duration.ofSeconds(10));
        this.brevo = RestClient.builder().baseUrl(brevoUrl).requestFactory(requests).build();
    }

    /**
     * Send email verification email
     */
    public void sendVerificationEmail(String toEmail, String firstName, String verificationToken, String code) {
        String link = frontendUrl + "/verify-email?token=" + verificationToken;
        send(toEmail, "Your SpendWise verification code",
            buildVerificationEmailHtml(HtmlUtils.htmlEscape(firstName), link, code));
    }

    /**
     * Send welcome email after email verification
     */
    public void sendWelcomeEmail(String toEmail, String firstName, String lastName) {
        send(toEmail, "Welcome to SpendWise!",
            buildWelcomeEmailHtml(HtmlUtils.htmlEscape(firstName), HtmlUtils.htmlEscape(lastName)));
    }

    /**
     * Send password reset email
     */
    public void sendPasswordResetEmail(String toEmail, String firstName, String resetToken) {
        String link = frontendUrl + "/reset-password?token=" + resetToken;
        send(toEmail, "Reset Your SpendWise Password",
            buildPasswordResetEmailHtml(HtmlUtils.htmlEscape(firstName), link));
    }

    private void send(String toEmail, String subject, String html) {
        boolean useBrevo = !brevoApiKey.isEmpty();
        try {
            if (useBrevo) {
                sendWithBrevo(toEmail, subject, html);
            } else {
                sendWithSmtp(toEmail, subject, html);
            }
            log.info("Email \"{}\" sent through {}", subject, useBrevo ? "Brevo" : "SMTP");
        } catch (Exception e) {
            log.error("Failed to send email \"{}\" through {}: {}", subject, useBrevo ? "Brevo" : "SMTP", e.getMessage());
            throw new EmailDeliveryException("We couldn't send the email right now. Please try again in a few minutes.", e);
        }
    }

    private void sendWithBrevo(String toEmail, String subject, String html) {
        brevo.post()
            .uri("/smtp/email")
            .header("api-key", brevoApiKey)
            .contentType(MediaType.APPLICATION_JSON)
            .accept(MediaType.APPLICATION_JSON)
            .body(Map.of(
                "sender", Map.of("name", SENDER_NAME, "email", fromEmail),
                "to", List.of(Map.of("email", toEmail)),
                "subject", subject,
                "htmlContent", html))
            .retrieve()
            .toBodilessEntity();
    }

    private void sendWithSmtp(String toEmail, String subject, String html) throws Exception {
        MimeMessage message = mailSender.createMimeMessage();
        MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
        helper.setTo(toEmail);
        helper.setFrom(fromEmail, SENDER_NAME);
        helper.setSubject(subject);
        helper.setText(html, true);
        mailSender.send(message);
    }

    /**
     * Build HTML content for verification email
     */
    private String buildVerificationEmailHtml(String firstName, String verificationLink, String code) {
        return "<!DOCTYPE html>" +
            "<html>" +
            "<head>" +
            "    <style>" +
            "        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; }" +
            "        .container { max-width: 600px; margin: 0 auto; padding: 20px; }" +
            "        .header { background: linear-gradient(135deg, #6c63ff, #38ef7d); color: white; padding: 30px; border-radius: 8px 8px 0 0; text-align: center; }" +
            "        .header h1 { margin: 0; font-size: 28px; }" +
            "        .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 8px 8px; }" +
            "        .button { display: inline-block; padding: 12px 30px; background: linear-gradient(135deg, #6c63ff, #38ef7d); color: white; text-decoration: none; border-radius: 5px; margin: 20px 0; font-weight: bold; }" +
            "        .footer { margin-top: 30px; padding-top: 20px; border-top: 1px solid #ddd; font-size: 12px; color: #666; text-align: center; }" +
            "        .warning { background: #fff3cd; padding: 10px; border-radius: 5px; margin: 15px 0; font-size: 12px; color: #856404; }" +
            "    </style>" +
            "</head>" +
            "<body>" +
            "    <div class='container'>" +
            "        <div class='header'>" +
            "            <h1>✨ SpendWise</h1>" +
            "        </div>" +
            "        <div class='content'>" +
            "            <p>Hi <strong>" + firstName + "</strong>,</p>" +
            "            <p>Welcome to SpendWise! We're excited to have you on board.</p>" +
            "            <p>Enter this code in SpendWise to verify your email address:</p>" +
            "            <p style='text-align: center; margin: 20px 0; padding: 16px; background: #fff; border: 1px solid #ddd; border-radius: 8px; font-size: 32px; font-weight: bold; letter-spacing: 8px; font-family: Consolas, monospace;'>" + code + "</p>" +
            "            <p>Or verify with one click:</p>" +
            "            <div style='text-align: center;'>" +
            "                <a href='" + verificationLink + "' class='button'>Verify Email Address</a>" +
            "            </div>" +
            "            <p>Or copy and paste this link in your browser:</p>" +
            "            <p style='word-break: break-all; background: #fff; padding: 10px; border: 1px solid #ddd; border-radius: 5px; font-size: 12px;'>" + verificationLink + "</p>" +
            "            <div class='warning'>" +
            "                <strong>Important:</strong> The code works for 15 minutes and the link for 24 hours. Never share them with anyone. If you didn't create this account, please ignore this email." +
            "            </div>" +
            "            <p>If you have any questions, feel free to reach out to our support team.</p>" +
            "            <p>Best regards,<br>The SpendWise Team</p>" +
            "        </div>" +
            "        <div class='footer'>" +
            "            <p>&copy; 2026 SpendWise. All rights reserved.</p>" +
            "            <p>This is an automated message, please do not reply to this email.</p>" +
            "        </div>" +
            "    </div>" +
            "</body>" +
            "</html>";
    }

    /**
     * Build HTML content for welcome email
     */
    private String buildWelcomeEmailHtml(String firstName, String lastName) {
        return "<!DOCTYPE html>" +
            "<html>" +
            "<head>" +
            "    <style>" +
            "        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; }" +
            "        .container { max-width: 600px; margin: 0 auto; padding: 20px; }" +
            "        .header { background: linear-gradient(135deg, #6c63ff, #38ef7d); color: white; padding: 30px; border-radius: 8px 8px 0 0; text-align: center; }" +
            "        .header h1 { margin: 0; font-size: 28px; }" +
            "        .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 8px 8px; }" +
            "        .feature { background: white; padding: 15px; margin: 15px 0; border-left: 4px solid #38ef7d; border-radius: 5px; }" +
            "        .feature h3 { margin-top: 0; color: #6c63ff; }" +
            "        .footer { margin-top: 30px; padding-top: 20px; border-top: 1px solid #ddd; font-size: 12px; color: #666; text-align: center; }" +
            "    </style>" +
            "</head>" +
            "<body>" +
            "    <div class='container'>" +
            "        <div class='header'>" +
            "            <h1>✨ Welcome to SpendWise!</h1>" +
            "        </div>" +
            "        <div class='content'>" +
            "            <p>Hi <strong>" + firstName + " " + lastName + "</strong>,</p>" +
            "            <p>Your email has been verified successfully! Your SpendWise account is now fully activated.</p>" +
            "            <p>Here's what you can do with SpendWise:</p>" +
            "            <div class='feature'>" +
            "                <h3>💰 Track Expenses</h3>" +
            "                <p>Record and categorize all your expenses with ease.</p>" +
            "            </div>" +
            "            <div class='feature'>" +
            "                <h3>📊 View Insights</h3>" +
            "                <p>Get detailed reports and analytics of your spending patterns.</p>" +
            "            </div>" +
            "            <div class='feature'>" +
            "                <h3>🎯 Set Budgets</h3>" +
            "                <p>Create budgets and stay in control of your finances.</p>" +
            "            </div>" +
            "            <p style='margin-top: 25px;'>You can now log in and start managing your finances. Happy tracking!</p>" +
            "            <p>Best regards,<br>The SpendWise Team</p>" +
            "        </div>" +
            "        <div class='footer'>" +
            "            <p>&copy; 2026 SpendWise. All rights reserved.</p>" +
            "            <p>This is an automated message, please do not reply to this email.</p>" +
            "        </div>" +
            "    </div>" +
            "</body>" +
            "</html>";
    }

    /**
     * Build HTML content for password reset email
     */
    private String buildPasswordResetEmailHtml(String firstName, String resetLink) {
        return "<!DOCTYPE html>" +
            "<html>" +
            "<head>" +
            "    <style>" +
            "        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; }" +
            "        .container { max-width: 600px; margin: 0 auto; padding: 20px; }" +
            "        .header { background: linear-gradient(135deg, #6c63ff, #38ef7d); color: white; padding: 30px; border-radius: 8px 8px 0 0; text-align: center; }" +
            "        .header h1 { margin: 0; font-size: 28px; }" +
            "        .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 8px 8px; }" +
            "        .button { display: inline-block; padding: 12px 30px; background: linear-gradient(135deg, #6c63ff, #38ef7d); color: white; text-decoration: none; border-radius: 5px; margin: 20px 0; font-weight: bold; }" +
            "        .footer { margin-top: 30px; padding-top: 20px; border-top: 1px solid #ddd; font-size: 12px; color: #666; text-align: center; }" +
            "        .warning { background: #fff3cd; padding: 10px; border-radius: 5px; margin: 15px 0; font-size: 12px; color: #856404; }" +
            "    </style>" +
            "</head>" +
            "<body>" +
            "    <div class='container'>" +
            "        <div class='header'>" +
            "            <h1>🔐 Reset Password</h1>" +
            "        </div>" +
            "        <div class='content'>" +
            "            <p>Hi <strong>" + firstName + "</strong>,</p>" +
            "            <p>We received a request to reset your SpendWise password. Click the button below to create a new password:</p>" +
            "            <div style='text-align: center;'>" +
            "                <a href='" + resetLink + "' class='button'>Reset Password</a>" +
            "            </div>" +
            "            <p>Or copy and paste this link in your browser:</p>" +
            "            <p style='word-break: break-all; background: #fff; padding: 10px; border: 1px solid #ddd; border-radius: 5px; font-size: 12px;'>" + resetLink + "</p>" +
            "            <div class='warning'>" +
            "                <strong>Security Note:</strong> This link will expire in 1 hour. If you didn't request this, your account may be compromised. Please change your password immediately or contact support." +
            "            </div>" +
            "            <p>Best regards,<br>The SpendWise Team</p>" +
            "        </div>" +
            "        <div class='footer'>" +
            "            <p>&copy; 2026 SpendWise. All rights reserved.</p>" +
            "            <p>This is an automated message, please do not reply to this email.</p>" +
            "        </div>" +
            "    </div>" +
            "</body>" +
            "</html>";
    }

}
