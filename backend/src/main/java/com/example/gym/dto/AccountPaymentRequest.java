package com.example.gym.dto;

import java.math.BigDecimal;

import com.example.gym.model.PaymentMethod;

import jakarta.validation.constraints.NotNull;

public record AccountPaymentRequest(
        @NotNull(message = "El monto es obligatorio") BigDecimal amount,
        @NotNull(message = "El método de pago es obligatorio") PaymentMethod paymentMethod,
        BigDecimal yapeAmount,
        BigDecimal cashAmount) {
}
