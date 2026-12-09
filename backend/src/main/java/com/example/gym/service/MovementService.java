package com.example.gym.service;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.example.gym.dto.MovementResponse;
import com.example.gym.entity.Movement;
import com.example.gym.entity.User;
import com.example.gym.model.Role;
import com.example.gym.repository.MovementRepository;
import com.example.gym.repository.ProductRepository;
import com.example.gym.security.UserPrincipal;

@Service
public class MovementService {

    // The business day closes in Lima: only movements registered today can be removed.
    private static final ZoneId BUSINESS_ZONE = ZoneId.of("America/Lima");

    private final MovementRepository movementRepository;
    private final ProductRepository productRepository;
    private final InventoryService inventoryService;
    private final AccountService accountService;

    public MovementService(
            MovementRepository movementRepository,
            ProductRepository productRepository,
            InventoryService inventoryService,
            AccountService accountService) {
        this.movementRepository = movementRepository;
        this.productRepository = productRepository;
        this.inventoryService = inventoryService;
        this.accountService = accountService;
    }

    @Transactional(readOnly = true)
    public List<MovementResponse> findRecent(int limit, Authentication authentication) {
        int safeLimit = Math.min(Math.max(limit, 1), 50);
        var movements = isUser(authentication)
                ? movementRepository.findTop20ByCreatedByIdOrderByCreatedAtDesc(authenticatedUserId(authentication))
                : movementRepository.findTop20ByOrderByCreatedAtDesc();

        return movements.stream()
                .limit(safeLimit)
                .map(MovementResponse::from)
                .toList();
    }

    /**
     * Annuls a sale or an account charge, with a required reason. Nothing is deleted: the movement
     * stays in the history crossed out (who, when, why) and is left out of every total.
     *  - Cash sale: only the same day (earlier days are closed in the cash register); units go back to stock.
     *  - Account charge: handled by the account (stock back, debt lowered), while the account is open.
     *  - Account payment: not annulled here (it would mean giving money back).
     */
    @Transactional
    public MovementResponse voidMovement(Long id, String reason, User actor) {
        Movement movement = movementRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Movimiento no encontrado"));
        if (movement.isVoided()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Este movimiento ya fue anulado");
        }

        switch (movement.getType()) {
            case ACCOUNT_SALE -> {
                Long accountId = accountService.accountIdOfCharge(movement.getReferenceId());
                accountService.voidCharge(accountId, movement.getReferenceId(), reason, actor);
                return MovementResponse.from(movementRepository.findById(id).orElseThrow());
            }
            case ACCOUNT_PAYMENT -> throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Los pagos de cuentas no se anulan: ya entraron a caja. Si fue un error, corrígelo con el cliente.");
            case PRODUCT_SALE -> {
                LocalDate movementDay = movement.getCreatedAt().atZone(BUSINESS_ZONE).toLocalDate();
                if (!movementDay.equals(LocalDate.now(BUSINESS_ZONE))) {
                    throw new ResponseStatusException(
                            HttpStatus.CONFLICT,
                            "Solo se pueden anular ventas del día de hoy. Los días anteriores ya están cerrados en caja.");
                }
                if (movement.getReferenceId() != null) {
                    productRepository.findById(movement.getReferenceId())
                            .ifPresent(product -> {
                                product.setStock(product.getStock() + movement.getQuantity());
                                productRepository.save(product);
                                inventoryService.recordSaleReversal(product, movement.getQuantity());
                            });
                }
                movement.setVoidedAt(java.time.Instant.now());
                movement.setVoidReason(reason.trim());
                movement.setVoidedBy(actor);
                return MovementResponse.from(movementRepository.save(movement));
            }
            default -> throw new ResponseStatusException(HttpStatus.CONFLICT, "Este movimiento no se puede anular");
        }
    }

    private boolean isUser(Authentication authentication) {
        return authentication != null
                && authentication.getPrincipal() instanceof UserPrincipal principal
                && principal.getUser().getRole() == Role.USER;
    }

    private Long authenticatedUserId(Authentication authentication) {
        return ((UserPrincipal) authentication.getPrincipal()).getUser().getId();
    }
}
