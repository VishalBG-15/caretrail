package com.caretrail.entity;

import com.caretrail.entity.enums.BillCategory;
import com.caretrail.entity.enums.BillItemStatus;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;

@Entity
@Table(name = "bill_items")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class BillItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "case_id", nullable = false)
    private CareCase careCase;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private BillCategory category;

    @Column(nullable = false, length = 200)
    private String description;

    @Column(nullable = false, precision = 14, scale = 2)
    private BigDecimal billedAmount;

    @Builder.Default
    @Column(nullable = false, precision = 14, scale = 2)
    private BigDecimal approvedAmount = BigDecimal.ZERO.setScale(2);

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private BillItemStatus itemStatus = BillItemStatus.PENDING;

    @Column(length = 200)
    private String decisionReason;
}
