package com.example.gym.controller;

import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.example.gym.dto.StoreSettingsRequest;
import com.example.gym.dto.StoreSettingsResponse;
import com.example.gym.security.UserPrincipal;
import com.example.gym.service.StoreSettingsService;

import jakarta.validation.Valid;

/** GET: everyone signed in (the name shows in the app). PUT: only the shop owner (see SecurityConfig). */
@RestController
@RequestMapping("/api/store")
public class StoreSettingsController {

    private final StoreSettingsService service;

    public StoreSettingsController(StoreSettingsService service) {
        this.service = service;
    }

    @GetMapping
    public StoreSettingsResponse get() {
        return service.get();
    }

    @PutMapping
    public StoreSettingsResponse update(@Valid @RequestBody StoreSettingsRequest request, Authentication authentication) {
        var actor = authentication != null && authentication.getPrincipal() instanceof UserPrincipal principal
                ? principal.getUser()
                : null;
        return service.update(request, actor);
    }
}
