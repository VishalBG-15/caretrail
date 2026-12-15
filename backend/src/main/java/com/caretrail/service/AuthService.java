package com.caretrail.service;

import com.caretrail.config.JwtUtil;
import com.caretrail.dto.request.ChangePasswordRequest;
import com.caretrail.dto.request.ForgotPasswordRequest;
import com.caretrail.dto.request.LoginRequest;
import com.caretrail.dto.request.RegisterRequest;
import com.caretrail.dto.response.AuthResponse;
import com.caretrail.dto.response.MessageDTO;
import com.caretrail.dto.response.UserSummaryDTO;
import com.caretrail.entity.User;
import com.caretrail.entity.enums.Role;
import com.caretrail.exception.AccountNotActiveException;
import com.caretrail.exception.BusinessValidationException;
import com.caretrail.exception.ResourceNotFoundException;
import com.caretrail.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthService {

    public static final String DEFAULT_INSURER_ORG = "ABC Health Insurance";

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtil jwtUtil;
    private final PolicyService policyService;
    private final PatientProfileService profileService;
    private final CatalogService catalogService;
    private final CaseMapper mapper;

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest request) {
        // Check the password first, so the account's state is only revealed to someone who knows the password.
        User user = userRepository.findByEmailIgnoreCase(request.email().trim())
                .filter(u -> passwordEncoder.matches(request.password(), u.getPasswordHash()))
                .orElseThrow(() -> new BadCredentialsException("Invalid email or password."));
        if (!user.isActive()) {
            throw new AccountNotActiveException(user.isPendingApproval()
                    ? "Your account is waiting for approval by the hospital admin."
                    : "Your account has been deactivated. Please contact the hospital admin.");
        }
        log.info("User {} ({}) logged in", user.getEmail(), user.getRole());
        return new AuthResponse(jwtUtil.generateToken(user), mapper.toUser(user));
    }

    /**
     * Registers a patient (who can log in at once) or a staff member. Staff accounts are created inactive and
     * cannot log in until an admin approves them, so the response carries no token for them.
     */
    @Transactional
    public AuthResponse register(RegisterRequest request) {
        Role role = request.role() == null ? Role.PATIENT : request.role();
        if (role == Role.ADMIN) {
            throw new BusinessValidationException("Admin accounts cannot be created by sign-up.");
        }
        String email = request.email().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new BusinessValidationException("An account with this email already exists.");
        }
        String specialty = null;
        if (role == Role.DOCTOR) {
            specialty = request.specialty() == null ? "" : request.specialty().trim();
            if (!catalogService.isSpecialty(specialty)) {
                throw new BusinessValidationException("Choose the doctor's specialty from the list.");
            }
        }
        boolean isPatient = role == Role.PATIENT;

        User user = userRepository.save(User.builder()
                .fullName(request.fullName().trim())
                .email(email)
                .passwordHash(passwordEncoder.encode(request.password()))
                .role(role)
                .phone(request.phone())
                .departmentOrOrg(organisationFor(role, request.departmentOrOrg()))
                .specialty(specialty)
                .active(isPatient)
                .pendingApproval(!isPatient)
                .build());

        if (isPatient) {
            if (request.profile() != null) {
                profileService.saveFor(user, request.profile());
            }
            if (request.initialPolicy() != null) {
                policyService.createPolicyFor(user, request.initialPolicy());
            }
        }
        log.info("Registered new {} {}{}", role, email, isPatient ? "" : " (waiting for admin approval)");
        return new AuthResponse(isPatient ? jwtUtil.generateToken(user) : null, mapper.toUser(user));
    }

    @Transactional(readOnly = true)
    public UserSummaryDTO me(Long userId) {
        return userRepository.findById(userId).map(mapper::toUser)
                .orElseThrow(() -> ResourceNotFoundException.of("User", userId));
    }

    @Transactional
    public MessageDTO changePassword(Long userId, ChangePasswordRequest request) {
        User user = userRepository.findById(userId).orElseThrow(() -> ResourceNotFoundException.of("User", userId));
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new BusinessValidationException("Your current password is not correct.");
        }
        if (passwordEncoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw new BusinessValidationException("The new password must be different from the current one.");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        user.setMustChangePassword(false);
        user.setPasswordResetRequested(false);
        userRepository.save(user);
        log.info("Password changed for {}", user.getEmail());
        return new MessageDTO("Your password has been changed.");
    }

    /**
     * Flags the account so the admin sees a reset request. The answer is the same whether or not the email
     * exists, so this cannot be used to find out who has an account.
     */
    @Transactional
    public MessageDTO forgotPassword(ForgotPasswordRequest request) {
        userRepository.findByEmailIgnoreCase(request.email().trim())
                .filter(User::isActive)
                .ifPresent(user -> {
                    user.setPasswordResetRequested(true);
                    userRepository.save(user);
                    log.info("Password reset requested for {}", user.getEmail());
                });
        return new MessageDTO("If that email has an account, the hospital admin has been asked to reset its password. "
                + "The admin will give you a temporary password.");
    }

    /** Every active doctor, billing staff member, insurance agent and admin. */
    @Transactional(readOnly = true)
    public List<UserSummaryDTO> listStaff() {
        return userRepository.findByRoleNotAndActiveTrueOrderByRoleAscFullNameAsc(Role.PATIENT).stream()
                .map(mapper::toUser)
                .toList();
    }

    private String organisationFor(Role role, String requested) {
        return switch (role) {
            case DOCTOR, BILLING, ADMIN -> CatalogService.HOSPITAL_NAME;
            case INSURER -> requested == null || requested.isBlank() ? DEFAULT_INSURER_ORG : requested.trim();
            case PATIENT -> null;
        };
    }
}
