package com.caretrail.controller;

import com.caretrail.dto.response.CatalogOptionsDTO;
import com.caretrail.service.CatalogService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/catalog")
@RequiredArgsConstructor
@Tag(name = "Catalog")
public class CatalogController {

    private final CatalogService catalogService;

    @GetMapping("/options")
    @Operation(summary = "All pre-seeded dropdown and chip catalogs")
    public CatalogOptionsDTO options() {
        return catalogService.getOptions();
    }
}
