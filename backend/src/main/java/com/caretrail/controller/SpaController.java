package com.caretrail.controller;

import io.swagger.v3.oas.annotations.Hidden;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * When the built React site is bundled into the jar (hosted deployment), its client-side routes must all
 * return index.html so that a refresh or a shared link to /dashboard or /cases/7 works.
 * In local development the site runs on the Vite dev server instead, and these routes are not used.
 */
@Hidden
@Controller
public class SpaController {

    @GetMapping({"/login", "/dashboard", "/change-password", "/cases/{id:\\d+}"})
    public String index() {
        return "forward:/index.html";
    }
}
