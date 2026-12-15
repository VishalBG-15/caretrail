package com.caretrail.dto.request;

import com.caretrail.entity.enums.Gender;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

/** All fields optional so a patient can fill the profile gradually. */
public record PatientProfileRequest(
        @Past(message = "must be in the past") LocalDate dateOfBirth,
        Gender gender,
        @Size(max = 80) String city,
        @Size(max = 80) String state,
        @Size(max = 5) String bloodGroup,
        @Size(max = 500) String allergies,
        @Size(max = 120) String emergencyContactName,
        @Size(max = 40) String emergencyContactRelation,
        @Pattern(regexp = "^[+0-9 ()-]{0,20}$", message = "must be a valid phone number") String emergencyContactPhone
) {
}
