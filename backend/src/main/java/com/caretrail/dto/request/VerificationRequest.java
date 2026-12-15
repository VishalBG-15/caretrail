package com.caretrail.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record VerificationRequest(
        @NotBlank String verificationCategory,
        @NotBlank @Size(max = 1000) String note
) {
}
