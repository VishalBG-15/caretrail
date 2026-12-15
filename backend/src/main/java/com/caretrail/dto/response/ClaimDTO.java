package com.caretrail.dto.response;

import com.caretrail.entity.enums.PaymentStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record ClaimDTO(
        Long id,
        String claimNumber,
        String insurerOfficerName,
        BigDecimal totalBilled,
        BigDecimal totalApproved,
        BigDecimal patientPayable,
        PaymentStatus paymentStatus,
        String insurerRemarks,
        LocalDateTime submittedAt,
        LocalDateTime settledAt,
        LocalDateTime patientPaidAt
) {
}
