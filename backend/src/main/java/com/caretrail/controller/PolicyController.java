package com.caretrail.controller;

import com.caretrail.config.AuthUser;
import com.caretrail.dto.request.PolicyRequest;
import com.caretrail.dto.response.PolicyDTO;
import com.caretrail.service.PolicyService;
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
@RequestMapping("/api/policies")
@RequiredArgsConstructor
@Tag(name = "Insurance Policies")
public class PolicyController {

    private final PolicyService policyService;

    @GetMapping("/my")
    @PreAuthorize("hasRole('PATIENT')")
    @Operation(summary = "List the logged-in patient's policies with remaining coverage")
    public List<PolicyDTO> myPolicies(@AuthenticationPrincipal AuthUser user) {
        return policyService.myPolicies(user.id());
    }

    @PostMapping
    @PreAuthorize("hasRole('PATIENT')")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Add an insurance policy for the logged-in patient")
    public PolicyDTO addPolicy(@AuthenticationPrincipal AuthUser user, @Valid @RequestBody PolicyRequest request) {
        return policyService.addPolicy(user.id(), request);
    }
}
