package com.caretrail.dto.response;

import java.util.List;

public record CatalogOptionsDTO(
        String hospitalName,
        List<String> symptomTags,
        List<DiagnosisOptionDTO> diagnoses,
        List<String> procedures,
        List<TariffItemDTO> tariffItems,
        List<String> adjudicationReasons,
        List<String> verificationCategories,
        List<String> bloodGroups,
        List<String> specialties,
        List<String> appointmentSlots,
        int maxBookingDaysAhead
) {
}
