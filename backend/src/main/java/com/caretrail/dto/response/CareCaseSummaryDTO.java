package com.caretrail.dto.response;

import com.caretrail.entity.enums.CareMode;
import com.caretrail.entity.enums.CaseStatus;
import com.caretrail.entity.enums.Gender;
import com.caretrail.entity.enums.PaymentStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record CareCaseSummaryDTO(
        Long id,
        String caseCode,
        String hospitalName,
        String patientName,
        Integer patientAge,
        Gender patientGender,
        String patientCity,
        Long doctorId,
        String doctorName,
        String doctorSpecialty,
        LocalDateTime appointmentAt,
        boolean selfPay,
        String providerName,
        String policyPlanName,
        List<String> chiefComplaintTags,
        CareMode careMode,
        CaseStatus status,
        String diagnosisCode,
        String diagnosisTitle,
        String claimNumber,
        BigDecimal totalBilled,
        BigDecimal totalApproved,
        BigDecimal patientPayable,
        PaymentStatus paymentStatus,
        boolean awaitingMyAction,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
}
