package com.caretrail.config;

import com.caretrail.entity.User;
import com.caretrail.entity.enums.Role;

/**
 * Lightweight authenticated principal placed in the SecurityContext by {@link JwtAuthFilter}.
 */
public record AuthUser(Long id, String email, String fullName, Role role) {

    public static AuthUser from(User user) {
        return new AuthUser(user.getId(), user.getEmail(), user.getFullName(), user.getRole());
    }
}
