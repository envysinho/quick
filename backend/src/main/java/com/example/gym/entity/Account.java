package com.example.gym.entity;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

import org.hibernate.annotations.CreationTimestamp;

import com.example.gym.model.AccountStatus;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/**
 * A customer's tab: products taken now and paid later. A client has at most one OPEN account;
 * it closes by itself when the balance reaches zero. The balance is charged_total - paid_total.
 */
@Entity
@Table(
        name = "accounts",
        indexes = {
        @Index(name = "idx_accounts_client", columnList = "client_id"),
        @Index(name = "idx_accounts_status_due", columnList = "status, due_date")
        })
public class Account {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "client_id", nullable = false)
    private Client client;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private AccountStatus status = AccountStatus.OPEN;

    @Column(name = "due_date", nullable = false)
    private LocalDate dueDate;

    @Column(name = "charged_total", nullable = false, precision = 10, scale = 2)
    private BigDecimal chargedTotal = BigDecimal.ZERO;

    @Column(name = "paid_total", nullable = false, precision = 10, scale = 2)
    private BigDecimal paidTotal = BigDecimal.ZERO;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by_user_id")
    private User createdBy;

    @CreationTimestamp
    @Column(name = "opened_at", nullable = false, updatable = false)
    private Instant openedAt;

    @Column(name = "closed_at")
    private Instant closedAt;

    // Last time someone sent the WhatsApp payment reminder, so "Cobrar hoy" shows who is still pending.
    @Column(name = "last_reminder_at")
    private Instant lastReminderAt;

    public BigDecimal getBalance() {
        return chargedTotal.subtract(paidTotal);
    }

    public Long getId() { return id; }
    public Client getClient() { return client; }
    public void setClient(Client client) { this.client = client; }
    public AccountStatus getStatus() { return status; }
    public void setStatus(AccountStatus status) { this.status = status; }
    public LocalDate getDueDate() { return dueDate; }
    public void setDueDate(LocalDate dueDate) { this.dueDate = dueDate; }
    public BigDecimal getChargedTotal() { return chargedTotal; }
    public void setChargedTotal(BigDecimal chargedTotal) { this.chargedTotal = chargedTotal; }
    public BigDecimal getPaidTotal() { return paidTotal; }
    public void setPaidTotal(BigDecimal paidTotal) { this.paidTotal = paidTotal; }
    public User getCreatedBy() { return createdBy; }
    public void setCreatedBy(User createdBy) { this.createdBy = createdBy; }
    public Instant getOpenedAt() { return openedAt; }
    public Instant getClosedAt() { return closedAt; }
    public void setClosedAt(Instant closedAt) { this.closedAt = closedAt; }

    public Instant getLastReminderAt() { return lastReminderAt; }
    public void setLastReminderAt(Instant lastReminderAt) { this.lastReminderAt = lastReminderAt; }
}
