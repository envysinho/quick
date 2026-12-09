package com.example.gym.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record StoreSettingsRequest(
        @NotBlank(message = "El nombre de la tienda es obligatorio")
        @Size(max = 80, message = "El nombre puede tener hasta 80 caracteres")
        String name,
        @Pattern(regexp = "^$|^\\d{11}$", message = "El RUC debe tener 11 dígitos")
        String ruc) {
}
