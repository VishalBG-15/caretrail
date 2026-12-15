package com.caretrail.dto.request;

import com.caretrail.entity.enums.Role;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Sign-up for PATIENT (default), DOCTOR, BILLING or INSURER. Patients can log in at once; staff accounts stay
 * inactive until an admin approves them. {@code specialty} is required for doctors, {@code departmentOrOrg} is the
 * insurance company for insurers, and {@code initialPolicy} / {@code profile} only apply to patients.
 */
public record RegisterRequest(
        @NotBlank @Size(max = 120) String fullName,
        @NotBlank @Email @Size(max = 160) String email,
        @NotBlank @Size(min = 8, max = 72) String password,
        @Pattern(regexp = "^[+0-9 ()-]{0,20}$", message = "must be a valid phone number") String phone,
        Role role,
        @Size(max = 120) String departmentOrOrg,
        @Size(max = 80) String specialty,
        @Valid PolicyRequest initialPolicy,
        @Valid PatientProfileRequest profile
) {
}
