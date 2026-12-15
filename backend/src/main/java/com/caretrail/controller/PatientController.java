package com.caretrail.controller;

import com.caretrail.config.AuthUser;
import com.caretrail.dto.request.PatientProfileRequest;
import com.caretrail.dto.response.PatientProfileDTO;
import com.caretrail.service.PatientProfileService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/patients/me/profile")
@RequiredArgsConstructor
@Tag(name = "Patient Profile")
public class PatientController {

    private final PatientProfileService profileService;

    @GetMapping
    @PreAuthorize("hasRole('PATIENT')")
    @Operation(summary = "The logged-in patient's personal and medical details")
    public PatientProfileDTO myProfile(@AuthenticationPrincipal AuthUser user) {
        return profileService.myProfile(user.id());
    }

    @PutMapping
    @PreAuthorize("hasRole('PATIENT')")
    @Operation(summary = "Create or update the logged-in patient's profile")
    public PatientProfileDTO update(@AuthenticationPrincipal AuthUser user, @Valid @RequestBody PatientProfileRequest request) {
        return profileService.updateMyProfile(user.id(), request);
    }
}
