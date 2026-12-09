package com.example.gym.service;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.example.gym.dto.AccountChargeRequest;
import com.example.gym.dto.AccountChargeResponse;
import com.example.gym.dto.AccountDetailResponse;
import com.example.gym.dto.AccountPaymentRequest;
import com.example.gym.dto.AccountPaymentResponse;
import com.example.gym.dto.AccountSummaryResponse;
import com.example.gym.dto.OpenAccountRequest;
import com.example.gym.entity.Account;
import com.example.gym.entity.AccountCharge;
import com.example.gym.entity.AccountPayment;
import com.example.gym.entity.Client;
import com.example.gym.entity.Movement;
import com.example.gym.entity.Product;
import com.example.gym.entity.User;
import com.example.gym.model.AccountStatus;
import com.example.gym.model.MovementType;
import com.example.gym.model.PaymentMethod;
import com.example.gym.repository.AccountChargeRepository;
import com.example.gym.repository.AccountPaymentRepository;
import com.example.gym.repository.AccountRepository;
import com.example.gym.repository.MovementRepository;
import com.example.gym.repository.ProductRepository;

/**
 * Customer accounts (credit tabs).
 *
 * Money rules: a charge is a SALE (stock leaves, value is sold) but NOT cash received; only a
 * payment is a collection. Charges are ACCOUNT_SALE movements without a payment method, so they
 * never count as cash or Yape; payments are ACCOUNT_PAYMENT movements that carry the method.
 */
@Service
public class AccountService {

    // The business day is Lima's, same as movements and the cash register.
    private static final ZoneId BUSINESS_ZONE = ZoneId.of("America/Lima");

    private final AccountRepository accountRepository;
    private final AccountChargeRepository chargeRepository;
    private final AccountPaymentRepository paymentRepository;
    private final ProductRepository productRepository;
    private final MovementRepository movementRepository;
    private final ClientService clientService;
    private final InventoryService inventoryService;

    public AccountService(
            AccountRepository accountRepository,
            AccountChargeRepository chargeRepository,
            AccountPaymentRepository paymentRepository,
            ProductRepository productRepository,
            MovementRepository movementRepository,
            ClientService clientService,
            InventoryService inventoryService) {
        this.accountRepository = accountRepository;
        this.chargeRepository = chargeRepository;
        this.paymentRepository = paymentRepository;
        this.productRepository = productRepository;
        this.movementRepository = movementRepository;
        this.clientService = clientService;
        this.inventoryService = inventoryService;
    }

    public static LocalDate today() {
        return LocalDate.now(BUSINESS_ZONE);
    }

    @Transactional(readOnly = true)
    public List<AccountSummaryResponse> list(AccountStatus status, Long clientId) {
        LocalDate today = today();
        List<Account> accounts;
        if (clientId != null) {
            accounts = accountRepository.findByClientIdOrderByOpenedAtDesc(clientId);
        } else {
            accounts = accountRepository.findByStatusOrderByDueDateAsc(status == null ? AccountStatus.OPEN : status);
        }
        return accounts.stream()
                .filter(account -> status == null || account.getStatus() == status)
                .map(account -> AccountSummaryResponse.from(account, today))
                .toList();
    }

    @Transactional(readOnly = true)
    public AccountDetailResponse detail(Long id) {
        Account account = getOrThrow(id);
        return new AccountDetailResponse(
                AccountSummaryResponse.from(account, today()),
                chargeRepository.findByAccountIdOrderByCreatedAtDesc(id).stream()
                        .map(AccountChargeResponse::from).toList(),
                paymentRepository.findByAccountIdOrderByCreatedAtDesc(id).stream()
                        .map(AccountPaymentResponse::from).toList());
    }

    @Transactional
    public AccountSummaryResponse open(OpenAccountRequest request, User actor) {
        Client client = clientService.getClientOrThrow(request.clientId());
        if (accountRepository.findFirstByClientIdAndStatus(client.getId(), AccountStatus.OPEN).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "El cliente ya tiene una cuenta abierta");
        }
        requireFutureOrToday(request.dueDate());

