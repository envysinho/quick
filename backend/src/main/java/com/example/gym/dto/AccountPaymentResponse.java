package com.example.gym.dto;

import java.math.BigDecimal;
import java.time.Instant;

import com.example.gym.entity.AccountPayment;
import com.example.gym.model.PaymentMethod;

public record AccountPaymentResponse(
        Long id,
        BigDecimal amount,
        PaymentMethod paymentMethod,
        BigDecimal yapeAmount,
        BigDecimal cashAmount,
        String createdByName,
        Instant createdAt,
        BigDecimal balanceAfter) {

    public static AccountPaymentResponse from(AccountPayment payment) {
        return new AccountPaymentResponse(
                payment.getId(),
                payment.getAmount(),
                payment.getPaymentMethod(),
                payment.getYapeAmount(),
                payment.getCashAmount(),
                payment.getCreatedBy() == null ? null : payment.getCreatedBy().getName(),
                payment.getCreatedAt(),
                payment.getBalanceAfter());
    }
}
