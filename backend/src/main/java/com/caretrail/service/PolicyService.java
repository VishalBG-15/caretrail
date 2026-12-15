package com.caretrail.service;

import com.caretrail.dto.request.PolicyRequest;
import com.caretrail.dto.response.PolicyDTO;
import com.caretrail.entity.InsurancePolicy;
import com.caretrail.entity.User;
import com.caretrail.exception.BusinessValidationException;
import com.caretrail.exception.ResourceNotFoundException;
import com.caretrail.repository.InsurancePolicyRepository;
import com.caretrail.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class PolicyService {

    private final InsurancePolicyRepository policyRepository;
    private final UserRepository userRepository;
    private final CaseMapper mapper;

    @Transactional(readOnly = true)
    public List<PolicyDTO> myPolicies(Long patientId) {
        return policyRepository.findByPatientIdOrderByIdAsc(patientId).stream().map(mapper::toPolicy).toList();
    }

    @Transactional
    public PolicyDTO addPolicy(Long patientId, PolicyRequest request) {
        User patient = userRepository.findById(patientId)
                .orElseThrow(() -> ResourceNotFoundException.of("User", patientId));
        return mapper.toPolicy(createPolicyFor(patient, request));
    }

    @Transactional
    public InsurancePolicy createPolicyFor(User patient, PolicyRequest request) {
        String policyNumber = request.policyNumber().trim().toUpperCase();
        if (policyRepository.existsByPolicyNumberIgnoreCase(policyNumber)) {
            throw new BusinessValidationException("Policy number " + policyNumber + " is already registered.");
        }
        InsurancePolicy policy = policyRepository.save(InsurancePolicy.builder()
                .patient(patient)
                .providerName(request.providerName().trim())
                .policyNumber(policyNumber)
                .planName(request.planName().trim())
                .coverageLimit(Money.of(request.coverageLimit()))
                .utilizedAmount(Money.zero())
                .copayPercentage(request.copayPercentage())
                .deductibleRemaining(Money.of(request.deductibleRemaining()))
                .validUntil(request.validUntil())
                .build());
        log.info("Policy {} ({}) added for patient {}", policyNumber, policy.getPlanName(), patient.getEmail());
        return policy;
    }
}
