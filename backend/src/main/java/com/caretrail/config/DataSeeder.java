package com.caretrail.config;

import com.caretrail.entity.*;
import com.caretrail.entity.enums.*;
import com.caretrail.repository.*;
import com.caretrail.service.CatalogService;
import com.caretrail.service.Money;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Seeds the four demo users, two policies and four care cases (one per lifecycle stage) when the users table is empty.
 */
@Slf4j
@Component
@Order(1)
@RequiredArgsConstructor
public class DataSeeder implements CommandLineRunner {

    public static final String DEMO_PASSWORD = "password123";

    private final UserRepository userRepository;
    private final InsurancePolicyRepository policyRepository;
    private final CareCaseRepository careCaseRepository;
    private final ClinicalRecordRepository clinicalRecordRepository;
    private final BillItemRepository billItemRepository;
    private final ClaimRepository claimRepository;
    private final TimelineEventRepository timelineEventRepository;
    private final PatientProfileRepository patientProfileRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    @Transactional
    public void run(String... args) {
        if (userRepository.count() > 0) {
            log.info("CareTrail demo data already present, skipping seeding.");
            return;
        }
        log.info("Seeding CareTrail demo data for {} ...", CatalogService.HOSPITAL_NAME);

        String hash = passwordEncoder.encode(DEMO_PASSWORD);
        User patient = userRepository.save(user("Aarav Sharma", "patient@caretrail.io", hash, Role.PATIENT, "+91 98450 11223", null));
        User doctor = userRepository.save(user("Dr. Priya Nair", "doctor@caretrail.io", hash, Role.DOCTOR, "+91 98450 22334", CatalogService.HOSPITAL_NAME));
        doctor.setSpecialty(CatalogService.DEFAULT_SPECIALTY);
        doctor = userRepository.save(doctor);
        User billing = userRepository.save(user("Karthik Menon", "billing@caretrail.io", hash, Role.BILLING, "+91 98450 33445", CatalogService.HOSPITAL_NAME));
        User insurer = userRepository.save(user("Meera Krishnan", "insurer@caretrail.io", hash, Role.INSURER, "+91 98450 44556", "ABC Health Insurance"));

        patientProfileRepository.save(PatientProfile.builder()
                .user(patient)
                .dateOfBirth(LocalDate.of(1990, 5, 14))
                .gender(Gender.MALE)
                .city("Bengaluru")
                .state("Karnataka")
                .bloodGroup("B+")
                .allergies("Penicillin")
                .emergencyContactName("Ananya Sharma")
                .emergencyContactRelation("Spouse")
                .emergencyContactPhone("+91 98450 55667")
                .build());

        InsurancePolicy gold = policyRepository.save(InsurancePolicy.builder()
                .patient(patient)
                .providerName("ABC Health Insurance")
                .planName("ABC Gold Shield")
                .policyNumber("POL-ABC-99421")
                .coverageLimit(Money.of(500_000))
                .utilizedAmount(Money.of(2_420))
                .copayPercentage(10)
                .deductibleRemaining(Money.zero())
                .validUntil(LocalDate.now().plusYears(1).withMonth(3).withDayOfMonth(31))
                .build());
        InsurancePolicy corporate = policyRepository.save(InsurancePolicy.builder()
                .patient(patient)
                .providerName("XYZ General Insurance")
                .planName("XYZ Corporate Care")
                .policyNumber("POL-XYZ-44108")
                .coverageLimit(Money.of(300_000))
                .utilizedAmount(Money.zero())
                .copayPercentage(20)
                .deductibleRemaining(Money.of(500))
                .validUntil(LocalDate.now().plusYears(1).withMonth(12).withDayOfMonth(31))
                .build());

        LocalDateTime now = LocalDateTime.now().withNano(0);

        seedCase1001(patient, doctor, gold, now.minusDays(12));
        seedCase1002(patient, doctor, corporate, now.minusDays(9));
        seedCase1003(patient, doctor, billing, gold, now.minusDays(6));
        seedCase1004(patient, doctor, billing, insurer, gold, now.minusDays(3));

        log.info("Seeded 4 users, 2 policies and 4 care cases. Demo password: {}", DEMO_PASSWORD);
    }

    /** CT-2026-1001: CONSULTATION_PENDING (ready for the doctor). */
    private void seedCase1001(User patient, User doctor, InsurancePolicy policy, LocalDateTime start) {
        CareCase c = careCase("CT-2026-1001", patient, doctor, policy, List.of("High Fever", "Persistent Cough"),
                CareMode.OPD, CaseStatus.CONSULTATION_PENDING, start, start);
        event(c, patient, "Visit Initiated",
                "Checked in at ABC General Hospital with High Fever, Persistent Cough under ABC Gold Shield. Assigned to Dr. Priya Nair.",
                CaseStatus.CONSULTATION_PENDING, start);
    }

