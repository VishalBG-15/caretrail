package com.caretrail.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/**
 * Immutable audit-trail entry. Every column is {@code updatable = false}; events are only ever inserted.
 */
@Entity
@Table(name = "timeline_events")
@Getter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class TimelineEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "case_id", nullable = false, updatable = false)
    private CareCase careCase;

    @Column(nullable = false, updatable = false, length = 120)
    private String actorName;

    @Column(nullable = false, updatable = false, length = 20)
    private String actorRole;

    @Column(nullable = false, updatable = false, length = 120)
    private String stageTitle;

    @Column(nullable = false, updatable = false, length = 1000)
    private String description;

    @Column(nullable = false, updatable = false, length = 30)
    private String statusSnapshot;

    @Column(nullable = false, updatable = false)
    private LocalDateTime timestamp;
}
