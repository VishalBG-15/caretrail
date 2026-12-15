package com.caretrail.dto.request;

import com.caretrail.entity.enums.CareMode;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

public record ConsultationRequest(
        @NotBlank String diagnosisCode,
        String diagnosisTitle,
        List<String> prescribedProcedures,
        @NotNull CareMode careMode,
        @Size(max = 2000) String medications,
        @NotBlank(message = "clinical notes are required") @Size(max = 4000) String doctorNotes,
        @NotNull Boolean medicallyNecessary
) {
}
