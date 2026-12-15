package com.caretrail.entity;

import com.caretrail.entity.enums.PaymentStatus;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "claims")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Claim {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 30)
    private String claimNumber;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "case_id", nullable = false, unique = true)
    private CareCase careCase;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "insurer_officer_id")
    private User insurerOfficer;

    @Column(nullable = false, precision = 14, scale = 2)
    private BigDecimal totalBilled;

    @Builder.Default
    @Column(nullable = false, precision = 14, scale = 2)
    private BigDecimal totalApproved = BigDecimal.ZERO.setScale(2);

    @Builder.Default
    @Column(nullable = false, precision = 14, scale = 2)
    private BigDecimal patientPayable = BigDecimal.ZERO.setScale(2);

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private PaymentStatus paymentStatus = PaymentStatus.AWAITING_SETTLEMENT;

    @Column(length = 2000)
    private String insurerRemarks;

    @Column(nullable = false)
    private LocalDateTime submittedAt;

    private LocalDateTime settledAt;

    private LocalDateTime patientPaidAt;
}
