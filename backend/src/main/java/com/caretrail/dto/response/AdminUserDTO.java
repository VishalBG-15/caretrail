package com.caretrail.dto.response;

import com.caretrail.entity.enums.Role;

/** A user as the admin sees it. {@code status} is PENDING_APPROVAL, ACTIVE or DISABLED. */
public record AdminUserDTO(
        Long id,
        String fullName,
        String email,
        Role role,
        String departmentOrOrg,
        String phone,
        String specialty,
        String status,
        boolean passwordResetRequested
) {
}
