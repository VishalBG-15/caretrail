package com.caretrail.dto.response;

public record AuthResponse(String token, UserSummaryDTO user) {
}
