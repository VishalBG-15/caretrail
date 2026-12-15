package com.caretrail.controller;

import com.caretrail.config.AuthUser;
import com.caretrail.dto.response.AdminUserDTO;
import com.caretrail.dto.response.TemporaryPasswordDTO;
import com.caretrail.service.AdminService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin/users")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Admin")
public class AdminController {

    private final AdminService adminService;

    @GetMapping
    @Operation(summary = "All users with their account status")
    public List<AdminUserDTO> list() {
        return adminService.listUsers();
    }

    @PostMapping("/{id}/approve")
    @Operation(summary = "Approve a staff sign-up so the person can log in")
    public AdminUserDTO approve(@PathVariable Long id, @AuthenticationPrincipal AuthUser admin) {
        return adminService.approve(id, admin);
    }

    @PostMapping("/{id}/deactivate")
    @Operation(summary = "Deactivate an account (also used to reject a sign-up)")
    public AdminUserDTO deactivate(@PathVariable Long id, @AuthenticationPrincipal AuthUser admin) {
        return adminService.deactivate(id, admin);
    }

    @PostMapping("/{id}/activate")
    @Operation(summary = "Re-activate a deactivated account")
    public AdminUserDTO activate(@PathVariable Long id, @AuthenticationPrincipal AuthUser admin) {
        return adminService.activate(id, admin);
    }

    @PostMapping("/{id}/reset-password")
    @Operation(summary = "Issue a temporary password; the user must change it after logging in")
    public TemporaryPasswordDTO resetPassword(@PathVariable Long id, @AuthenticationPrincipal AuthUser admin) {
        return adminService.resetPassword(id, admin);
    }
}
