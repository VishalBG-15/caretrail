package com.caretrail.dto.response;

import java.math.BigDecimal;
import java.util.List;

public record AutoCheckResultDTO(
        Long caseId,
        String claimNumber,
        Integer copayPercentage,
        BigDecimal deductibleApplied,
        BigDecimal estimatedTotalApproved,
        BigDecimal estimatedPatientPayable,
        List<ItemDecisionSuggestionDTO> suggestions,
        List<String> notes
) {
}
