package com.caretrail.dto.response;

/** Returned once to the admin, who passes the temporary password on to the user. It is never stored in plain text. */
public record TemporaryPasswordDTO(Long userId, String email, String fullName, String temporaryPassword) {
}
