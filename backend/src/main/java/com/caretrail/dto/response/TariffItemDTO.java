package com.caretrail.dto.response;

import com.caretrail.entity.enums.BillCategory;

import java.math.BigDecimal;

public record TariffItemDTO(String description, BillCategory category, BigDecimal defaultPrice) {
}
