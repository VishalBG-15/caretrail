package com.caretrail.service;

import com.caretrail.config.AuthUser;
import com.caretrail.dto.response.AdminUserDTO;
import com.caretrail.dto.response.TemporaryPasswordDTO;
import com.caretrail.entity.User;
import com.caretrail.entity.enums.Role;
import com.caretrail.exception.BusinessValidationException;
import com.caretrail.exception.InvalidCaseStateException;
import com.caretrail.exception.ResourceNotFoundException;
import com.caretrail.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.util.List;

/** User management for the hospital admin: approve staff, activate / deactivate accounts, reset passwords. */
@Slf4j
@Service
@RequiredArgsConstructor
public class AdminService {

    // No look-alike characters (0/O, 1/l/I) so a temporary password is easy to read out.
    private static final String TEMP_PASSWORD_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
    private static final int TEMP_PASSWORD_LENGTH = 10;

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final CaseMapper mapper;
    private final SecureRandom random = new SecureRandom();

    @Transactional(readOnly = true)
    public List<AdminUserDTO> listUsers() {
        return userRepository.findAllByOrderByRoleAscFullNameAsc().stream().map(mapper::toAdminUser).toList();
    }

    /** Lets a newly signed-up staff member log in. */
    @Transactional
    public AdminUserDTO approve(Long userId, AuthUser admin) {
        User user = load(userId);
        if (!user.isPendingApproval()) {
            throw new InvalidCaseStateException(user.getFullName() + " is not waiting for approval.");
        }
        user.setPendingApproval(false);
        user.setActive(true);
        log.info("Admin {} approved {} ({})", admin.email(), user.getEmail(), user.getRole());
        return mapper.toAdminUser(userRepository.save(user));
    }

    /** Blocks an account: the user is logged out at their next request and cannot log in again. */
    @Transactional
    public AdminUserDTO deactivate(Long userId, AuthUser admin) {
        User user = load(userId);
        if (user.getId().equals(admin.id())) {
            throw new BusinessValidationException("You cannot deactivate your own account.");
        }
        if (user.getRole() == Role.ADMIN && user.isActive() && userRepository.countByRoleAndActiveTrue(Role.ADMIN) <= 1) {
            throw new BusinessValidationException("At least one active admin is required.");
        }
        user.setActive(false);
        user.setPendingApproval(false);
        log.info("Admin {} deactivated {}", admin.email(), user.getEmail());
        return mapper.toAdminUser(userRepository.save(user));
    }

    @Transactional
    public AdminUserDTO activate(Long userId, AuthUser admin) {
        User user = load(userId);
        user.setActive(true);
        user.setPendingApproval(false);
        log.info("Admin {} activated {}", admin.email(), user.getEmail());
        return mapper.toAdminUser(userRepository.save(user));
    }

    /**
     * Sets a random temporary password and returns it once, for the admin to pass on. Only its hash is stored, and
     * the user has to choose a new password after logging in with it.
     */
    @Transactional
    public TemporaryPasswordDTO resetPassword(Long userId, AuthUser admin) {
        User user = load(userId);
        if (user.getId().equals(admin.id())) {
            throw new BusinessValidationException("Use Change Password to change your own password.");
        }
        String temporary = randomPassword();
        user.setPasswordHash(passwordEncoder.encode(temporary));
        user.setMustChangePassword(true);
        user.setPasswordResetRequested(false);
        userRepository.save(user);
        log.info("Admin {} reset the password of {}", admin.email(), user.getEmail());
        return new TemporaryPasswordDTO(user.getId(), user.getEmail(), user.getFullName(), temporary);
    }

    private User load(Long userId) {
        return userRepository.findById(userId).orElseThrow(() -> ResourceNotFoundException.of("User", userId));
    }

    private String randomPassword() {
        StringBuilder sb = new StringBuilder(TEMP_PASSWORD_LENGTH);
        for (int i = 0; i < TEMP_PASSWORD_LENGTH; i++) {
            sb.append(TEMP_PASSWORD_CHARS.charAt(random.nextInt(TEMP_PASSWORD_CHARS.length())));
        }
        return sb.toString();
    }
}
