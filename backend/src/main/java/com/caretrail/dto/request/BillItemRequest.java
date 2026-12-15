package com.caretrail.dto.request;

import com.caretrail.entity.enums.BillCategory;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;

public record BillItemRequest(
        @NotNull BillCategory category,
        @NotBlank @Size(max = 200) String description,
        @NotNull @DecimalMin(value = "0.01", message = "must be greater than 0") @Digits(integer = 12, fraction = 2) BigDecimal billedAmount
) {
}