    /** CT-2026-1002: BILLING_PENDING (ready for billing). */
    private void seedCase1002(User patient, User doctor, InsurancePolicy policy, LocalDateTime start) {
        LocalDateTime consulted = start.plusHours(3);
        CareCase c = careCase("CT-2026-1002", patient, doctor, policy, List.of("Abdominal Pain", "High Fever"),
                CareMode.INPATIENT, CaseStatus.BILLING_PENDING, start, consulted);
        clinicalRecordRepository.save(ClinicalRecord.builder()
                .careCase(c)
                .diagnosisCode("K35.80")
                .diagnosisTitle("Acute Appendicitis")
                .prescribedProcedures(new ArrayList<>(List.of("CBC Blood Panel", "Abdominal Ultrasound")))
                .careMode(CareMode.INPATIENT)
                .medications("Inj. Ceftriaxone 1g IV BD; Inj. Pantoprazole 40mg IV OD; Paracetamol 1g IV SOS")
                .doctorNotes("RLQ tenderness with rebound, Alvarado score 7. CBC and abdominal ultrasound ordered; admitted for observation and surgical review.")
                .medicallyNecessary(true)
                .completedAt(consulted)
                .build());
        event(c, patient, "Visit Initiated",
                "Checked in at ABC General Hospital with Abdominal Pain, High Fever under XYZ Corporate Care. Assigned to Dr. Priya Nair.",
                CaseStatus.CONSULTATION_PENDING, start);
        event(c, doctor, "Consultation Logged",
                "Diagnosis K35.80 (Acute Appendicitis). Ordered: CBC Blood Panel, Abdominal Ultrasound. Care mode: INPATIENT. Forwarded to billing.",
                CaseStatus.BILLING_PENDING, consulted);
    }

    /** CT-2026-1003: CLAIM_SUBMITTED (ready for the insurer). */
    private void seedCase1003(User patient, User doctor, User billing, InsurancePolicy policy, LocalDateTime start) {
        LocalDateTime consulted = start.plusHours(2);
        LocalDateTime submitted = start.plusHours(6);
        CareCase c = careCase("CT-2026-1003", patient, doctor, policy, List.of("Fracture / Sprain"),
                CareMode.OPD, CaseStatus.CLAIM_SUBMITTED, start, submitted);
        clinicalRecordRepository.save(ClinicalRecord.builder()
                .careCase(c)
                .diagnosisCode("S52.50")
                .diagnosisTitle("Fracture of Lower End of Radius")
                .prescribedProcedures(new ArrayList<>(List.of("Orthopedic Cast Immobilization", "CBC Blood Panel")))
                .careMode(CareMode.OPD)
                .medications("Tab. Aceclofenac 100mg BD x 5 days; Tab. Calcium + Vit D3 OD x 6 weeks")
                .doctorNotes("Fall on outstretched hand. X-ray confirms undisplaced distal radius fracture. Below-elbow cast applied under daycare observation. Review in 3 weeks.")
                .medicallyNecessary(true)
                .completedAt(consulted)
                .build());
        List<BillItem> items = billItemRepository.saveAll(List.of(
                bill(c, BillCategory.CONSULTATION, "Specialist Consultation", 800),
                bill(c, BillCategory.RADIOLOGY, "Wrist X-Ray (AP / Lateral views)", 900),
                bill(c, BillCategory.ROOM_CHARGE, "Daycare / Ward Bed Charges", 3500),
                bill(c, BillCategory.PHARMACY, "Pharmacy & Medical Consumables", 1550)));
        BigDecimal total = items.stream().map(BillItem::getBilledAmount).reduce(Money.zero(), BigDecimal::add);
        claimRepository.save(Claim.builder()
                .claimNumber("CLM-2026-8801")
                .careCase(c)
                .totalBilled(total)
                .paymentStatus(PaymentStatus.AWAITING_SETTLEMENT)
                .submittedAt(submitted)
                .build());
        event(c, patient, "Visit Initiated",
                "Checked in at ABC General Hospital with Fracture / Sprain under ABC Gold Shield. Assigned to Dr. Priya Nair.",
                CaseStatus.CONSULTATION_PENDING, start);
        event(c, doctor, "Consultation Logged",
                "Diagnosis S52.50 (Fracture of Lower End of Radius). Ordered: Orthopedic Cast Immobilization, CBC Blood Panel. Care mode: OPD. Forwarded to billing.",
                CaseStatus.BILLING_PENDING, consulted);
        event(c, billing, "Bill & Claim Submitted",
                "4 bill items totalling " + Money.format(total) + " submitted to ABC Health Insurance as claim CLM-2026-8801.",
                CaseStatus.CLAIM_SUBMITTED, submitted);
    }

