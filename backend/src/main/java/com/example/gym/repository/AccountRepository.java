package com.example.gym.repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.example.gym.entity.Account;
import com.example.gym.model.AccountStatus;

import jakarta.persistence.LockModeType;

public interface AccountRepository extends JpaRepository<Account, Long> {

    Optional<Account> findFirstByClientIdAndStatus(Long clientId, AccountStatus status);

    List<Account> findByClientIdOrderByOpenedAtDesc(Long clientId);

    List<Account> findByStatusOrderByDueDateAsc(AccountStatus status);

    long countByStatus(AccountStatus status);

    /** Locks the row so two cashiers can't charge or pay the same account at once. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT a FROM Account a WHERE a.id = :id")
    Optional<Account> findByIdForUpdate(@Param("id") Long id);

    @Query("SELECT a FROM Account a WHERE a.status = :status AND a.dueDate >= :from AND a.dueDate <= :to ORDER BY a.dueDate ASC")
    List<Account> findDueBetween(
            @Param("status") AccountStatus status,
            @Param("from") LocalDate from,
            @Param("to") LocalDate to);

    @Query("SELECT COALESCE(SUM(a.chargedTotal - a.paidTotal), 0) FROM Account a WHERE a.status = :status")
    java.math.BigDecimal sumBalanceByStatus(@Param("status") AccountStatus status);
}
