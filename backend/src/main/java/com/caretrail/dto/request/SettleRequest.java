package com.caretrail.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.List;

public record SettleRequest(
        @Size(max = 2000) String insurerRemarks,
        @NotEmpty(message = "a decision is required for every bill item") List<@Valid ItemDecisionRequest> decisions
) {
}
