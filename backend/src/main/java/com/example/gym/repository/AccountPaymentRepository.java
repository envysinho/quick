package com.example.gym.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.example.gym.entity.AccountPayment;

public interface AccountPaymentRepository extends JpaRepository<AccountPayment, Long> {
    List<AccountPayment> findByAccountIdOrderByCreatedAtDesc(Long accountId);
}
