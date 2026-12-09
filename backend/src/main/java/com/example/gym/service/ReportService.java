package com.example.gym.service;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.example.gym.dto.DailyReportResponse;
import com.example.gym.dto.MonthlyReportResponse;
import com.example.gym.dto.MovementResponse;
import com.example.gym.dto.RankingItem;
import com.example.gym.entity.AccountCharge;
import com.example.gym.entity.Movement;
import com.example.gym.model.MovementType;
import com.example.gym.repository.AccountChargeRepository;
import com.example.gym.model.PaymentMethod;
import com.example.gym.model.AccountStatus;
import com.example.gym.repository.AccountRepository;
import com.example.gym.repository.ClientRepository;
import com.example.gym.repository.MovementRepository;

@Service
public class ReportService {

    private final MovementRepository movementRepository;
    private final CashRegisterService cashRegisterService;
    private final ExpenseService expenseService;
    private final AccountRepository accountRepository;
    private final ClientRepository clientRepository;
    private final AccountChargeRepository chargeRepository;

    public ReportService(
            MovementRepository movementRepository,
            CashRegisterService cashRegisterService,
            ExpenseService expenseService,
            AccountRepository accountRepository,
            ClientRepository clientRepository,
            AccountChargeRepository chargeRepository) {
        this.movementRepository = movementRepository;
        this.cashRegisterService = cashRegisterService;
        this.expenseService = expenseService;
        this.accountRepository = accountRepository;
        this.clientRepository = clientRepository;
        this.chargeRepository = chargeRepository;
    }

