package com.caretrail.dto.request;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;

import java.time.LocalDate;
import java.util.List;

/**
 * Books a visit. {@code policyId = null} means self-pay. {@code doctorId} is optional (default: the hospital's
 * primary doctor). {@code appointmentDate} + {@code appointmentTime} (HH:mm, one of the catalog slots) book a
 * slot; leave both out for a walk-in visit right now.
 */
public record CreateCaseRequest(
        Long policyId,
        @NotEmpty(message = "select at least one symptom") List<String> chiefComplaintTags,
        Long doctorId,
        LocalDate appointmentDate,
        @Pattern(regexp = "^[0-9]{2}:[0-9]{2}$", message = "must be HH:mm") String appointmentTime
) {
}
