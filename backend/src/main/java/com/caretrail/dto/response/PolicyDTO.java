package com.caretrail.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;

public record PolicyDTO(
        Long id,
        String providerName,
        String policyNumber,
        String planName,
        BigDecimal coverageLimit,
        BigDecimal utilizedAmount,
        BigDecimal remainingCoverage,
        Integer copayPercentage,
        BigDecimal deductibleRemaining,
        LocalDate validUntil,
        boolean active
) {
}
