package com.example.gym.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.example.gym.entity.AccountCharge;

public interface AccountChargeRepository extends JpaRepository<AccountCharge, Long> {
    List<AccountCharge> findByAccountIdOrderByCreatedAtDesc(Long accountId);
}
