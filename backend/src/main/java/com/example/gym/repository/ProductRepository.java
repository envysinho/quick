package com.example.gym.repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.example.gym.entity.Product;

import jakarta.persistence.LockModeType;

public interface ProductRepository extends JpaRepository<Product, Long> {
    List<Product> findByDeletedAtIsNull();

    long countByDeletedAtIsNull();

    /**
     * Locks the row until the transaction ends. Every change of stock reads the product this way, so two
     * cashiers selling the last unit at the same time take turns: the second one sees the stock the
     * first one left, and gets "Stock insuficiente" instead of making the stock wrong.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Product p WHERE p.id = :id")
    Optional<Product> findByIdForUpdate(@Param("id") Long id);

    /** Products that still existed at some point from `since` on (for monthly inventory). */
    @Query("SELECT p FROM Product p WHERE p.deletedAt IS NULL OR p.deletedAt >= :since")
    List<Product> findExistingSince(@Param("since") Instant since);
}
