package com.example.ExpensiveTracker.service;

import com.example.ExpensiveTracker.model.User;
import com.example.ExpensiveTracker.repository.UserRepository;
import com.example.ExpensiveTracker.dto.RegistrationRequest;
import com.example.ExpensiveTracker.dto.RegistrationResponse;
import com.example.ExpensiveTracker.exception.RegistrationException;
import com.example.ExpensiveTracker.exception.ResourceNotFoundException;
import com.example.ExpensiveTracker.exception.BadRequestException;
import com.example.ExpensiveTracker.exception.EmailDeliveryException;
import com.example.ExpensiveTracker.exception.EmailNotVerifiedException;
import com.example.ExpensiveTracker.exception.TooManyRequestsException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Locale;
import java.util.UUID;
import java.math.BigDecimal;
import java.util.regex.Pattern;

@Service
@Slf4j
public class UserService {

    /** The verification email promises this. */
    private static final Duration LINK_LIFETIME = Duration.ofHours(24);
    private static final Duration CODE_LIFETIME = Duration.ofMinutes(15);
    private static final int CODE_TRIES = 5;
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Duration RESEND_WAIT = Duration.ofMinutes(1);

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private EmailService emailService;

    private BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    public User getUserById(Long userId) {
        return userRepository.findById(userId)
            .orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }

    public User updateWeeklyBudget(Long userId, BigDecimal weeklyBudget) {
        if (weeklyBudget == null || weeklyBudget.compareTo(BigDecimal.ZERO) < 0) {
            throw new RegistrationException("Weekly budget must be zero or greater");
        }

        User user = getUserById(userId);
        user.setWeeklyBudget(weeklyBudget);
        return userRepository.save(user);
    }

    // Email validation pattern
    private static final String EMAIL_PATTERN = 
        "^[A-Za-z0-9+_.-]+@(.+)$";
    private static final Pattern emailPattern = Pattern.compile(EMAIL_PATTERN);

    /**
     * Register a new user with comprehensive validation
     */
    public RegistrationResponse registerUser(RegistrationRequest request) {
        // Validate passwords match
        if (!request.getPassword().equals(request.getConfirmPassword())) {
            throw new RegistrationException("Passwords do not match");
        }

        // Check if username already exists
        if (userRepository.findByUsername(request.getUsername()) != null) {
            throw new RegistrationException("Username already exists. Please choose a different username.");
        }

        // Check if email already exists
        if (userRepository.findByEmail(request.getEmail()).isPresent()) {
            throw new RegistrationException("Email already registered. Please use a different email or login.");
        }

        // Validate email format
        if (!isValidEmail(request.getEmail())) {
            throw new RegistrationException("Invalid email format");
        }

        // Validate password strength
        validatePasswordStrength(request.getPassword());

        // Create new user
        User user = new User();
        user.setUsername(request.getUsername());
        user.setEmail(request.getEmail().toLowerCase());
        user.setFirstName(request.getFirstName().trim());
        user.setLastName(request.getLastName().trim());
        user.setPassword(passwordEncoder.encode(request.getPassword()));
        user.setEmailVerificationToken(generateVerificationToken());
        user.setIsEmailVerified(false); // Will be set to true after email verification

        user.setVerificationSentAt(LocalDateTime.now());
        String code = generateCode();
        user.setVerificationCodeHash(passwordEncoder.encode(code));
        user.setVerificationCodeAttempts(0);

        User savedUser = userRepository.save(user);

        // The account stays even if the email fails: the user can ask for another one.
        boolean sent = true;
        try {
            emailService.sendVerificationEmail(savedUser.getEmail(), savedUser.getFirstName(), savedUser.getEmailVerificationToken(), code);
        } catch (EmailDeliveryException e) {
            sent = false;
            userRepository.setVerificationSentAt(savedUser.getId(), null); // allow a retry at once
        }

        return buildRegistrationResponse(savedUser, sent, sent
            ? "Registration successful! Please check your email to verify your account."
            : "Your account is created, but we couldn't send the verification email. Please try sending it again.");
    }

    /**
     * Send the verification email again. Says nothing when no account is waiting for one,
     * so it can't be used to look up who has an account.
     */
    public void resendVerificationEmail(String email) {
        User user = userRepository.findByEmail(email.trim().toLowerCase(Locale.ROOT)).orElse(null);
        if (user == null || user.getIsEmailVerified()) {
            return;
        }

        // Keep a link that still works, so an earlier email that arrives late is good too.
        String token = user.getEmailVerificationToken() == null || isLinkExpired(user)
            ? generateVerificationToken() : user.getEmailVerificationToken();
        String code = generateCode();
        LocalDateTime now = LocalDateTime.now();

        if (userRepository.claimVerificationEmail(user.getId(), token, passwordEncoder.encode(code),
                now, now.minus(RESEND_WAIT)) == 0) {
            throw new TooManyRequestsException("We just sent you an email. Please wait a minute before asking for another.");
        }
        try {
            emailService.sendVerificationEmail(user.getEmail(), user.getFirstName(), token, code);
        } catch (EmailDeliveryException e) {
            userRepository.restoreVerificationCode(user.getId(), user.getVerificationSentAt(),
                user.getVerificationCodeHash(), user.getVerificationCodeAttempts());
            throw e;
        }
    }

