package com.example.gym.controller;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.example.gym.dto.MovementResponse;
import com.example.gym.dto.VoidRequest;
import com.example.gym.dto.ProductSaleRequest;
import com.example.gym.security.UserPrincipal;
import com.example.gym.service.MovementService;
import com.example.gym.service.ProductService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/movements")
public class MovementController {

    private final MovementService movementService;
    private final ProductService productService;

    public MovementController(
            MovementService movementService,
            ProductService productService) {
        this.movementService = movementService;
        this.productService = productService;
    }

    @GetMapping
    public List<MovementResponse> listMovements(
            @RequestParam(defaultValue = "20") int limit,
            Authentication authentication) {
        return movementService.findRecent(limit, authentication);
    }

    @PostMapping("/product-sale")
    @ResponseStatus(HttpStatus.CREATED)
    public MovementResponse sellProduct(@Valid @RequestBody ProductSaleRequest request, Authentication authentication) {
        return MovementResponse.from(productService.sell(request, authenticatedUser(authentication)));
    }

    /** Annul a sale or an account charge. The reason is required; the movement stays in the history. */
    @PostMapping("/{id}/void")
    public MovementResponse voidMovement(
            @PathVariable("id") Long id,
            @Valid @RequestBody VoidRequest request,
            Authentication authentication) {
        return movementService.voidMovement(id, request.reason(), authenticatedUser(authentication));
    }

    private com.example.gym.entity.User authenticatedUser(Authentication authentication) {
        if (authentication != null && authentication.getPrincipal() instanceof UserPrincipal principal) {
            return principal.getUser();
        }
        return null;
    }
}
