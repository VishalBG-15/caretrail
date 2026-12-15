package com.caretrail.repository;

import com.caretrail.entity.TimelineEvent;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface TimelineEventRepository extends JpaRepository<TimelineEvent, Long> {

    List<TimelineEvent> findByCareCaseIdOrderByTimestampAscIdAsc(Long caseId);
}
