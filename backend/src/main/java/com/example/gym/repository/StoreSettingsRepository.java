package com.example.gym.repository;

import org.springframework.data.jpa.repository.JpaRepository;

import com.example.gym.entity.StoreSettings;

public interface StoreSettingsRepository extends JpaRepository<StoreSettings, Long> {
}
