package com.caretrail.service;

import com.caretrail.config.AuthUser;
import com.caretrail.dto.response.*;
import com.caretrail.entity.*;
import com.caretrail.entity.enums.CaseStatus;
import com.caretrail.entity.enums.PaymentStatus;
import com.caretrail.entity.enums.Role;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/** Converts JPA entities to response DTOs. Entities never leave the service layer. */
@Component
public class CaseMapper {

    public static final String SELF_PAY_PROVIDER = "Self-pay";
    public static final String SELF_PAY_PLAN = "No insurance";

    public UserSummaryDTO toUser(User user) {
        if (user == null) {
            return null;
        }
        return new UserSummaryDTO(user.getId(), user.getFullName(), user.getEmail(), user.getRole(),
                user.getDepartmentOrOrg(), user.getPhone(), specialtyOf(user), user.isMustChangePassword());
    }

    public AdminUserDTO toAdminUser(User user) {
        return new AdminUserDTO(user.getId(), user.getFullName(), user.getEmail(), user.getRole(),
                user.getDepartmentOrOrg(), user.getPhone(), specialtyOf(user), user.getAccountStatus(),
                user.isPasswordResetRequested());
    }

    /** Doctors always have a specialty (older accounts default to General Medicine); other roles have none. */
    private static String specialtyOf(User user) {
        if (user.getRole() != Role.DOCTOR) {
            return null;
        }
        return user.getSpecialty() == null ? CatalogService.DEFAULT_SPECIALTY : user.getSpecialty();
    }

    public PolicyDTO toPolicy(InsurancePolicy p) {
        if (p == null) {
            return null;
        }
        return new PolicyDTO(p.getId(), p.getProviderName(), p.getPolicyNumber(), p.getPlanName(),
                Money.of(p.getCoverageLimit()), Money.of(p.getUtilizedAmount()), Money.of(p.getRemainingCoverage()),
                p.getCopayPercentage(), Money.of(p.getDeductibleRemaining()), p.getValidUntil(),
                p.isActiveOn(LocalDate.now()));
    }

    /** Always returns a DTO; an empty one when the patient has not filled in a profile yet. */
    public PatientProfileDTO toProfile(PatientProfile p) {
        if (p == null) {
            return new PatientProfileDTO(null, null, null, null, null, null, null, null, null, null);
        }
        return new PatientProfileDTO(p.getDateOfBirth(), p.getAge(), p.getGender(), p.getCity(), p.getState(),
                p.getBloodGroup(), p.getAllergies(), p.getEmergencyContactName(), p.getEmergencyContactRelation(),
                p.getEmergencyContactPhone());
    }

    public ClinicalRecordDTO toClinical(ClinicalRecord r) {
        if (r == null) {
            return null;
        }
        return new ClinicalRecordDTO(r.getId(), r.getDiagnosisCode(), r.getDiagnosisTitle(),
                new ArrayList<>(r.getPrescribedProcedures()), r.getCareMode(), r.getMedications(), r.getDoctorNotes(),
                r.isMedicallyNecessary(), r.getCompletedAt());
    }

    public BillItemDTO toBillItem(BillItem item, boolean decided) {
        BillItemDTOFactory factory = new BillItemDTOFactory(item, decided);
        return factory.build();
    }

    public ClaimDTO toClaim(Claim c) {
        if (c == null) {
            return null;
        }
        return new ClaimDTO(c.getId(), c.getClaimNumber(),
                c.getInsurerOfficer() == null ? null : c.getInsurerOfficer().getFullName(),
                Money.of(c.getTotalBilled()), Money.of(c.getTotalApproved()), Money.of(c.getPatientPayable()),
                c.getPaymentStatus(), c.getInsurerRemarks(), c.getSubmittedAt(), c.getSettledAt(), c.getPatientPaidAt());
    }

    public TimelineEventDTO toEvent(TimelineEvent e) {
        return new TimelineEventDTO(e.getId(), e.getActorName(), e.getActorRole(), e.getStageTitle(),
                e.getDescription(), e.getStatusSnapshot(), e.getTimestamp());
    }