        Account account = new Account();
        account.setClient(client);
        account.setDueDate(request.dueDate());
        account.setCreatedBy(actor);
        try {
            // Flushed here so the database's "one open account per client" rule answers now, not at commit.
            return AccountSummaryResponse.from(accountRepository.saveAndFlush(account), today());
        } catch (DataIntegrityViolationException ex) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "El cliente ya tiene una cuenta abierta");
        }
    }

    @Transactional
    public AccountSummaryResponse updateDueDate(Long id, LocalDate dueDate) {
        Account account = getForUpdateOrThrow(id);
        requireOpen(account);
        requireFutureOrToday(dueDate);
        account.setDueDate(dueDate);
        return AccountSummaryResponse.from(accountRepository.save(account), today());
    }

    @Transactional
    public AccountSummaryResponse cancel(Long id) {
        Account account = getForUpdateOrThrow(id);
        requireOpen(account);
        account.setStatus(AccountStatus.CANCELLED);
        account.setClosedAt(Instant.now());
        return AccountSummaryResponse.from(accountRepository.save(account), today());
    }

    @Transactional
    public AccountDetailResponse charge(Long id, AccountChargeRequest request, User actor) {
        Account account = getForUpdateOrThrow(id);
        requireOpen(account);

        // Overdue with a balance: no more credit until it's paid. Partial payments lower the debt
        // but don't lift the block while any overdue balance remains.
        if (account.getBalance().signum() > 0 && account.getDueDate().isBefore(today())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "La cuenta está vencida y tiene saldo pendiente. Debe pagar el saldo antes de cargar más compras.");
        }

        // Locked: another sale of the same product waits for this one, so the stock check below is reliable.
        Product product = productRepository.findByIdForUpdate(request.productId())
                .filter(p -> p.getDeletedAt() == null)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Producto no encontrado"));
        if (product.getStock() < request.quantity()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Stock insuficiente");
        }

        product.setStock(product.getStock() - request.quantity());
        productRepository.save(product);
        inventoryService.recordSale(product, request.quantity());

        BigDecimal amount = product.getPrice().multiply(BigDecimal.valueOf(request.quantity()));

        AccountCharge charge = new AccountCharge();
        charge.setAccount(account);
        charge.setProduct(product);
        charge.setProductName(product.getName());
        charge.setQuantity(request.quantity());
        charge.setUnitPrice(product.getPrice());
        charge.setAmount(amount);
        charge.setCreatedBy(actor);
        charge = chargeRepository.save(charge);

        account.setChargedTotal(account.getChargedTotal().add(amount));
        accountRepository.save(account);

        Movement movement = new Movement();
        movement.setType(MovementType.ACCOUNT_SALE);
        movement.setDescription("A cuenta: " + product.getName());
        movement.setAmount(amount);
        movement.setQuantity(request.quantity());
        movement.setClient(account.getClient());
        movement.setCreatedBy(actor);
        movement.setReferenceId(charge.getId());
        movement.setUnitCost(product.getCost());
        // No payment method on purpose: nothing was received yet.
        movementRepository.save(movement);

        return detail(account.getId());
    }

    @Transactional
    public AccountDetailResponse pay(Long id, AccountPaymentRequest request, User actor) {
        Account account = getForUpdateOrThrow(id);
        requireOpen(account);

        BigDecimal amount = request.amount();
        if (amount == null || amount.signum() <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El monto debe ser mayor a cero");
        }
        BigDecimal balance = account.getBalance();
        if (amount.compareTo(balance) > 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "El pago no puede superar el saldo pendiente (" + balance + ")");
        }
        validateMixed(request.paymentMethod(), amount, request.yapeAmount(), request.cashAmount());

        AccountPayment payment = new AccountPayment();
        payment.setAccount(account);
        payment.setAmount(amount);
        payment.setPaymentMethod(request.paymentMethod());
        if (request.paymentMethod() == PaymentMethod.MIXTO) {
            payment.setYapeAmount(request.yapeAmount());
            payment.setCashAmount(request.cashAmount());
        }
        payment.setCreatedBy(actor);
        payment.setBalanceAfter(balance.subtract(amount));
        payment = paymentRepository.save(payment);

        account.setPaidTotal(account.getPaidTotal().add(amount));
        if (account.getBalance().signum() == 0) {
            // Paid in full: the account closes. Opening another one later is the "renewal".
            account.setStatus(AccountStatus.CLOSED);
            account.setClosedAt(Instant.now());
        }
        accountRepository.save(account);

        Movement movement = new Movement();
        movement.setType(MovementType.ACCOUNT_PAYMENT);
        movement.setDescription("Pago de cuenta");
        movement.setAmount(amount);
        movement.setQuantity(1);
        movement.setClient(account.getClient());
        movement.setCreatedBy(actor);
        movement.setReferenceId(payment.getId());
        movement.setPaymentMethod(request.paymentMethod());
        movement.setYapeAmount(payment.getYapeAmount());
        movement.setCashAmount(payment.getCashAmount());
        movementRepository.save(movement);

        return detail(account.getId());
    }

    /**
     * Annuls a charge that was registered by mistake. It stays in the history (crossed out, with the
     * reason), the units go back to stock and the debt drops. Only on an open account, and never
     * below what the client already paid: that would mean giving money back, which is not handled here.
     */
    @Transactional
    public AccountDetailResponse voidCharge(Long accountId, Long chargeId, String reason, User actor) {
        Account account = getForUpdateOrThrow(accountId);
        AccountCharge charge = chargeRepository.findById(chargeId)
                .filter(c -> c.getAccount().getId().equals(account.getId()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Cargo no encontrado"));
        if (charge.isVoided()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Este cargo ya fue anulado");
        }
        if (account.getStatus() != AccountStatus.OPEN) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Solo se pueden anular cargos de una cuenta abierta");
        }
        BigDecimal newCharged = account.getChargedTotal().subtract(charge.getAmount());
        if (newCharged.compareTo(account.getPaidTotal()) < 0) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "No se puede anular: el cliente ya pagó más de lo que quedaría cargado en la cuenta.");
        }

        Instant now = Instant.now();
        String cleanReason = reason.trim();
        charge.setVoidedAt(now);
        charge.setVoidReason(cleanReason);
        charge.setVoidedBy(actor);
        chargeRepository.save(charge);

        account.setChargedTotal(newCharged);
        if (account.getBalance().signum() == 0 && account.getPaidTotal().signum() > 0) {
            // Whatever is left was already paid: same rule as paying in full, the account closes.
            account.setStatus(AccountStatus.CLOSED);
            account.setClosedAt(now);
        }
        accountRepository.save(account);

        if (charge.getProduct() != null) {
            Product product = productRepository.findByIdForUpdate(charge.getProduct().getId())
                    .orElse(charge.getProduct());
            product.setStock(product.getStock() + charge.getQuantity());
            productRepository.save(product);
            inventoryService.recordSaleReversal(product, charge.getQuantity());
        }

        movementRepository.findFirstByTypeAndReferenceId(MovementType.ACCOUNT_SALE, charge.getId())
                .ifPresent(movement -> {
                    movement.setVoidedAt(now);
                    movement.setVoidReason(cleanReason);
                    movement.setVoidedBy(actor);
                    movementRepository.save(movement);
                });

        return detail(account.getId());
    }

    /** Someone sent the WhatsApp reminder: remembered so "Cobrar hoy" shows who is still pending. */
    @Transactional
    public AccountSummaryResponse markReminded(Long id) {
        Account account = getForUpdateOrThrow(id);
        account.setLastReminderAt(Instant.now());
        return AccountSummaryResponse.from(accountRepository.save(account), today());
    }

    /** Account that a charge movement belongs to (to annul it from Movimientos). */
    @Transactional(readOnly = true)
    public Long accountIdOfCharge(Long chargeId) {
        return chargeRepository.findById(chargeId)
                .map(charge -> charge.getAccount().getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Cargo no encontrado"));
    }

    private void validateMixed(PaymentMethod method, BigDecimal total, BigDecimal yape, BigDecimal cash) {
        if (method != PaymentMethod.MIXTO) {
            return;
        }
        if (yape == null || cash == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Para pago mixto ingresa el monto en Yape y en efectivo");
        }
        if (yape.signum() < 0 || cash.signum() < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Los montos de pago no pueden ser negativos");
        }
        if (yape.add(cash).compareTo(total) != 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "La suma de Yape y efectivo debe ser igual al pago (" + total + ")");
        }
    }

    private void requireOpen(Account account) {
        if (account.getStatus() != AccountStatus.OPEN) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "La cuenta no está abierta");
        }
    }

    private void requireFutureOrToday(LocalDate date) {
        if (date.isBefore(today())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La fecha de pago no puede estar en el pasado");
        }
    }

    private Account getOrThrow(Long id) {
        return accountRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Cuenta no encontrada"));
    }

    private Account getForUpdateOrThrow(Long id) {
        return accountRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Cuenta no encontrada"));
    }
}
