package com.caretrail.dto.response;

import java.time.LocalDateTime;

public record TimelineEventDTO(
        Long id,
        String actorName,
        String actorRole,
        String stageTitle,
        String description,
        String statusSnapshot,
        LocalDateTime timestamp
) {
}
