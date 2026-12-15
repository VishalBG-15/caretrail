package com.caretrail.dto.response;

import com.caretrail.entity.enums.BillCategory;
import com.caretrail.entity.enums.BillItemStatus;

import java.math.BigDecimal;

public record ItemDecisionSuggestionDTO(
        Long billItemId,
        String description,
        BillCategory category,
        BigDecimal billedAmount,
        BillItemStatus itemStatus,
        BigDecimal approvedAmount,
        String decisionReason,
        String explanation
) {
}
