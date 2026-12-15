package com.caretrail.repository;

import com.caretrail.entity.Claim;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface ClaimRepository extends JpaRepository<Claim, Long> {

    Optional<Claim> findByCareCaseId(Long caseId);

    boolean existsByClaimNumber(String claimNumber);
}
