package com.example.gym.dto;

import java.time.Instant;

import com.example.gym.entity.Client;

/** openAccount is null when the client has no open account ("sin cuenta"). */
public record ClientResponse(
        Long id,
        String firstName,
        String lastName,
        String phone,
        String documentId,
        boolean active,
        AccountSummaryResponse openAccount,
        String createdByName,
        Instant createdAt) {

    public static ClientResponse from(Client client, AccountSummaryResponse openAccount) {
        return new ClientResponse(
                client.getId(),
                client.getFirstName(),
                client.getLastName(),
                client.getPhone(),
                client.getDocumentId(),
                client.isActive(),
                openAccount,
                client.getCreatedBy() == null ? null : client.getCreatedBy().getName(),
                client.getCreatedAt());
    }
}
