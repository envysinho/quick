package com.example.gym.dto;

import java.time.Instant;

public record StoreSettingsResponse(String name, String ruc, String updatedByName, Instant updatedAt) {
}
