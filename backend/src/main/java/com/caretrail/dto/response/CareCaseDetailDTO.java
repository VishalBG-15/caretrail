package com.caretrail.dto.response;

import com.caretrail.entity.enums.CareMode;
import com.caretrail.entity.enums.CaseStatus;

import java.time.LocalDateTime;
import java.util.List;

public record CareCaseDetailDTO(
        Long id,
        String caseCode,
        String hospitalName,
        List<String> chiefComplaintTags,
        CareMode careMode,
        CaseStatus status,
        String verificationCategory,
        String actionRequiredNote,
        String verificationResponse,
        boolean awaitingMyAction,
        boolean selfPay,
        /** Booked slot with the doctor; null for a walk-in visit. */
        LocalDateTime appointmentAt,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        UserSummaryDTO patient,
        PatientProfileDTO patientProfile,
        UserSummaryDTO doctor,
        /* null when the visit is self-pay (no insurance) */
        PolicyDTO policy,
        ClinicalRecordDTO clinicalRecord,
        List<BillItemDTO> billItems,
        ClaimDTO claim,
        List<TimelineEventDTO> timelineEvents
) {
}
