package com.caretrail.repository;

import com.caretrail.entity.CareCase;
import com.caretrail.entity.enums.CaseStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;

public interface CareCaseRepository extends JpaRepository<CareCase, Long> {

    List<CareCase> findByPatientIdOrderByCreatedAtDesc(Long patientId);

    List<CareCase> findAllByOrderByCreatedAtDesc();

    boolean existsByCaseCode(String caseCode);

    /** Is this doctor's slot already taken by an appointment that has not been cancelled? */
    boolean existsByDoctorIdAndAppointmentAtAndStatusNot(Long doctorId, LocalDateTime appointmentAt, CaseStatus status);

    /** A doctor's live appointments inside a time window (used to show which slots are free on a day). */
    List<CareCase> findByDoctorIdAndAppointmentAtBetweenAndStatusNot(Long doctorId, LocalDateTime from, LocalDateTime to,
                                                                     CaseStatus status);
}
