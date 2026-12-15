package com.caretrail.dto.response;

import com.caretrail.entity.enums.Role;

public record UserSummaryDTO(
        Long id,
        String fullName,
        String email,
        Role role,
        String departmentOrOrg,
        String phone,
        String specialty,
        boolean mustChangePassword
) {
}
