package com.caretrail.dto.response;

import com.caretrail.entity.enums.CareMode;

import java.time.LocalDateTime;
import java.util.List;

public record ClinicalRecordDTO(
        Long id,
        String diagnosisCode,
        String diagnosisTitle,
        List<String> prescribedProcedures,
        CareMode careMode,
        String medications,
        String doctorNotes,
        boolean medicallyNecessary,
        LocalDateTime completedAt
) {
}
