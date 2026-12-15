package com.caretrail.entity;

import com.caretrail.entity.enums.CareMode;
import com.caretrail.entity.enums.CaseStatus;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "care_cases")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CareCase {

    public static final String DEFAULT_HOSPITAL = "ABC General Hospital";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 30)
    private String caseCode;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "patient_id", nullable = false)
    private User patient;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "doctor_id")
    private User doctor;

    /** Null when the patient has no insurance for this visit (self-pay). */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "policy_id")
    private InsurancePolicy policy;

    @Builder.Default
    @Column(nullable = false, length = 120)
    private String hospitalName = DEFAULT_HOSPITAL;

    @Builder.Default
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "care_case_complaint_tags", joinColumns = @JoinColumn(name = "case_id"))
    @OrderColumn(name = "tag_order")
    @Column(name = "tag", nullable = false, length = 80)
    private List<String> chiefComplaintTags = new ArrayList<>();

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private CareMode careMode = CareMode.OPD;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private CaseStatus status;

    @Column(length = 160)
    private String verificationCategory;

    @Column(length = 1000)
    private String actionRequiredNote;

    @Column(length = 1000)
    private String verificationResponse;

    /** Booked appointment slot with the doctor; null for a walk-in visit. */
    private LocalDateTime appointmentAt;

    @Column(nullable = false)
    private LocalDateTime createdAt;

    @Column(nullable = false)
    private LocalDateTime updatedAt;

    public boolean isSelfPay() {
        return policy == null;
    }

    @PrePersist
    void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        if (createdAt == null) {
            createdAt = now;
        }
        if (updatedAt == null) {
            updatedAt = createdAt;
        }
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = LocalDateTime.now();
    }
}
