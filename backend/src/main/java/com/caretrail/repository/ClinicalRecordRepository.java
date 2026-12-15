package com.caretrail.repository;

import com.caretrail.entity.ClinicalRecord;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface ClinicalRecordRepository extends JpaRepository<ClinicalRecord, Long> {

    Optional<ClinicalRecord> findByCareCaseId(Long caseId);

    boolean existsByCareCaseId(Long caseId);
}
