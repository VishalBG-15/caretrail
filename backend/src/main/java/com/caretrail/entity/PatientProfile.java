package com.caretrail.entity;

import com.caretrail.entity.enums.Gender;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;
import java.time.Period;

/**
 * Personal and medical details of a PATIENT user (1-to-1 with {@code users}). Staff users have no profile.
 */
@Entity
@Table(name = "patient_profiles")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PatientProfile {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, unique = true)
    private User user;

    private LocalDate dateOfBirth;

    @Enumerated(EnumType.STRING)
    @Column(length = 10)
    private Gender gender;

    @Column(length = 80)
    private String city;

    @Column(length = 80)
    private String state;

    @Column(length = 5)
    private String bloodGroup;

    @Column(length = 500)
    private String allergies;

    @Column(length = 120)
    private String emergencyContactName;

    @Column(length = 40)
    private String emergencyContactRelation;

    @Column(length = 20)
    private String emergencyContactPhone;

    /** Age in whole years today, or null when the date of birth is unknown. */
    public Integer getAge() {
        return dateOfBirth == null ? null : Period.between(dateOfBirth, LocalDate.now()).getYears();
    }
}