    public CareCaseSummaryDTO toSummary(CareCase c, ClinicalRecord record, Claim claim, PatientProfile profile,
                                        AuthUser viewer) {
        InsurancePolicy policy = c.getPolicy();
        User doctor = c.getDoctor();
        return new CareCaseSummaryDTO(
                c.getId(), c.getCaseCode(), c.getHospitalName(),
                c.getPatient().getFullName(),
                profile == null ? null : profile.getAge(),
                profile == null ? null : profile.getGender(),
                profile == null ? null : profile.getCity(),
                doctor == null ? null : doctor.getId(),
                doctor == null ? null : doctor.getFullName(),
                doctor == null ? null : specialtyOf(doctor),
                c.getAppointmentAt(),
                c.isSelfPay(),
                policy == null ? SELF_PAY_PROVIDER : policy.getProviderName(),
                policy == null ? SELF_PAY_PLAN : policy.getPlanName(),
                new ArrayList<>(c.getChiefComplaintTags()), c.getCareMode(), c.getStatus(),
                record == null ? null : record.getDiagnosisCode(),
                record == null ? null : record.getDiagnosisTitle(),
                claim == null ? null : claim.getClaimNumber(),
                claim == null ? null : Money.of(claim.getTotalBilled()),
                claim == null ? null : Money.of(claim.getTotalApproved()),
                claim == null ? null : Money.of(claim.getPatientPayable()),
                claim == null ? null : claim.getPaymentStatus(),
                isAwaitingAction(c, claim, viewer),
                c.getCreatedAt(), c.getUpdatedAt());
    }

    public CareCaseDetailDTO toDetail(CareCase c, PatientProfile profile, ClinicalRecord record, List<BillItem> items,
                                      Claim claim, List<TimelineEvent> events, AuthUser viewer) {
        boolean decided = c.getStatus() == CaseStatus.SETTLED || c.getStatus() == CaseStatus.REJECTED;
        return new CareCaseDetailDTO(
                c.getId(), c.getCaseCode(), c.getHospitalName(),
                new ArrayList<>(c.getChiefComplaintTags()), c.getCareMode(), c.getStatus(),
                c.getVerificationCategory(), c.getActionRequiredNote(), c.getVerificationResponse(),
                isAwaitingAction(c, claim, viewer),
                c.isSelfPay(),
                c.getAppointmentAt(),
                c.getCreatedAt(), c.getUpdatedAt(),
                toUser(c.getPatient()), toProfile(profile), toUser(c.getDoctor()), toPolicy(c.getPolicy()),
                toClinical(record),
                items.stream().map(i -> toBillItem(i, decided)).toList(),
                toClaim(claim),
                events.stream().map(this::toEvent).toList());
    }

    /** Whether the case is currently waiting on this viewer. Drives the notifications list and dashboard numbers. */
    public static boolean isAwaitingAction(CareCase c, Claim claim, AuthUser viewer) {
        CaseStatus status = c.getStatus();
        return switch (viewer.role()) {
            case PATIENT -> status == CaseStatus.ACTION_REQUIRED
                    || (claim != null && claim.getPaymentStatus() == PaymentStatus.BALANCE_DUE
                    && (status == CaseStatus.SETTLED || status == CaseStatus.REJECTED));
            // A consultation waits on the doctor it is assigned to, not on every doctor.
            case DOCTOR -> status == CaseStatus.CONSULTATION_PENDING
                    && (c.getDoctor() == null || c.getDoctor().getId().equals(viewer.id()));
            case BILLING -> status == CaseStatus.BILLING_PENDING || status == CaseStatus.ACTION_REQUIRED;
            case INSURER -> !c.isSelfPay() && (status == CaseStatus.CLAIM_SUBMITTED || status == CaseStatus.UNDER_REVIEW);
            case ADMIN -> false;
        };
    }

    /** Small helper so the patient share is computed once and consistently. */
    private record BillItemDTOFactory(BillItem item, boolean decided) {
        BillItemDTO build() {
            var billed = Money.of(item.getBilledAmount());
            var approved = Money.of(item.getApprovedAmount());
            var patientShare = decided ? billed.subtract(approved) : null;
            return new BillItemDTO(item.getId(), item.getCategory(), item.getDescription(), billed, approved,
                    patientShare, item.getItemStatus(), item.getDecisionReason());
        }
    }
}
