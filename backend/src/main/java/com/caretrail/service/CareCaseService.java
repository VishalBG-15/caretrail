package com.caretrail.service;

import com.caretrail.config.AuthUser;
import com.caretrail.dto.request.*;
import com.caretrail.dto.response.*;
import com.caretrail.entity.*;
import com.caretrail.entity.enums.*;
import com.caretrail.exception.BusinessValidationException;
import com.caretrail.exception.InvalidCaseStateException;
import com.caretrail.exception.ResourceNotFoundException;
import com.caretrail.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.Year;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Owns the Care Case state machine:
 * <pre>
 * CONSULTATION_PENDING -> BILLING_PENDING -> CLAIM_SUBMITTED -> (UNDER_REVIEW <-> ACTION_REQUIRED) -> SETTLED | REJECTED
 * </pre>
 * Every transition is guarded by {@link #requireStatus} and records an immutable {@link TimelineEvent}.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class CareCaseService {

    private static final String PRIMARY_DOCTOR_EMAIL = "doctor@caretrail.io";
    private static final DateTimeFormatter APPOINTMENT_FORMAT = DateTimeFormatter.ofPattern("dd MMM yyyy, hh:mm a", Locale.ENGLISH);

    private final CareCaseRepository careCaseRepository;
    private final UserRepository userRepository;
    private final InsurancePolicyRepository policyRepository;
    private final ClinicalRecordRepository clinicalRecordRepository;
    private final BillItemRepository billItemRepository;
    private final ClaimRepository claimRepository;
    private final TimelineEventRepository timelineEventRepository;
    private final PatientProfileRepository patientProfileRepository;
    private final CatalogService catalogService;
    private final CaseMapper mapper;

    // ------------------------------------------------------------------ queries

    @Transactional(readOnly = true)
    public List<CareCaseSummaryDTO> listCases(AuthUser viewer) {
        List<CareCase> cases = viewer.role() == Role.PATIENT
                ? careCaseRepository.findByPatientIdOrderByCreatedAtDesc(viewer.id())
                : careCaseRepository.findAllByOrderByCreatedAtDesc();
        return cases.stream()
                // Self-pay visits never reach an insurer, so insurance agents do not see them.
                .filter(c -> viewer.role() != Role.INSURER || !c.isSelfPay())
                .map(c -> mapper.toSummary(c,
                        clinicalRecordRepository.findByCareCaseId(c.getId()).orElse(null),
                        claimRepository.findByCareCaseId(c.getId()).orElse(null),
                        patientProfileRepository.findByUserId(c.getPatient().getId()).orElse(null),
                        viewer))
                .toList();
    }

    @Transactional(readOnly = true)
    public CareCaseDetailDTO getCase(Long caseId, AuthUser viewer) {
        CareCase careCase = loadVisibleCase(caseId, viewer);
        return toDetail(careCase, viewer);
    }

    // ------------------------------------------------------------------ 1. patient starts a visit

    @Transactional
    public CareCaseDetailDTO createCase(CreateCaseRequest request, AuthUser actor) {
        User patient = userRepository.findById(actor.id())
                .orElseThrow(() -> ResourceNotFoundException.of("User", actor.id()));
        InsurancePolicy policy = request.policyId() == null ? null : loadUsablePolicy(request.policyId(), actor);
        List<String> tags = distinct(request.chiefComplaintTags());
        List<String> unknown = tags.stream().filter(t -> !catalogService.isSymptomTag(t)).toList();
        if (!unknown.isEmpty()) {
            throw new BusinessValidationException("Unknown symptom tag(s): " + String.join(", ", unknown));
        }
        User doctor = request.doctorId() == null ? defaultDoctor() : loadActiveDoctor(request.doctorId());
        LocalDateTime appointmentAt = resolveAppointment(request, doctor);

        CareCase careCase = careCaseRepository.save(CareCase.builder()
                .caseCode(nextCaseCode())
                .patient(patient)
                .doctor(doctor)
                .policy(policy)
                .hospitalName(CatalogService.HOSPITAL_NAME)
                .chiefComplaintTags(new ArrayList<>(tags))
                .careMode(CareMode.OPD)
                .status(CaseStatus.CONSULTATION_PENDING)
                .appointmentAt(appointmentAt)
                .build());

        String insurance = policy == null ? "as a self-pay patient (no insurance)" : "under " + policy.getPlanName();
        if (appointmentAt == null) {
            record(careCase, actor, "Visit Initiated",
                    "Checked in at " + CatalogService.HOSPITAL_NAME + " with " + String.join(", ", tags) + " "
                            + insurance + ". Assigned to " + doctor.getFullName() + ".");
        } else {
            record(careCase, actor, "Appointment Booked",
                    "Appointment with " + doctor.getFullName() + doctorSpecialtySuffix(doctor) + " at "
                            + CatalogService.HOSPITAL_NAME + " on " + APPOINTMENT_FORMAT.format(appointmentAt) + " for "
                            + String.join(", ", tags) + ", " + insurance + ".");
        }
        log.info("Case {} created by {}", careCase.getCaseCode(), actor.email());
        return toDetail(careCase, actor);
    }

    // ------------------------------------------------------------------ 1a. patient cancels the appointment

    /** A patient may cancel their own visit until the doctor has logged the consultation. The slot is freed. */
    @Transactional
    public CareCaseDetailDTO cancelCase(Long caseId, AuthUser actor) {
        CareCase careCase = loadVisibleCase(caseId, actor);
        requireStatus(careCase, "cancel the appointment", CaseStatus.CONSULTATION_PENDING);
        careCase.setStatus(CaseStatus.CANCELLED);
        careCaseRepository.save(careCase);
        record(careCase, actor, "Appointment Cancelled",
                careCase.getAppointmentAt() == null
                        ? "The patient cancelled the visit before the consultation."
                        : "The patient cancelled the appointment of " + APPOINTMENT_FORMAT.format(careCase.getAppointmentAt())
                        + ". The slot is free again.");
        return toDetail(careCase, actor);
    }

    // ------------------------------------------------------------------ doctors and slots

    @Transactional(readOnly = true)
    public List<DoctorDTO> listDoctors() {
        return userRepository.findByRoleAndActiveTrueOrderByFullNameAsc(Role.DOCTOR).stream()
                .map(d -> new DoctorDTO(d.getId(), d.getFullName(), specialtyOf(d)))
                .toList();
    }

    /** Every slot of the day for one doctor, marked free or taken. Past slots count as taken. */
    @Transactional(readOnly = true)
    public List<SlotDTO> slotsFor(Long doctorId, LocalDate date) {
        User doctor = loadActiveDoctor(doctorId);
        LocalDate today = LocalDate.now();
        if (date.isBefore(today) || date.isAfter(today.plusDays(CatalogService.MAX_BOOKING_DAYS_AHEAD))) {
            throw new BusinessValidationException("Appointments can be booked from today up to "
                    + CatalogService.MAX_BOOKING_DAYS_AHEAD + " days ahead.");
        }
        Set<LocalDateTime> taken = careCaseRepository
                .findByDoctorIdAndAppointmentAtBetweenAndStatusNot(doctor.getId(), date.atStartOfDay(),
                        date.atTime(LocalTime.MAX), CaseStatus.CANCELLED)
                .stream().map(CareCase::getAppointmentAt).collect(Collectors.toSet());
        LocalDateTime now = LocalDateTime.now();
        return CatalogService.APPOINTMENT_SLOTS.stream()
                .map(time -> {
                    LocalDateTime at = date.atTime(LocalTime.parse(time));
                    return new SlotDTO(time, at.isAfter(now) && !taken.contains(at));
                })
                .toList();
    }

    private User defaultDoctor() {
        return userRepository.findByEmailIgnoreCase(PRIMARY_DOCTOR_EMAIL)
                .filter(User::isActive)
                .or(() -> userRepository.findFirstByRoleAndActiveTrueOrderByIdAsc(Role.DOCTOR))
                .orElseThrow(() -> new BusinessValidationException("No doctor is currently available at " + CatalogService.HOSPITAL_NAME + "."));
    }

    private User loadActiveDoctor(Long doctorId) {
        return userRepository.findById(doctorId)
                .filter(u -> u.getRole() == Role.DOCTOR && u.isActive())
                .orElseThrow(() -> ResourceNotFoundException.of("Doctor", doctorId));
    }

    /** Validates the requested slot and returns it, or null for a walk-in visit (no date and time given). */
    private LocalDateTime resolveAppointment(CreateCaseRequest request, User doctor) {
        if (request.appointmentDate() == null && request.appointmentTime() == null) {
            return null;
        }
        if (request.appointmentDate() == null || request.appointmentTime() == null) {
            throw new BusinessValidationException("Choose both an appointment date and a time slot.");
        }
        if (!catalogService.isAppointmentSlot(request.appointmentTime())) {
            throw new BusinessValidationException("Unknown appointment slot: " + request.appointmentTime());
        }
        LocalDate today = LocalDate.now();
        if (request.appointmentDate().isBefore(today)
                || request.appointmentDate().isAfter(today.plusDays(CatalogService.MAX_BOOKING_DAYS_AHEAD))) {
            throw new BusinessValidationException("Appointments can be booked from today up to "
                    + CatalogService.MAX_BOOKING_DAYS_AHEAD + " days ahead.");
        }
        LocalDateTime at = request.appointmentDate().atTime(LocalTime.parse(request.appointmentTime()));
        if (!at.isAfter(LocalDateTime.now())) {
            throw new BusinessValidationException("That time slot has already passed. Choose a later slot.");
        }
        if (careCaseRepository.existsByDoctorIdAndAppointmentAtAndStatusNot(doctor.getId(), at, CaseStatus.CANCELLED)) {
            throw new InvalidCaseStateException(doctor.getFullName() + " is already booked at "
                    + APPOINTMENT_FORMAT.format(at) + ". Choose another slot.");
        }
        return at;
    }

    private static String specialtyOf(User doctor) {
        return doctor.getSpecialty() == null ? CatalogService.DEFAULT_SPECIALTY : doctor.getSpecialty();
    }

    private static String doctorSpecialtySuffix(User doctor) {
        return " (" + specialtyOf(doctor) + ")";
    }

    // ------------------------------------------------------------------ 1b. patient attaches / removes insurance

    /** Before billing, a patient may attach a policy to a self-pay visit, swap policies, or switch to self-pay. */
    @Transactional
    public CareCaseDetailDTO changePolicy(Long caseId, ChangePolicyRequest request, AuthUser actor) {
        CareCase careCase = loadVisibleCase(caseId, actor);
        requireStatus(careCase, "change the insurance", CaseStatus.CONSULTATION_PENDING, CaseStatus.BILLING_PENDING);
        InsurancePolicy current = careCase.getPolicy();
        InsurancePolicy next = request.policyId() == null ? null : loadUsablePolicy(request.policyId(), actor);
        if ((current == null && next == null) || (current != null && next != null && current.getId().equals(next.getId()))) {
            throw new BusinessValidationException("This visit already uses "
                    + (next == null ? "self-pay" : next.getPlanName()) + ".");
        }
        careCase.setPolicy(next);
        careCase.setUpdatedAt(LocalDateTime.now());
        careCaseRepository.save(careCase);

        if (next == null) {
            record(careCase, actor, "Switched to Self-pay",
                    "Insurance " + current.getPlanName() + " removed. The bill will go straight to the patient.");
        } else {
            record(careCase, actor, "Insurance Attached",
                    next.getPlanName() + " (" + next.getPolicyNumber() + ", " + next.getCopayPercentage()
                            + "% co-pay) attached" + (current == null ? " to this self-pay visit." : " in place of " + current.getPlanName() + "."));
        }
        return toDetail(careCase, actor);
    }

    // ------------------------------------------------------------------ 2. doctor logs consultation

    @Transactional
    public CareCaseDetailDTO recordConsultation(Long caseId, ConsultationRequest request, AuthUser actor) {
        CareCase careCase = loadCase(caseId);
        requireStatus(careCase, "log a consultation", CaseStatus.CONSULTATION_PENDING);
        if (careCase.getDoctor() != null && !careCase.getDoctor().getId().equals(actor.id())) {
            throw new AccessDeniedException("This visit is assigned to " + careCase.getDoctor().getFullName() + ".");
        }
        if (clinicalRecordRepository.existsByCareCaseId(caseId)) {
            throw new InvalidCaseStateException("A clinical record is already locked for case " + careCase.getCaseCode() + ".");
        }
        DiagnosisOptionDTO diagnosis = catalogService.findDiagnosis(request.diagnosisCode())
                .orElseThrow(() -> new BusinessValidationException("Unknown ICD-10 diagnosis code: " + request.diagnosisCode()));
        List<String> procedures = distinct(request.prescribedProcedures());
        List<String> unknown = procedures.stream().filter(p -> !catalogService.isProcedure(p)).toList();
        if (!unknown.isEmpty()) {
            throw new BusinessValidationException("Unknown procedure(s): " + String.join(", ", unknown));
        }

        clinicalRecordRepository.save(ClinicalRecord.builder()
                .careCase(careCase)
                .diagnosisCode(diagnosis.code())
                .diagnosisTitle(diagnosis.title())
                .prescribedProcedures(new ArrayList<>(procedures))
                .careMode(request.careMode())
                .medications(trimToNull(request.medications()))
                .doctorNotes(request.doctorNotes().trim())
                .medicallyNecessary(Boolean.TRUE.equals(request.medicallyNecessary()))
                .completedAt(LocalDateTime.now())
                .build());

        userRepository.findById(actor.id()).ifPresent(careCase::setDoctor);
        careCase.setCareMode(request.careMode());
        careCase.setStatus(CaseStatus.BILLING_PENDING);
        careCaseRepository.save(careCase);

        record(careCase, actor, "Consultation Logged",
                "Diagnosis " + diagnosis.code() + " (" + diagnosis.title() + "). Ordered: "
                        + (procedures.isEmpty() ? "no additional tests" : String.join(", ", procedures))
                        + ". Care mode: " + request.careMode()
                        + (Boolean.TRUE.equals(request.medicallyNecessary()) ? ". Marked medically necessary" : ". Not marked medically necessary")
                        + ". Forwarded to billing.");
        return toDetail(careCase, actor);
    }

    // ------------------------------------------------------------------ 3. billing submits the claim

    @Transactional
    public CareCaseDetailDTO submitBilling(Long caseId, BillingRequest request, AuthUser actor) {
        CareCase careCase = loadCase(caseId);
        requireStatus(careCase, "submit a bill", CaseStatus.BILLING_PENDING);
        if (claimRepository.findByCareCaseId(caseId).isPresent()) {
            throw new InvalidCaseStateException("A claim already exists for case " + careCase.getCaseCode() + ".");
        }

        List<BillItem> items = billItemRepository.saveAll(request.items().stream()
                .map(i -> BillItem.builder()
                        .careCase(careCase)
                        .category(i.category())
                        .description(i.description().trim())
                        .billedAmount(Money.of(i.billedAmount()))
                        .approvedAmount(Money.zero())
                        .itemStatus(BillItemStatus.PENDING)
                        .build())
                .toList());
        BigDecimal totalBilled = items.stream().map(BillItem::getBilledAmount).reduce(Money.zero(), BigDecimal::add);

        if (careCase.isSelfPay()) {
            return issueSelfPayBill(careCase, items, totalBilled, actor);
        }

        Claim claim = claimRepository.save(Claim.builder()
                .claimNumber(nextClaimNumber())
                .careCase(careCase)
                .totalBilled(totalBilled)
                .totalApproved(Money.zero())
                .patientPayable(Money.zero())
                .paymentStatus(PaymentStatus.AWAITING_SETTLEMENT)
                .submittedAt(LocalDateTime.now())
                .build());

        careCase.setStatus(CaseStatus.CLAIM_SUBMITTED);
        careCaseRepository.save(careCase);

        record(careCase, actor, "Bill & Claim Submitted",
                items.size() + " bill item(s) totalling " + Money.format(totalBilled) + " submitted to "
                        + careCase.getPolicy().getProviderName() + " as claim " + claim.getClaimNumber() + ".");
        return toDetail(careCase, actor);
    }

    /** No insurance: the whole bill is the patient's to pay, so the insurer steps are skipped. */
    private CareCaseDetailDTO issueSelfPayBill(CareCase careCase, List<BillItem> items, BigDecimal totalBilled, AuthUser actor) {
        // Bill lines keep status PENDING with ₹0 approved: there is no insurer decision on a self-pay visit.
        LocalDateTime now = LocalDateTime.now();
        Claim bill = claimRepository.save(Claim.builder()
                .claimNumber(nextSelfPayBillNumber())
                .careCase(careCase)
                .totalBilled(totalBilled)
                .totalApproved(Money.zero())
                .patientPayable(totalBilled)
                .paymentStatus(PaymentStatus.BALANCE_DUE)
                .submittedAt(now)
                .settledAt(now)
                .build());
        careCase.setStatus(CaseStatus.SETTLED);
        careCaseRepository.save(careCase);

        record(careCase, actor, "Self-pay Bill Issued",
                items.size() + " bill item(s) totalling " + Money.format(totalBilled) + " issued to the patient as bill "
                        + bill.getClaimNumber() + ". No insurance on this visit, so the full amount is payable.");
        return toDetail(careCase, actor);
    }

    // ------------------------------------------------------------------ 4a. insurer asks for verification

    @Transactional
    public CareCaseDetailDTO requestVerification(Long caseId, VerificationRequest request, AuthUser actor) {
        CareCase careCase = loadCase(caseId);
        requireStatus(careCase, "request verification", CaseStatus.CLAIM_SUBMITTED, CaseStatus.UNDER_REVIEW);
        requireInsured(careCase);
        if (!catalogService.isVerificationCategory(request.verificationCategory())) {
            throw new BusinessValidationException("Unknown verification category: " + request.verificationCategory());
        }
        Claim claim = loadClaim(careCase);
        userRepository.findById(actor.id()).ifPresent(claim::setInsurerOfficer);
        claimRepository.save(claim);

        careCase.setVerificationCategory(request.verificationCategory());
        careCase.setActionRequiredNote(request.note().trim());
        careCase.setVerificationResponse(null);
        careCase.setStatus(CaseStatus.ACTION_REQUIRED);
        careCaseRepository.save(careCase);

        record(careCase, actor, "Verification Requested",
                request.verificationCategory() + ": " + request.note().trim());
        return toDetail(careCase, actor);
    }

    // ------------------------------------------------------------------ 4b. patient / billing answers

    @Transactional
    public CareCaseDetailDTO submitVerification(Long caseId, VerificationResponseRequest request, AuthUser actor) {
        CareCase careCase = loadVisibleCase(caseId, actor);
        requireStatus(careCase, "submit verification", CaseStatus.ACTION_REQUIRED);

        String response = request.verificationResponse().trim();
        careCase.setVerificationResponse(response);
        careCase.setActionRequiredNote(null);
        careCase.setStatus(CaseStatus.UNDER_REVIEW);
        careCaseRepository.save(careCase);

        record(careCase, actor, "Verification Submitted",
                (careCase.getVerificationCategory() == null ? "Response" : careCase.getVerificationCategory())
                        + ": " + response + " Claim returned to insurer review.");
        return toDetail(careCase, actor);
    }

    // ------------------------------------------------------------------ 4c. policy auto-check (suggestions only)

    @Transactional
    public AutoCheckResultDTO autoCheck(Long caseId, AuthUser actor) {
        CareCase careCase = loadCase(caseId);
        requireStatus(careCase, "run the policy auto-check", CaseStatus.CLAIM_SUBMITTED, CaseStatus.UNDER_REVIEW);
        requireInsured(careCase);
        Claim claim = loadClaim(careCase);
        InsurancePolicy policy = careCase.getPolicy();
        ClinicalRecord clinical = clinicalRecordRepository.findByCareCaseId(caseId).orElse(null);
        List<BillItem> items = billItemRepository.findByCareCaseIdOrderByIdAsc(caseId);

        int copay = policy.getCopayPercentage() == null ? 0 : policy.getCopayPercentage();
        BigDecimal deductibleLeft = Money.of(policy.getDeductibleRemaining());
        BigDecimal deductibleApplied = Money.zero();
        BigDecimal coverageLeft = Money.of(policy.getRemainingCoverage());
        boolean necessary = clinical != null && clinical.isMedicallyNecessary();
        List<String> notes = new ArrayList<>();
        notes.add("Policy " + policy.getPlanName() + " (" + policy.getPolicyNumber() + "): " + copay + "% co-pay, "
                + Money.format(policy.getDeductibleRemaining()) + " deductible remaining, "
                + Money.format(policy.getRemainingCoverage()) + " coverage remaining.");
        if (!policy.isActiveOn(LocalDate.now())) {
            notes.add("Warning: policy validity ended on " + policy.getValidUntil() + ".");
        }

        List<ItemDecisionSuggestionDTO> suggestions = new ArrayList<>();
        for (BillItem item : items) {
            BigDecimal billed = Money.of(item.getBilledAmount());
            BillItemStatus status;
            BigDecimal approved;
            String reason;
            String explanation;

            if (item.getCategory() == BillCategory.PHARMACY) {
                status = BillItemStatus.REJECTED;
                approved = Money.zero();
                reason = CatalogService.REASON_NON_MEDICAL;
                explanation = "Pharmacy consumables are flagged as non-medical under standard plan exclusions.";
            } else if (!necessary) {
                status = BillItemStatus.REJECTED;
                approved = Money.zero();
                reason = CatalogService.REASON_UNSUBSTANTIATED;
                explanation = "The clinical record does not mark this visit as medically necessary.";
            } else if (copay > 0) {
                status = BillItemStatus.PARTIAL;
                approved = Money.afterCopay(billed, copay);
                reason = CatalogService.copayReason(copay);
                explanation = copay + "% co-pay of " + Money.format(billed.subtract(approved)) + " is the patient's share.";
            } else {
                status = BillItemStatus.APPROVED;
                approved = billed;
                reason = CatalogService.REASON_COVERED_FULL;
                explanation = "Eligible medical charge covered in full.";
            }

            if (approved.signum() > 0 && deductibleLeft.signum() > 0) {
                BigDecimal absorbed = approved.min(deductibleLeft);
                approved = approved.subtract(absorbed);
                deductibleLeft = deductibleLeft.subtract(absorbed);
                deductibleApplied = deductibleApplied.add(absorbed);
                status = BillItemStatus.PARTIAL;
                explanation += " " + Money.format(absorbed) + " absorbed by the annual deductible.";
            }

            if (approved.compareTo(coverageLeft) > 0) {
                approved = coverageLeft;
                status = BillItemStatus.PARTIAL;
                reason = CatalogService.REASON_SUBLIMIT;
                explanation += " Capped at the remaining policy coverage.";
            }
            coverageLeft = coverageLeft.subtract(approved);

            suggestions.add(new ItemDecisionSuggestionDTO(item.getId(), item.getDescription(), item.getCategory(),
                    billed, status, approved, reason, explanation));
        }

        BigDecimal totalApproved = suggestions.stream().map(ItemDecisionSuggestionDTO::approvedAmount)
                .reduce(Money.zero(), BigDecimal::add);
        if (deductibleApplied.signum() > 0) {
            notes.add(Money.format(deductibleApplied) + " applied towards the policy deductible.");
        }
        notes.add("Suggested payout " + Money.format(totalApproved) + " of " + Money.format(claim.getTotalBilled())
                + ". Review and adjust each row before settling.");

        if (careCase.getStatus() == CaseStatus.CLAIM_SUBMITTED) {
            careCase.setStatus(CaseStatus.UNDER_REVIEW);
            careCaseRepository.save(careCase);
            userRepository.findById(actor.id()).ifPresent(claim::setInsurerOfficer);
            claimRepository.save(claim);
            record(careCase, actor, "Insurer Review Started",
                    "Claim " + claim.getClaimNumber() + " picked up for adjudication; policy auto-check suggested "
                            + Money.format(totalApproved) + ".");
        }

        return new AutoCheckResultDTO(caseId, claim.getClaimNumber(), copay, deductibleApplied, totalApproved,
                Money.of(claim.getTotalBilled()).subtract(totalApproved), suggestions, notes);
    }

    // ------------------------------------------------------------------ 5. insurer settles

    @Transactional
    public CareCaseDetailDTO settle(Long caseId, SettleRequest request, AuthUser actor) {
        CareCase careCase = loadCase(caseId);
        requireStatus(careCase, "settle the claim", CaseStatus.CLAIM_SUBMITTED, CaseStatus.UNDER_REVIEW);
        requireInsured(careCase);
        Claim claim = loadClaim(careCase);
        InsurancePolicy policy = careCase.getPolicy();
        List<BillItem> items = billItemRepository.findByCareCaseIdOrderByIdAsc(caseId);

        Map<Long, ItemDecisionRequest> decisions = new HashMap<>();
        for (ItemDecisionRequest d : request.decisions()) {
            if (decisions.put(d.billItemId(), d) != null) {
                throw new BusinessValidationException("Duplicate decision for bill item " + d.billItemId() + ".");
            }
        }
        Set<Long> itemIds = items.stream().map(BillItem::getId).collect(Collectors.toSet());
        List<Long> foreign = decisions.keySet().stream().filter(id -> !itemIds.contains(id)).toList();
        if (!foreign.isEmpty()) {
            throw new BusinessValidationException("Bill item(s) " + foreign + " do not belong to case " + careCase.getCaseCode() + ".");
        }
        List<String> missing = items.stream().filter(i -> !decisions.containsKey(i.getId()))
                .map(BillItem::getDescription).toList();
        if (!missing.isEmpty()) {
            throw new BusinessValidationException("Missing decision for: " + String.join(", ", missing));
        }

        int copay = policy.getCopayPercentage() == null ? 0 : policy.getCopayPercentage();
        BigDecimal totalApproved = Money.zero();
        BigDecimal deductibleConsumed = Money.zero();
        for (BillItem item : items) {
            ItemDecisionRequest d = decisions.get(item.getId());
            BigDecimal billed = Money.of(item.getBilledAmount());
            BigDecimal approved = switch (d.itemStatus()) {
                case APPROVED -> billed;
                case REJECTED -> Money.zero();
                case PARTIAL -> {
                    if (d.approvedAmount() == null) {
                        throw new BusinessValidationException("Enter an approved amount for partial item: " + item.getDescription());
                    }
                    BigDecimal amount = Money.of(d.approvedAmount());
                    if (amount.compareTo(billed) >= 0) {
                        throw new BusinessValidationException("Partial amount for " + item.getDescription()
                                + " must be less than the billed " + Money.format(billed) + ". Use Approve instead.");
                    }
                    yield amount;
                }
                case PENDING -> throw new BusinessValidationException("Item " + item.getDescription() + " is still pending a decision.");
            };
            String reason = trimToNull(d.decisionReason());
            if (reason == null) {
                reason = switch (d.itemStatus()) {
                    case APPROVED -> CatalogService.REASON_COVERED_FULL;
                    case PARTIAL -> CatalogService.copayReason(copay);
                    default -> CatalogService.REASON_UNSUBSTANTIATED;
                };
            }
            item.setItemStatus(d.itemStatus());
            item.setApprovedAmount(approved);
            item.setDecisionReason(reason);
            totalApproved = totalApproved.add(approved);

            // Any shortfall below the plain co-pay split on a payable item is attributed to the deductible.
            if (d.itemStatus() != BillItemStatus.REJECTED) {
                BigDecimal expected = Money.afterCopay(billed, copay);
                if (approved.compareTo(expected) < 0) {
                    deductibleConsumed = deductibleConsumed.add(expected.subtract(approved));
                }
            }
        }
        if (totalApproved.compareTo(policy.getRemainingCoverage()) > 0) {
            throw new BusinessValidationException("Approved total " + Money.format(totalApproved)
                    + " exceeds the remaining policy coverage of " + Money.format(policy.getRemainingCoverage()) + ".");
        }
        billItemRepository.saveAll(items);

        BigDecimal patientPayable = Money.of(claim.getTotalBilled()).subtract(totalApproved);
        policy.setUtilizedAmount(Money.of(policy.getUtilizedAmount()).add(totalApproved));
        BigDecimal deductibleLeft = Money.of(policy.getDeductibleRemaining());
        policy.setDeductibleRemaining(deductibleLeft.subtract(deductibleConsumed.min(deductibleLeft)));
        policyRepository.save(policy);

        claim.setTotalApproved(totalApproved);
        claim.setPatientPayable(patientPayable);
        claim.setPaymentStatus(patientPayable.signum() > 0 ? PaymentStatus.BALANCE_DUE : PaymentStatus.PAID_IN_FULL);
        claim.setInsurerRemarks(trimToNull(request.insurerRemarks()));
        claim.setSettledAt(LocalDateTime.now());
        userRepository.findById(actor.id()).ifPresent(claim::setInsurerOfficer);
        claimRepository.save(claim);

        boolean rejected = totalApproved.signum() == 0;
        careCase.setStatus(rejected ? CaseStatus.REJECTED : CaseStatus.SETTLED);
        careCase.setActionRequiredNote(null);
        careCaseRepository.save(careCase);

        record(careCase, actor, rejected ? "Claim Rejected" : "Claim Settled",
                (rejected
                        ? "Insurance approved nothing on claim " + claim.getClaimNumber() + ". "
                        : "Insurance approved " + Money.format(totalApproved) + " of " + Money.format(claim.getTotalBilled()) + ". ")
                        + (patientPayable.signum() > 0
                        ? "Patient remaining balance: " + Money.format(patientPayable) + "."
                        : "Nothing left for the patient to pay."));
        log.info("Claim {} {}: approved {} / billed {}", claim.getClaimNumber(), careCase.getStatus(),
                totalApproved, claim.getTotalBilled());
        return toDetail(careCase, actor);
    }

    // ------------------------------------------------------------------ 6. patient pays the remaining balance

    @Transactional
    public CareCaseDetailDTO payBalance(Long caseId, AuthUser actor) {
        CareCase careCase = loadVisibleCase(caseId, actor);
        requireStatus(careCase, "pay the remaining balance", CaseStatus.SETTLED, CaseStatus.REJECTED);
        Claim claim = loadClaim(careCase);
        if (claim.getPaymentStatus() != PaymentStatus.BALANCE_DUE) {
            throw new InvalidCaseStateException("Claim " + claim.getClaimNumber() + " has no balance due (payment status "
                    + claim.getPaymentStatus() + ").");
        }
        claim.setPaymentStatus(PaymentStatus.PAID_IN_FULL);
        claim.setPatientPaidAt(LocalDateTime.now());
        claimRepository.save(claim);
        careCase.setUpdatedAt(LocalDateTime.now());
        careCaseRepository.save(careCase);

        record(careCase, actor, "Patient Paid Remaining Balance",
                Money.format(claim.getPatientPayable()) + " paid to " + CatalogService.HOSPITAL_NAME
                        + ". Claim " + claim.getClaimNumber() + " is now paid in full.");
        return toDetail(careCase, actor);
    }

    // ------------------------------------------------------------------ helpers

    private void requireStatus(CareCase careCase, String action, CaseStatus... allowed) {
        if (Arrays.stream(allowed).noneMatch(s -> s == careCase.getStatus())) {
            throw new InvalidCaseStateException("Cannot " + action + " for case " + careCase.getCaseCode()
                    + " while it is " + careCase.getStatus() + ". Allowed: "
                    + Arrays.stream(allowed).map(Enum::name).collect(Collectors.joining(" or ")) + ".");
        }
    }

    private CareCase loadCase(Long caseId) {
        return careCaseRepository.findById(caseId).orElseThrow(() -> ResourceNotFoundException.of("Care case", caseId));
    }

    /** Insurer actions only make sense on insured visits. */
    private void requireInsured(CareCase careCase) {
        if (careCase.isSelfPay()) {
            throw new InvalidCaseStateException("Case " + careCase.getCaseCode()
                    + " is self-pay (no insurance), so there is no insurance claim to act on.");
        }
    }

    /** A policy the patient owns and that is still valid today. */
    private InsurancePolicy loadUsablePolicy(Long policyId, AuthUser actor) {
        InsurancePolicy policy = policyRepository.findById(policyId)
                .filter(p -> p.getPatient().getId().equals(actor.id()))
                .orElseThrow(() -> ResourceNotFoundException.of("Insurance policy", policyId));
        if (!policy.isActiveOn(LocalDate.now())) {
            throw new BusinessValidationException("Policy " + policy.getPolicyNumber() + " expired on " + policy.getValidUntil() + ".");
        }
        return policy;
    }

    /** Patients may only see / act on their own cases; staff roles see every ABC General Hospital case. */
    private CareCase loadVisibleCase(Long caseId, AuthUser viewer) {
        CareCase careCase = loadCase(caseId);
        if (viewer.role() == Role.PATIENT && !careCase.getPatient().getId().equals(viewer.id())) {
            throw new AccessDeniedException("This care case belongs to another patient.");
        }
        if (viewer.role() == Role.INSURER && careCase.isSelfPay()) {
            // No insurance claim exists on a self-pay visit, so insurers have no reason to see the patient's record.
            throw new AccessDeniedException("Self-pay visits are not visible to insurers.");
        }
        return careCase;
    }

    private Claim loadClaim(CareCase careCase) {
        return claimRepository.findByCareCaseId(careCase.getId())
                .orElseThrow(() -> new InvalidCaseStateException("No claim has been submitted for case " + careCase.getCaseCode() + "."));
    }

    private CareCaseDetailDTO toDetail(CareCase careCase, AuthUser viewer) {
        Long id = careCase.getId();
        return mapper.toDetail(careCase,
                patientProfileRepository.findByUserId(careCase.getPatient().getId()).orElse(null),
                clinicalRecordRepository.findByCareCaseId(id).orElse(null),
                billItemRepository.findByCareCaseIdOrderByIdAsc(id),
                claimRepository.findByCareCaseId(id).orElse(null),
                timelineEventRepository.findByCareCaseIdOrderByTimestampAscIdAsc(id),
                viewer);
    }

    private void record(CareCase careCase, AuthUser actor, String stage, String description) {
        timelineEventRepository.save(TimelineEvent.builder()
                .careCase(careCase)
                .actorName(actor.fullName())
                .actorRole(actor.role().name())
                .stageTitle(stage)
                .description(description)
                .statusSnapshot(careCase.getStatus().name())
                .timestamp(LocalDateTime.now())
                .build());
    }

    private String nextCaseCode() {
        return nextCode("CT-" + Year.now().getValue() + "-", 1000 + careCaseRepository.count() + 1, careCaseRepository::existsByCaseCode);
    }

    private String nextClaimNumber() {
        return nextCode("CLM-" + Year.now().getValue() + "-", 8800 + claimRepository.count() + 1, claimRepository::existsByClaimNumber);
    }

    private String nextSelfPayBillNumber() {
        return nextCode("SP-" + Year.now().getValue() + "-", 5000 + claimRepository.count() + 1, claimRepository::existsByClaimNumber);
    }

    private static String nextCode(String prefix, long start, Function<String, Boolean> exists) {
        long n = start;
        while (Boolean.TRUE.equals(exists.apply(prefix + n))) {
            n++;
        }
        return prefix + n;
    }

    private static List<String> distinct(List<String> values) {
        if (values == null) {
            return List.of();
        }
        return values.stream().filter(Objects::nonNull).map(String::trim).filter(s -> !s.isEmpty()).distinct().toList();
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
