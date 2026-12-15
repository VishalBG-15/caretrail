package com.caretrail.dto.request;

/** {@code policyId = null} switches the visit to self-pay (no insurance). */
public record ChangePolicyRequest(Long policyId) {
}
