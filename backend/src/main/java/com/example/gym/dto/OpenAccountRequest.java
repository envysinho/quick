package com.example.gym.dto;

import java.time.LocalDate;

import jakarta.validation.constraints.NotNull;

public record OpenAccountRequest(
        @NotNull(message = "El cliente es obligatorio") Long clientId,
        @NotNull(message = "La fecha de pago es obligatoria") LocalDate dueDate) {
}
