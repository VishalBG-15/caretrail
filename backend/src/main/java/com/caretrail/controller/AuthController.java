package com.caretrail.controller;

import com.caretrail.config.AuthUser;
import com.caretrail.dto.request.ChangePasswordRequest;
import com.caretrail.dto.request.ForgotPasswordRequest;
import com.caretrail.dto.request.LoginRequest;
import com.caretrail.dto.request.RegisterRequest;
import com.caretrail.dto.response.AuthResponse;
import com.caretrail.dto.response.MessageDTO;
import com.caretrail.dto.response.UserSummaryDTO;
import com.caretrail.service.AuthService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
@Tag(name = "Auth")
public class AuthController {

    private final AuthService authService;

    @PostMapping("/login")
    @Operation(summary = "Log in with email + password and receive a JWT")
    public AuthResponse login(@Valid @RequestBody LoginRequest request) {
        return authService.login(request);
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Register a PATIENT (token returned), or DOCTOR / BILLING / INSURER (no token: waits for admin approval)")
    public AuthResponse register(@Valid @RequestBody RegisterRequest request) {
        return authService.register(request);
    }

    @PostMapping("/forgot-password")
    @Operation(summary = "Ask the admin to reset the password of this email's account")
    public MessageDTO forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        return authService.forgotPassword(request);
    }

    @PostMapping("/change-password")
    @Operation(summary = "Change the logged-in user's password (needs the current password)")
    public MessageDTO changePassword(@AuthenticationPrincipal AuthUser user, @Valid @RequestBody ChangePasswordRequest request) {
        return authService.changePassword(user.id(), request);
    }

    @GetMapping("/me")
    @Operation(summary = "Current user profile")
    public UserSummaryDTO me(@AuthenticationPrincipal AuthUser user) {
        return authService.me(user.id());
    }
}
