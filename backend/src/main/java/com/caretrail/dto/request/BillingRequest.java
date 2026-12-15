package com.caretrail.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;

import java.util.List;

public record BillingRequest(
        @NotEmpty(message = "add at least one bill item") List<@Valid BillItemRequest> items
) {
}
