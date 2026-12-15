package com.caretrail.entity;

import com.caretrail.entity.enums.CareMode;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "clinical_records")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ClinicalRecord {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "case_id", nullable = false, unique = true)
    private CareCase careCase;

    @Column(nullable = false, length = 20)
    private String diagnosisCode;

    @Column(nullable = false, length = 160)
    private String diagnosisTitle;

    @Builder.Default
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "clinical_record_procedures", joinColumns = @JoinColumn(name = "clinical_record_id"))
    @OrderColumn(name = "procedure_order")
    @Column(name = "procedure_name", nullable = false, length = 120)
    private List<String> prescribedProcedures = new ArrayList<>();

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private CareMode careMode;

    @Column(length = 2000)
    private String medications;

    @Column(length = 4000)
    private String doctorNotes;

    @Column(nullable = false)
    private boolean medicallyNecessary;

    @Column(nullable = false)
    private LocalDateTime completedAt;
}
