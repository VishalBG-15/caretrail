package com.caretrail.dto.request;

import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.LocalDate;

public record PolicyRequest(
        @NotBlank @Size(max = 120) String providerName,
        @NotBlank @Size(max = 60) String policyNumber,
        @NotBlank @Size(max = 120) String planName,
        @NotNull @DecimalMin(value = "1000.00", message = "must be at least 1000") @Digits(integer = 12, fraction = 2) BigDecimal coverageLimit,
        @NotNull @Min(0) @Max(100) Integer copayPercentage,
        @DecimalMin("0.00") @Digits(integer = 12, fraction = 2) BigDecimal deductibleRemaining,
        @NotNull @FutureOrPresent LocalDate validUntil
) {
}