    /** CT-2026-1004: SETTLED with BALANCE_DUE of 780 INR (ready for the patient to pay / print the EOB). */
    private void seedCase1004(User patient, User doctor, User billing, User insurer, InsurancePolicy policy, LocalDateTime start) {
        LocalDateTime consulted = start.plusHours(1);
        LocalDateTime submitted = start.plusHours(4);
        LocalDateTime reviewed = start.plusHours(20);
        LocalDateTime settled = start.plusDays(1).plusHours(2);
        CareCase c = careCase("CT-2026-1004", patient, doctor, policy, List.of("Routine Diabetic Check"),
                CareMode.OPD, CaseStatus.SETTLED, start, settled);
        clinicalRecordRepository.save(ClinicalRecord.builder()
                .careCase(c)
                .diagnosisCode("E11.9")
                .diagnosisTitle("Type 2 Diabetes Mellitus")
                .prescribedProcedures(new ArrayList<>(List.of("HbA1c & Lipid Profile")))
                .careMode(CareMode.OPD)
                .medications("Tab. Metformin 500mg BD; Tab. Atorvastatin 10mg HS")
                .doctorNotes("Quarterly diabetic review. Fasting glucose 142 mg/dL. HbA1c and lipid profile ordered to titrate therapy.")
                .medicallyNecessary(true)
                .completedAt(consulted)
                .build());
        billItemRepository.saveAll(List.of(
                decided(c, BillCategory.CONSULTATION, "Specialist Consultation", 800, 800, BillItemStatus.APPROVED, CatalogService.REASON_COVERED_FULL),
                decided(c, BillCategory.LAB_TEST, "HbA1c & Lipid Profile", 1800, 1620, BillItemStatus.PARTIAL, CatalogService.REASON_COPAY_10),
                decided(c, BillCategory.PHARMACY, "Pharmacy & Medical Consumables", 600, 0, BillItemStatus.REJECTED, CatalogService.REASON_NON_MEDICAL)));
        claimRepository.save(Claim.builder()
                .claimNumber("CLM-2026-8802")
                .careCase(c)
                .insurerOfficer(insurer)
                .totalBilled(Money.of(3_200))
                .totalApproved(Money.of(2_420))
                .patientPayable(Money.of(780))
                .paymentStatus(PaymentStatus.BALANCE_DUE)
                .insurerRemarks("Settled per ABC Gold Shield terms. 10% co-pay applied on diagnostics; non-medical consumables excluded.")
                .submittedAt(submitted)
                .settledAt(settled)
                .build());
        event(c, patient, "Visit Initiated",
                "Checked in at ABC General Hospital with Routine Diabetic Check under ABC Gold Shield. Assigned to Dr. Priya Nair.",
                CaseStatus.CONSULTATION_PENDING, start);
        event(c, doctor, "Consultation Logged",
                "Diagnosis E11.9 (Type 2 Diabetes Mellitus). Ordered: HbA1c & Lipid Profile. Care mode: OPD. Forwarded to billing.",
                CaseStatus.BILLING_PENDING, consulted);
        event(c, billing, "Bill & Claim Submitted",
                "3 bill items totalling " + Money.format(Money.of(3_200)) + " submitted to ABC Health Insurance as claim CLM-2026-8802.",
                CaseStatus.CLAIM_SUBMITTED, submitted);
        event(c, insurer, "Insurer Review Started",
                "Claim CLM-2026-8802 picked up for adjudication by Meera Krishnan.",
                CaseStatus.UNDER_REVIEW, reviewed);
        event(c, insurer, "Claim Settled",
                "Insurance approved " + Money.format(Money.of(2_420)) + " of " + Money.format(Money.of(3_200))
                        + ". Patient remaining balance: " + Money.format(Money.of(780)) + ".",
                CaseStatus.SETTLED, settled);
    }

    private User user(String name, String email, String hash, Role role, String phone, String org) {
        return User.builder().fullName(name).email(email).passwordHash(hash).role(role)
                .phone(phone).departmentOrOrg(org).active(true).build();
    }

    private CareCase careCase(String code, User patient, User doctor, InsurancePolicy policy, List<String> tags,
                              CareMode mode, CaseStatus status, LocalDateTime created, LocalDateTime updated) {
        return careCaseRepository.save(CareCase.builder()
                .caseCode(code)
                .patient(patient)
                .doctor(doctor)
                .policy(policy)
                .hospitalName(CatalogService.HOSPITAL_NAME)
                .chiefComplaintTags(new ArrayList<>(tags))
                .careMode(mode)
                .status(status)
                .createdAt(created)
                .updatedAt(updated)
                .build());
    }

    private BillItem bill(CareCase c, BillCategory category, String description, long amount) {
        return BillItem.builder().careCase(c).category(category).description(description)
                .billedAmount(Money.of(amount)).approvedAmount(Money.zero()).itemStatus(BillItemStatus.PENDING).build();
    }

    private BillItem decided(CareCase c, BillCategory category, String description, long billed, long approved,
                             BillItemStatus status, String reason) {
        return BillItem.builder().careCase(c).category(category).description(description)
                .billedAmount(Money.of(billed)).approvedAmount(Money.of(approved))
                .itemStatus(status).decisionReason(reason).build();
    }

    private void event(CareCase c, User actor, String stage, String description, CaseStatus snapshot, LocalDateTime at) {
        timelineEventRepository.save(TimelineEvent.builder()
                .careCase(c)
                .actorName(actor.getFullName())
                .actorRole(actor.getRole().name())
                .stageTitle(stage)
                .description(description)
                .statusSnapshot(snapshot.name())
                .timestamp(at)
                .build());
    }
}
