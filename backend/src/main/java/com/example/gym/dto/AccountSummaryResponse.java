package com.example.gym.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

import com.example.gym.entity.Account;
import com.example.gym.model.AccountStatus;

public record AccountSummaryResponse(
        Long id,
        Long clientId,
        String clientName,
        String clientPhone,
        AccountStatus status,
        LocalDate dueDate,
        BigDecimal chargedTotal,
        BigDecimal paidTotal,
        BigDecimal balance,
        boolean overdue,
        long daysUntilDue,
        Instant openedAt,
        Instant closedAt,
        Instant lastReminderAt,
        boolean remindedToday) {

    public static AccountSummaryResponse from(Account account, LocalDate today) {
        var client = account.getClient();
        BigDecimal balance = account.getBalance();
        boolean overdue = account.getStatus() == AccountStatus.OPEN
                && balance.signum() > 0
                && account.getDueDate().isBefore(today);
        return new AccountSummaryResponse(
                account.getId(),
                client.getId(),
                client.getFirstName() + " " + client.getLastName(),
                client.getPhone(),
                account.getStatus(),
                account.getDueDate(),
                account.getChargedTotal(),
                account.getPaidTotal(),
                balance,
                overdue,
                java.time.temporal.ChronoUnit.DAYS.between(today, account.getDueDate()),
                account.getOpenedAt(),
                account.getClosedAt(),
                account.getLastReminderAt(),
                account.getLastReminderAt() != null
                        && account.getLastReminderAt().atZone(java.time.ZoneId.of("America/Lima")).toLocalDate().equals(today));
    }
}
