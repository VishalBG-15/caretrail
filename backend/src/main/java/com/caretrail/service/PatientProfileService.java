package com.caretrail.service;

import com.caretrail.dto.request.PatientProfileRequest;
import com.caretrail.dto.response.PatientProfileDTO;
import com.caretrail.entity.PatientProfile;
import com.caretrail.entity.User;
import com.caretrail.exception.BusinessValidationException;
import com.caretrail.exception.ResourceNotFoundException;
import com.caretrail.repository.PatientProfileRepository;
import com.caretrail.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
public class PatientProfileService {

    private final PatientProfileRepository profileRepository;
    private final UserRepository userRepository;
    private final CatalogService catalogService;
    private final CaseMapper mapper;

    @Transactional(readOnly = true)
    public PatientProfileDTO myProfile(Long userId) {
        return profileRepository.findByUserId(userId).map(mapper::toProfile)
                .orElseGet(() -> mapper.toProfile(null));
    }

    @Transactional
    public PatientProfileDTO updateMyProfile(Long userId, PatientProfileRequest request) {
        User user = userRepository.findById(userId).orElseThrow(() -> ResourceNotFoundException.of("User", userId));
        return mapper.toProfile(saveFor(user, request));
    }

    /** Creates or updates the profile for {@code user}. */
    @Transactional
    public PatientProfile saveFor(User user, PatientProfileRequest request) {
        String bloodGroup = trimToNull(request.bloodGroup());
        if (bloodGroup != null && !catalogService.isBloodGroup(bloodGroup)) {
            throw new BusinessValidationException("Unknown blood group: " + bloodGroup);
        }
        PatientProfile profile = profileRepository.findByUserId(user.getId())
                .orElseGet(() -> PatientProfile.builder().user(user).build());
        profile.setDateOfBirth(request.dateOfBirth());
        profile.setGender(request.gender());
        profile.setCity(trimToNull(request.city()));
        profile.setState(trimToNull(request.state()));
        profile.setBloodGroup(bloodGroup);
        profile.setAllergies(trimToNull(request.allergies()));
        profile.setEmergencyContactName(trimToNull(request.emergencyContactName()));
        profile.setEmergencyContactRelation(trimToNull(request.emergencyContactRelation()));
        profile.setEmergencyContactPhone(trimToNull(request.emergencyContactPhone()));
        log.info("Profile saved for patient {}", user.getEmail());
        return profileRepository.save(profile);
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
