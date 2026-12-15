package com.caretrail.entity;

import com.caretrail.entity.enums.Role;
import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "users")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 120)
    private String fullName;

    @Column(nullable = false, unique = true, length = 160)
    private String email;

    @Column(nullable = false)
    private String passwordHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Role role;

    @Column(length = 20)
    private String phone;

    @Column(length = 120)
    private String departmentOrOrg;

    /** Doctors only: their medical specialty (one of the catalog specialties). */
    @Column(length = 80)
    private String specialty;

    /** Only active users can log in. Staff start inactive until an admin approves them. */
    @Builder.Default
    @Column(nullable = false)
    private boolean active = true;

    // The three flags below are nullable so that Hibernate can add the columns to an existing database;
    // null means "false". Always read them through the is...() helpers.

    /** A staff sign-up that an admin has not reviewed yet. */
    private Boolean pendingApproval;

    /** The user logged in with a temporary password and must choose a new one. */
    private Boolean mustChangePassword;

    /** The user clicked "Forgot password" and is waiting for the admin to issue a temporary password. */
    private Boolean passwordResetRequested;

    public boolean isPendingApproval() {
        return Boolean.TRUE.equals(pendingApproval);
    }

    public boolean isMustChangePassword() {
        return Boolean.TRUE.equals(mustChangePassword);
    }

    public boolean isPasswordResetRequested() {
        return Boolean.TRUE.equals(passwordResetRequested);
    }

    /** PENDING_APPROVAL, ACTIVE or DISABLED, derived from the flags above. */
    public String getAccountStatus() {
        if (active) {
            return "ACTIVE";
        }
        return isPendingApproval() ? "PENDING_APPROVAL" : "DISABLED";
    }
}