    @Transactional(readOnly = true)
    public MonthlyReportResponse getMonthlyReport(String month) {
        YearMonth selectedMonth = parseMonth(month);
        ZoneId zone = ZoneId.systemDefault();
        Instant start = selectedMonth.atDay(1).atStartOfDay(zone).toInstant();
        Instant end = selectedMonth.plusMonths(1).atDay(1).atStartOfDay(zone).toInstant();

        List<Movement> movements = movementRepository.findByCreatedAtBetweenOrderByCreatedAtDesc(start, end);

        Totals totals = totals(movements);
        long newClients = clientRepository.countByCreatedAtGreaterThanEqualAndCreatedAtLessThan(start, end);
        var expenses = expenseService.findByMonth(selectedMonth);
        BigDecimal totalExpenses = expenses.stream()
                .map(com.example.gym.dto.ExpenseResponse::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        List<MovementResponse> movementResponses = movements.stream()
                .map(MovementResponse::from)
                .toList();

        return new MonthlyReportResponse(
                selectedMonth.toString(),
                newClients,
                totals.productSales,
                totals.productUnits,
                totals.cashSales,
                totals.accountCharges,
                totals.accountPayments,
                totals.sold(),
                totals.collected(),
                pendingBalance(),
                totals.collected(),
                totalExpenses,
                totals.collected().subtract(totalExpenses),
                totals.cost,
                totals.soldWithCost.subtract(totals.cost),
                totals.sold().subtract(totals.soldWithCost),
                topProducts(movements),
                topClients(movements),
                expenses,
                movementResponses);
    }

    @Transactional(readOnly = true)
    public DailyReportResponse getDailyReport(String date) {
        LocalDate selectedDate = cashRegisterService.parseDate(date);
        ZoneId zone = ZoneId.systemDefault();
        Instant start = selectedDate.atStartOfDay(zone).toInstant();
        Instant end = selectedDate.plusDays(1).atStartOfDay(zone).toInstant();

        List<Movement> movements = movementRepository.findByCreatedAtBetweenOrderByCreatedAtDesc(start, end);

        Totals totals = totals(movements);
        long newClients = clientRepository.countByCreatedAtGreaterThanEqualAndCreatedAtLessThan(start, end);
        BigDecimal cashRevenue = movements.stream()
                .filter(movement -> !movement.isVoided())
                .map(this::cashAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal yapeRevenue = movements.stream()
                .filter(movement -> !movement.isVoided())
                .map(this::yapeAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        var cashRegister = cashRegisterService.buildResponse(selectedDate);
        BigDecimal totalExpenses = cashRegister.expenses().stream()
                .map(com.example.gym.dto.ExpenseResponse::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        List<MovementResponse> movementResponses = movements.stream()
                .map(MovementResponse::from)
                .toList();

        return new DailyReportResponse(
                selectedDate,
                newClients,
                totals.productSales,
                totals.productUnits,
                totals.cashSales,
                totals.accountCharges,
                totals.accountPayments,
                totals.sold(),
                totals.collected(),
                pendingBalance(),
                cashRevenue,
                yapeRevenue,
                totals.collected(),
                totalExpenses,
                totals.collected().subtract(totalExpenses),
                cashRegister,
                movementResponses);
    }

    private BigDecimal pendingBalance() {
        return accountRepository.sumBalanceByStatus(AccountStatus.OPEN);
    }

    private Totals totals(List<Movement> movements) {
        Totals totals = new Totals();
        for (Movement movement : movements) {
            if (movement.isVoided()) {
                continue; // Annulled: shown crossed out in the list, never counted.
            }
            switch (movement.getType()) {
                case PRODUCT_SALE -> {
                    totals.cashSales = totals.cashSales.add(movement.getAmount());
                    totals.productSales++;
                    totals.productUnits += movement.getQuantity();
                    totals.addCost(movement);
                }
                case ACCOUNT_SALE -> {
                    totals.accountCharges = totals.accountCharges.add(movement.getAmount());
                    totals.productSales++;
                    totals.productUnits += movement.getQuantity();
                    totals.addCost(movement);
                }
                case ACCOUNT_PAYMENT -> totals.accountPayments = totals.accountPayments.add(movement.getAmount());
                default -> {
                    // Legacy membership movements are not part of the shop's numbers.
                }
            }
        }
        return totals;
    }

    private static final class Totals {
        BigDecimal cashSales = BigDecimal.ZERO;
        BigDecimal accountCharges = BigDecimal.ZERO;
        BigDecimal accountPayments = BigDecimal.ZERO;
        long productSales;
        int productUnits;
        BigDecimal cost = BigDecimal.ZERO;
        BigDecimal soldWithCost = BigDecimal.ZERO;

        /** Profit is only counted on sales whose product had a cost when it was sold. */
        void addCost(Movement movement) {
            if (movement.getUnitCost() == null) {
                return;
            }
            cost = cost.add(movement.getUnitCost().multiply(BigDecimal.valueOf(movement.getQuantity())));
            soldWithCost = soldWithCost.add(movement.getAmount());
        }

        BigDecimal sold() {
            return cashSales.add(accountCharges);
        }

        BigDecimal collected() {
            return cashSales.add(accountPayments);
        }
    }

    private static final int TOP_SIZE = 5;

    /** Best sellers of the period by units (cash sales and account charges together). */
    private List<RankingItem> topProducts(List<Movement> movements) {
        List<Movement> sales = movements.stream()
                .filter(movement -> !movement.isVoided())
                .filter(movement -> movement.getType() == MovementType.PRODUCT_SALE
                        || movement.getType() == MovementType.ACCOUNT_SALE)
                .toList();

        // A cash sale points at the product; a charge points at the account charge, which points at it.
        List<Long> chargeIds = sales.stream()
                .filter(movement -> movement.getType() == MovementType.ACCOUNT_SALE && movement.getReferenceId() != null)
                .map(Movement::getReferenceId)
                .toList();
        Map<Long, AccountCharge> charges = new HashMap<>();
        chargeRepository.findAllById(chargeIds).forEach(charge -> charges.put(charge.getId(), charge));

        Map<String, long[]> units = new LinkedHashMap<>();
        Map<String, BigDecimal> amounts = new HashMap<>();
        Map<String, Long> ids = new HashMap<>();
        Map<String, String> names = new HashMap<>();
        for (Movement movement : sales) {
            Long productId;
            String name;
            if (movement.getType() == MovementType.PRODUCT_SALE) {
                productId = movement.getReferenceId();
                name = stripPrefix(movement.getDescription());
            } else {
                AccountCharge charge = charges.get(movement.getReferenceId());
                productId = charge == null || charge.getProduct() == null ? null : charge.getProduct().getId();
                name = charge == null ? stripPrefix(movement.getDescription()) : charge.getProductName();
            }
            String key = productId != null ? "id:" + productId : "name:" + name;
            units.computeIfAbsent(key, k -> new long[1])[0] += movement.getQuantity();
            amounts.merge(key, movement.getAmount(), BigDecimal::add);
            ids.putIfAbsent(key, productId);
            names.putIfAbsent(key, name);
        }
        return units.entrySet().stream()
                .sorted(Comparator.<Map.Entry<String, long[]>>comparingLong(entry -> entry.getValue()[0]).reversed()
                        .thenComparing(entry -> amounts.get(entry.getKey()), Comparator.reverseOrder()))
                .limit(TOP_SIZE)
                .map(entry -> new RankingItem(
                        ids.get(entry.getKey()), names.get(entry.getKey()), entry.getValue()[0], amounts.get(entry.getKey())))
                .toList();
    }

    /** Clients who bought the most in the period (cash sales with a client + account charges). */
    private List<RankingItem> topClients(List<Movement> movements) {
        Map<Long, long[]> counts = new LinkedHashMap<>();
        Map<Long, BigDecimal> amounts = new HashMap<>();
        Map<Long, String> names = new HashMap<>();
        for (Movement movement : movements) {
            if (movement.isVoided() || movement.getClient() == null) {
                continue;
            }
            if (movement.getType() != MovementType.PRODUCT_SALE && movement.getType() != MovementType.ACCOUNT_SALE) {
                continue;
            }
            Long clientId = movement.getClient().getId();
            counts.computeIfAbsent(clientId, k -> new long[1])[0]++;
            amounts.merge(clientId, movement.getAmount(), BigDecimal::add);
            names.putIfAbsent(clientId, movement.getClient().getFirstName() + " " + movement.getClient().getLastName());
        }
        return amounts.entrySet().stream()
                .sorted(Map.Entry.<Long, BigDecimal>comparingByValue().reversed())
                .limit(TOP_SIZE)
                .map(entry -> new RankingItem(
                        entry.getKey(), names.get(entry.getKey()), counts.get(entry.getKey())[0], entry.getValue()))
                .toList();
    }

    private static String stripPrefix(String description) {
        if (description == null) {
            return "Producto";
        }
        int colon = description.indexOf(": ");
        return colon >= 0 ? description.substring(colon + 2) : description;
    }

    private BigDecimal cashAmount(Movement movement) {
        PaymentMethod paymentMethod = movement.getPaymentMethod();
        if (paymentMethod == PaymentMethod.EFECTIVO) {
            return movement.getAmount();
        }
        if (paymentMethod == PaymentMethod.MIXTO) {
            return movement.getCashAmount() == null ? BigDecimal.ZERO : movement.getCashAmount();
        }
        return BigDecimal.ZERO;
    }

    private BigDecimal yapeAmount(Movement movement) {
        PaymentMethod paymentMethod = movement.getPaymentMethod();
        if (paymentMethod == PaymentMethod.YAPE) {
            return movement.getAmount();
        }
        if (paymentMethod == PaymentMethod.MIXTO) {
            return movement.getYapeAmount() == null ? BigDecimal.ZERO : movement.getYapeAmount();
        }
        return BigDecimal.ZERO;
    }

    private YearMonth parseMonth(String month) {
        if (month == null || month.isBlank()) {
            return YearMonth.from(LocalDate.now());
        }

        try {
            return YearMonth.parse(month.trim());
        } catch (RuntimeException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mes inválido");
        }
    }
}
