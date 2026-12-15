package com.caretrail.controller;

import com.caretrail.dto.response.UserSummaryDTO;
import com.caretrail.service.AuthService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/staff")
@RequiredArgsConstructor
@Tag(name = "Staff")
public class StaffController {

    private final AuthService authService;

    @GetMapping
    @Operation(summary = "Active doctors, billing staff and insurance agents (the care team)")
    public List<UserSummaryDTO> staff() {
        return authService.listStaff();
    }
}
