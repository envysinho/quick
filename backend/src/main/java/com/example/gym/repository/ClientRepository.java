package com.example.gym.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.example.gym.entity.Client;

public interface ClientRepository extends JpaRepository<Client, Long> {
    List<Client> findByDeletedAtIsNull();

    long countByDeletedAtIsNull();

    /** Another live client with this phone (the id is null when creating). */
    boolean existsByPhoneAndDeletedAtIsNullAndIdNot(String phone, Long id);


    long countByCreatedAtGreaterThanEqualAndCreatedAtLessThan(java.time.Instant start, java.time.Instant end);
}
