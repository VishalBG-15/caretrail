package com.caretrail.dto.request;

import com.caretrail.entity.enums.BillItemStatus;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record ItemDecisionRequest(
        @NotNull Long billItemId,
        @NotNull BillItemStatus itemStatus,
        @DecimalMin("0.00") @Digits(integer = 12, fraction = 2) BigDecimal approvedAmount,
        @Size(max = 200) String decisionReason
) {
}
