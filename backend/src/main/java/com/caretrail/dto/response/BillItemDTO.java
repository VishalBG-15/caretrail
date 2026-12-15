package com.caretrail.dto.response;

import com.caretrail.entity.enums.BillCategory;
import com.caretrail.entity.enums.BillItemStatus;

import java.math.BigDecimal;

public record BillItemDTO(
        Long id,
        BillCategory category,
        String description,
        BigDecimal billedAmount,
        BigDecimal approvedAmount,
        BigDecimal patientShare,
        BillItemStatus itemStatus,
        String decisionReason
) {
}
