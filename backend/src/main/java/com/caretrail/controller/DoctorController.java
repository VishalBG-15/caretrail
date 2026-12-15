package com.caretrail.controller;

import com.caretrail.dto.response.DoctorDTO;
import com.caretrail.dto.response.SlotDTO;
import com.caretrail.service.CareCaseService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/doctors")
@RequiredArgsConstructor
@Tag(name = "Doctors & Appointments")
public class DoctorController {

    private final CareCaseService careCaseService;

    @GetMapping
    @Operation(summary = "Active doctors with their specialty")
    public List<DoctorDTO> doctors() {
        return careCaseService.listDoctors();
    }

    @GetMapping("/{id}/slots")
    @Operation(summary = "A doctor's appointment slots on a date (yyyy-MM-dd), marked free or taken")
    public List<SlotDTO> slots(@PathVariable Long id,
                               @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return careCaseService.slotsFor(id, date);
    }
}
