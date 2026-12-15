package com.caretrail.entity.enums;

public enum CaseStatus {
    CONSULTATION_PENDING, BILLING_PENDING, CLAIM_SUBMITTED, UNDER_REVIEW, ACTION_REQUIRED, SETTLED, REJECTED,
    /** The patient cancelled the appointment before the consultation. */
    CANCELLED
}
