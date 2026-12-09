package com.example.gym.dto;

import java.time.LocalDate;

import jakarta.validation.constraints.NotNull;

public record UpdateAccountDueDateRequest(
        @NotNull(message = "La fecha de pago es obligatoria") LocalDate dueDate) {
}
