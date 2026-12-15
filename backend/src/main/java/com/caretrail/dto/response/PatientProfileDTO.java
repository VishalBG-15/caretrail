package com.caretrail.dto.response;

import com.caretrail.entity.enums.Gender;

import java.time.LocalDate;

public record PatientProfileDTO(
        LocalDate dateOfBirth,
        Integer age,
        Gender gender,
        String city,
        String state,
        String bloodGroup,
        String allergies,
        String emergencyContactName,
        String emergencyContactRelation,
        String emergencyContactPhone
) {
}
