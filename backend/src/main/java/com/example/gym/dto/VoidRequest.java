package com.example.gym.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Why a sale or a charge is annulled. Required: an annulment without a reason is not accepted. */
public record VoidRequest(
        @NotBlank(message = "Escribe el motivo de la anulación")
        @Size(min = 3, max = 300, message = "El motivo debe tener entre 3 y 300 caracteres")
        String reason) {
}
