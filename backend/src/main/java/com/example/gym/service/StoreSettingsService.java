package com.example.gym.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.gym.dto.StoreSettingsRequest;
import com.example.gym.dto.StoreSettingsResponse;
import com.example.gym.entity.StoreSettings;
import com.example.gym.entity.User;
import com.example.gym.repository.StoreSettingsRepository;

/**
 * Name and RUC of this installation's shop. Until the owner saves them, the values come from the
 * installation settings (APP_STORE_NAME, APP_STORE_RUC). Only the shop owner edits them.
 */
@Service
public class StoreSettingsService {

    private final StoreSettingsRepository repository;
    private final String defaultName;
    private final String defaultRuc;

    public StoreSettingsService(
            StoreSettingsRepository repository,
            @Value("${app.store.name:Quick}") String defaultName,
            @Value("${app.store.ruc:}") String defaultRuc) {
        this.repository = repository;
        this.defaultName = defaultName == null || defaultName.isBlank() ? "Quick" : defaultName.trim();
        this.defaultRuc = defaultRuc == null || defaultRuc.isBlank() ? null : defaultRuc.trim();
    }

    @Transactional(readOnly = true)
    public StoreSettingsResponse get() {
        return repository.findById(StoreSettings.SINGLETON_ID)
                .map(settings -> new StoreSettingsResponse(
                        settings.getName(),
                        settings.getRuc(),
                        settings.getUpdatedBy() == null ? null : settings.getUpdatedBy().getName(),
                        settings.getUpdatedAt()))
                .orElseGet(() -> new StoreSettingsResponse(defaultName, defaultRuc, null, null));
    }

    @Transactional
    public StoreSettingsResponse update(StoreSettingsRequest request, User actor) {
        StoreSettings settings = repository.findById(StoreSettings.SINGLETON_ID).orElseGet(StoreSettings::new);
        settings.setName(request.name().trim());
        String ruc = request.ruc() == null ? null : request.ruc().trim();
        settings.setRuc(ruc == null || ruc.isEmpty() ? null : ruc);
        settings.setUpdatedBy(actor);
        repository.saveAndFlush(settings);
        return get();
    }

    public String name() {
        return get().name();
    }

    public String ruc() {
        return get().ruc();
    }
}
