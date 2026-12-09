package com.example.gym.controller;

import java.util.List;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.example.gym.dto.AccountChargeRequest;
import com.example.gym.dto.AccountDetailResponse;
import com.example.gym.dto.AccountPaymentRequest;
import com.example.gym.dto.AccountSummaryResponse;
import com.example.gym.dto.OpenAccountRequest;
import com.example.gym.dto.UpdateAccountDueDateRequest;
import com.example.gym.dto.VoidRequest;
import com.example.gym.entity.User;
import com.example.gym.model.AccountStatus;
import com.example.gym.security.UserPrincipal;
import com.example.gym.service.AccountPdfService;
import com.example.gym.service.AccountService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/accounts")
public class AccountController {

    private final AccountService accountService;
    private final AccountPdfService pdfService;

    public AccountController(AccountService accountService, AccountPdfService pdfService) {
        this.accountService = accountService;
        this.pdfService = pdfService;
    }

    @GetMapping
    public List<AccountSummaryResponse> list(
            @RequestParam(required = false) AccountStatus status,
            @RequestParam(required = false) Long clientId) {
        return accountService.list(status, clientId);
    }

    @GetMapping("/{id}")
    public AccountDetailResponse detail(@PathVariable("id") Long id) {
        return accountService.detail(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public AccountSummaryResponse open(@Valid @RequestBody OpenAccountRequest request, Authentication authentication) {
        return accountService.open(request, actor(authentication));
    }

    @PutMapping("/{id}/due-date")
    public AccountSummaryResponse updateDueDate(
            @PathVariable("id") Long id,
            @Valid @RequestBody UpdateAccountDueDateRequest request) {
        return accountService.updateDueDate(id, request.dueDate());
    }

    @PostMapping("/{id}/charges")
    @ResponseStatus(HttpStatus.CREATED)
    public AccountDetailResponse charge(
            @PathVariable("id") Long id,
            @Valid @RequestBody AccountChargeRequest request,
            Authentication authentication) {
        return accountService.charge(id, request, actor(authentication));
    }

    @PostMapping("/{id}/payments")
    @ResponseStatus(HttpStatus.CREATED)
    public AccountDetailResponse pay(
            @PathVariable("id") Long id,
            @Valid @RequestBody AccountPaymentRequest request,
            Authentication authentication) {
        return accountService.pay(id, request, actor(authentication));
    }

    @PostMapping("/{id}/cancel")
    public AccountSummaryResponse cancel(@PathVariable("id") Long id) {
        return accountService.cancel(id);
    }

    /** Annul a charge registered by mistake; the reason is required and the charge stays in the history. */
    @PostMapping("/{id}/charges/{chargeId}/void")
    public AccountDetailResponse voidCharge(
            @PathVariable("id") Long id,
            @PathVariable("chargeId") Long chargeId,
            @Valid @RequestBody VoidRequest request,
            Authentication authentication) {
        return accountService.voidCharge(id, chargeId, request.reason(), actor(authentication));
    }

    /** The WhatsApp reminder was sent (the person tapped it): remembered for "Cobrar hoy". */
    @PostMapping("/{id}/reminded")
    public AccountSummaryResponse reminded(@PathVariable("id") Long id) {
        return accountService.markReminded(id);
    }

    @GetMapping(value = "/{id}/statement.pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> statement(@PathVariable("id") Long id) {
        return pdf(pdfService.statement(id), "estado-de-cuenta-" + id + ".pdf");
    }

    @GetMapping(value = "/{id}/payments/{paymentId}/receipt.pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> receipt(@PathVariable("id") Long id, @PathVariable("paymentId") Long paymentId) {
        return pdf(pdfService.receipt(id, paymentId), "recibo-de-pago-" + paymentId + ".pdf");
    }

    private ResponseEntity<byte[]> pdf(byte[] body, String fileName) {
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + fileName + "\"")
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .body(body);
    }

    private User actor(Authentication authentication) {
        if (authentication != null && authentication.getPrincipal() instanceof UserPrincipal principal) {
            return principal.getUser();
        }
        return null;
    }
}
