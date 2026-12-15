package com.caretrail.controller;

import com.caretrail.config.AuthUser;
import com.caretrail.dto.request.SettleRequest;
import com.caretrail.dto.request.VerificationRequest;
import com.caretrail.dto.request.VerificationResponseRequest;
import com.caretrail.dto.response.AutoCheckResultDTO;
import com.caretrail.dto.response.CareCaseDetailDTO;
import com.caretrail.service.CareCaseService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/claims/{caseId}")
@RequiredArgsConstructor
@Tag(name = "Claims")
public class ClaimController {

    private final CareCaseService careCaseService;

    @PostMapping("/request-verification")
    @PreAuthorize("hasRole('INSURER')")
    @Operation(summary = "Raise a structured verification request (-> ACTION_REQUIRED)")
    public CareCaseDetailDTO requestVerification(@PathVariable Long caseId, @Valid @RequestBody VerificationRequest request,
                                                 @AuthenticationPrincipal AuthUser user) {
        return careCaseService.requestVerification(caseId, request, user);
    }

    @PostMapping("/submit-verification")
    @PreAuthorize("hasAnyRole('PATIENT', 'BILLING')")
    @Operation(summary = "Answer a verification request (-> UNDER_REVIEW)")
    public CareCaseDetailDTO submitVerification(@PathVariable Long caseId, @Valid @RequestBody VerificationResponseRequest request,
                                                @AuthenticationPrincipal AuthUser user) {
        return careCaseService.submitVerification(caseId, request, user);
    }

    @PostMapping("/auto-check")
    @PreAuthorize("hasRole('INSURER')")
    @Operation(summary = "Suggest per-item adjudication from policy rules (does not settle)")
    public AutoCheckResultDTO autoCheck(@PathVariable Long caseId, @AuthenticationPrincipal AuthUser user) {
        return careCaseService.autoCheck(caseId, user);
    }

    @PostMapping("/settle")
    @PreAuthorize("hasRole('INSURER')")
    @Operation(summary = "Apply item decisions, compute payout and settle (-> SETTLED / REJECTED)")
    public CareCaseDetailDTO settle(@PathVariable Long caseId, @Valid @RequestBody SettleRequest request,
                                    @AuthenticationPrincipal AuthUser user) {
        return careCaseService.settle(caseId, request, user);
    }

    @PostMapping("/pay-balance")
    @PreAuthorize("hasRole('PATIENT')")
    @Operation(summary = "Patient pays the remaining out-of-pocket balance")
    public CareCaseDetailDTO payBalance(@PathVariable Long caseId, @AuthenticationPrincipal AuthUser user) {
        return careCaseService.payBalance(caseId, user);
    }
}
