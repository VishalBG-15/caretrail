package com.caretrail.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "insurance_policies")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class InsurancePolicy {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "patient_id", nullable = false)
    private User patient;

    @Column(nullable = false, length = 120)
    private String providerName;

    @Column(nullable = false, unique = true, length = 60)
    private String policyNumber;

    @Column(nullable = false, length = 120)
    private String planName;

    @Column(nullable = false, precision = 14, scale = 2)
    private BigDecimal coverageLimit;

    @Builder.Default
    @Column(nullable = false, precision = 14, scale = 2)
    private BigDecimal utilizedAmount = BigDecimal.ZERO.setScale(2);

    @Column(nullable = false)
    private Integer copayPercentage;

    @Builder.Default
    @Column(nullable = false, precision = 14, scale = 2)
    private BigDecimal deductibleRemaining = BigDecimal.ZERO.setScale(2);

    @Column(nullable = false)
    private LocalDate validUntil;

    /** Coverage still available on this policy (never negative). */
    public BigDecimal getRemainingCoverage() {
        BigDecimal remaining = coverageLimit.subtract(utilizedAmount);
        return remaining.signum() < 0 ? BigDecimal.ZERO.setScale(2) : remaining;
    }

    public boolean isActiveOn(LocalDate date) {
        return validUntil != null && !validUntil.isBefore(date);
    }
}
