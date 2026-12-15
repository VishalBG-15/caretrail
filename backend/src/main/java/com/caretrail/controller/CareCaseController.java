package com.caretrail.controller;

import com.caretrail.config.AuthUser;
import com.caretrail.dto.request.BillingRequest;
import com.caretrail.dto.request.ChangePolicyRequest;
import com.caretrail.dto.request.ConsultationRequest;
import com.caretrail.dto.request.CreateCaseRequest;
import com.caretrail.dto.response.CareCaseDetailDTO;
import com.caretrail.dto.response.CareCaseSummaryDTO;
import com.caretrail.service.CareCaseService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/cases")
@RequiredArgsConstructor
@Tag(name = "Care Cases")
public class CareCaseController {

    private final CareCaseService careCaseService;

    @GetMapping
    @Operation(summary = "Role-filtered case list (patients see their own; staff see all hospital cases)")
    public List<CareCaseSummaryDTO> list(@AuthenticationPrincipal AuthUser user) {
        return careCaseService.listCases(user);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Full case detail with clinical record, bill, claim and timeline")
    public CareCaseDetailDTO get(@PathVariable Long id, @AuthenticationPrincipal AuthUser user) {
        return careCaseService.getCase(id, user);
    }

    @PostMapping
    @PreAuthorize("hasRole('PATIENT')")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Start a new care visit at ABC General Hospital")
    public CareCaseDetailDTO create(@Valid @RequestBody CreateCaseRequest request, @AuthenticationPrincipal AuthUser user) {
        return careCaseService.createCase(request, user);
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasRole('PATIENT')")
    @Operation(summary = "Cancel the appointment before the consultation (requires CONSULTATION_PENDING)")
    public CareCaseDetailDTO cancel(@PathVariable Long id, @AuthenticationPrincipal AuthUser user) {
        return careCaseService.cancelCase(id, user);
    }

    @PutMapping("/{id}/policy")
    @PreAuthorize("hasRole('PATIENT')")
    @Operation(summary = "Attach an insurance policy to the visit, or pass policyId null for self-pay (before billing only)")
    public CareCaseDetailDTO changePolicy(@PathVariable Long id, @RequestBody ChangePolicyRequest request,
                                          @AuthenticationPrincipal AuthUser user) {
        return careCaseService.changePolicy(id, request, user);
    }

    @PutMapping("/{id}/consultation")
    @PreAuthorize("hasRole('DOCTOR')")
    @Operation(summary = "Lock the clinical record and forward to billing (requires CONSULTATION_PENDING)")
    public CareCaseDetailDTO consultation(@PathVariable Long id, @Valid @RequestBody ConsultationRequest request,
                                          @AuthenticationPrincipal AuthUser user) {
        return careCaseService.recordConsultation(id, request, user);
    }

    @PostMapping("/{id}/billing")
    @PreAuthorize("hasRole('BILLING')")
    @Operation(summary = "Submit the itemised bill and create the insurance claim (requires BILLING_PENDING)")
    public CareCaseDetailDTO billing(@PathVariable Long id, @Valid @RequestBody BillingRequest request,
                                     @AuthenticationPrincipal AuthUser user) {
        return careCaseService.submitBilling(id, request, user);
    }
}
