package com.example.gym.dto;

import java.math.BigDecimal;
import java.time.Instant;

import com.example.gym.entity.AccountCharge;

public record AccountChargeResponse(
        Long id,
        String productName,
        int quantity,
        BigDecimal unitPrice,
        BigDecimal amount,
        String createdByName,
        Instant createdAt,
        boolean voided,
        String voidReason,
        String voidedByName,
        Instant voidedAt) {

    public static AccountChargeResponse from(AccountCharge charge) {
        return new AccountChargeResponse(
                charge.getId(),
                charge.getProductName(),
                charge.getQuantity(),
                charge.getUnitPrice(),
                charge.getAmount(),
                charge.getCreatedBy() == null ? null : charge.getCreatedBy().getName(),
                charge.getCreatedAt(),
                charge.isVoided(),
                charge.getVoidReason(),
                charge.getVoidedBy() == null ? null : charge.getVoidedBy().getName(),
                charge.getVoidedAt());
    }
}