    private boolean isLinkExpired(User user) {
        LocalDateTime sentAt = user.getVerificationSentAt() != null ? user.getVerificationSentAt() : user.getCreatedAt();
        return sentAt.plus(LINK_LIFETIME).isBefore(LocalDateTime.now());
    }

    /**
     * Authenticate user during login
     */
    public User authenticateUser(String username, String password) {
        User user = userRepository.findByUsername(username);
        
        if (user != null && passwordEncoder.matches(password, user.getPassword())) {
            if (!user.getIsEmailVerified()) {
                throw new EmailNotVerifiedException(user.getEmail());
            }
            return user;
        }
        
        throw new RegistrationException("Invalid username or password");
    }

    /**
     * Verify user email with token
     */
    public void verifyEmail(String token) {
        if (token == null || token.isBlank()) {
            throw new RegistrationException("Invalid verification token");
        }
        User user = userRepository.findByEmailVerificationToken(token)
            .orElseThrow(() -> new BadRequestException(
                "This link isn't valid. It may have been used already, so try signing in."));

        if (isLinkExpired(user)) {
            throw new BadRequestException("This link has expired. Ask for a new one below.");
        }
        markVerified(user);
    }

    /**
     * Verify user email with the 6-digit code from the email
     */
    public void verifyCode(String email, String code) {
        User user = userRepository.findByEmail(email.trim().toLowerCase(Locale.ROOT)).orElse(null);
        // Same answer as a wrong code, so this doesn't tell who has an account.
        if (user == null || user.getIsEmailVerified() || user.getVerificationCodeHash() == null) {
            throw wrongCode();
        }
        if (user.getVerificationSentAt() == null
                || user.getVerificationSentAt().plus(CODE_LIFETIME).isBefore(LocalDateTime.now())) {
            throw new BadRequestException("This code has expired. Ask for a new one.");
        }
        if (userRepository.useCodeAttempt(user.getId(), CODE_TRIES) == 0) {
            throw new BadRequestException("Too many wrong tries. Ask for a new code.");
        }
        if (!passwordEncoder.matches(code, user.getVerificationCodeHash())) {
            throw wrongCode();
        }
        markVerified(user);
    }

    private static BadRequestException wrongCode() {
        return new BadRequestException("That code isn't right. Check the latest email and try again.");
    }

    private void markVerified(User user) {
        user.setIsEmailVerified(true);
        user.setEmailVerificationToken(null);
        user.setVerificationCodeHash(null);
        user.setVerificationCodeAttempts(null);
        User updatedUser = userRepository.save(user);

        // Send welcome email
        try {
            emailService.sendWelcomeEmail(updatedUser.getEmail(), updatedUser.getFirstName(), updatedUser.getLastName());
        } catch (Exception e) {
            // Log error but don't fail verification
            log.warn("Email verified, but the welcome email was not sent");
        }
    }

    /**
     * Validate password strength
     * Requirements: minimum 8 characters, uppercase, lowercase, number, special character
     */
    private void validatePasswordStrength(String password) {
        if (password.length() < 8) {
            throw new RegistrationException("Password must be at least 8 characters long");
        }

        if (!password.matches(".*[A-Z].*")) {
            throw new RegistrationException("Password must contain at least one uppercase letter");
        }

        if (!password.matches(".*[a-z].*")) {
            throw new RegistrationException("Password must contain at least one lowercase letter");
        }

        if (!password.matches(".*\\d.*")) {
            throw new RegistrationException("Password must contain at least one number");
        }

        if (!password.matches(".*[@$!%*?&].*")) {
            throw new RegistrationException("Password must contain at least one special character (@$!%*?&)");
        }
    }

    /**
     * Validate email format
     */
    private boolean isValidEmail(String email) {
        return emailPattern.matcher(email).matches();
    }

    private static String generateCode() {
        return String.format(Locale.ROOT, "%06d", RANDOM.nextInt(1_000_000));
    }

    /**
     * Generate email verification token
     */
    private String generateVerificationToken() {
        return UUID.randomUUID().toString();
    }

    /**
     * Build registration response DTO
     */
    private RegistrationResponse buildRegistrationResponse(User user, boolean emailSent, String message) {
        return RegistrationResponse.builder()
            .id(user.getId())
            .username(user.getUsername())
            .email(user.getEmail())
            .firstName(user.getFirstName())
            .lastName(user.getLastName())
            .createdAt(user.getCreatedAt())
            .isEmailVerified(user.getIsEmailVerified())
            .verificationEmailSent(emailSent)
            .message(message)
            .build();
    }

}
