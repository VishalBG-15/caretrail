package com.caretrail.repository;

import com.caretrail.entity.InsurancePolicy;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface InsurancePolicyRepository extends JpaRepository<InsurancePolicy, Long> {

    List<InsurancePolicy> findByPatientIdOrderByIdAsc(Long patientId);

    boolean existsByPolicyNumberIgnoreCase(String policyNumber);
}
