package com.example.gym.service;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.gym.dto.DashboardResponse;
import com.example.gym.dto.MovementResponse;
import com.example.gym.dto.AccountSummaryResponse;
import com.example.gym.model.AccountStatus;
import com.example.gym.model.Role;
import com.example.gym.repository.AccountRepository;
import com.example.gym.repository.ClientRepository;
import com.example.gym.repository.MovementRepository;
import com.example.gym.repository.ProductRepository;
import com.example.gym.security.UserPrincipal;

@Service
public class DashboardService {

    private final ClientRepository clientRepository;
    private final AccountRepository accountRepository;
    private final ProductRepository productRepository;
    private final MovementRepository movementRepository;

    public DashboardService(
            ClientRepository clientRepository,
            AccountRepository accountRepository,
            ProductRepository productRepository,
            MovementRepository movementRepository) {
        this.clientRepository = clientRepository;
        this.accountRepository = accountRepository;
        this.productRepository = productRepository;
        this.movementRepository = movementRepository;
    }

    @Transactional(readOnly = true)
    public DashboardResponse getDashboard(Authentication authentication) {
        LocalDate today = AccountService.today();
        ZoneId zone = ZoneId.systemDefault();
        Instant startOfDay = today.atStartOfDay(zone).toInstant();
        Instant startOfTomorrow = today.plusDays(1).atStartOfDay(zone).toInstant();

        boolean userOnly = isUser(authentication);
        Long userId = userOnly ? authenticatedUserId(authentication) : null;

        BigDecimal todayRevenue = userOnly
                ? movementRepository.sumAmountByCreatedByIdBetween(userId, startOfDay, startOfTomorrow)
                : movementRepository.sumAmountBetween(startOfDay, startOfTomorrow);
        var movements = userOnly
                ? movementRepository.findTop20ByCreatedByIdOrderByCreatedAtDesc(userId)
                : movementRepository.findTop20ByOrderByCreatedAtDesc();
        List<MovementResponse> recentMovements = movements.stream()
                .map(MovementResponse::from)
                .toList();

        List<AccountSummaryResponse> dueThisWeek = accountRepository
                .findDueBetween(AccountStatus.OPEN, today, today.plusDays(7)).stream()
                .filter(account -> account.getBalance().signum() > 0)
                .map(account -> AccountSummaryResponse.from(account, today))
                .toList();
        List<AccountSummaryResponse> overdueAccounts = accountRepository
                .findByStatusOrderByDueDateAsc(AccountStatus.OPEN).stream()
                .filter(account -> account.getBalance().signum() > 0 && account.getDueDate().isBefore(today))
                .map(account -> AccountSummaryResponse.from(account, today))
                .toList();

        return new DashboardResponse(
                clientRepository.countByDeletedAtIsNull(),
                accountRepository.countByStatus(AccountStatus.OPEN),
                productRepository.countByDeletedAtIsNull(),
                todayRevenue,
                accountRepository.sumBalanceByStatus(AccountStatus.OPEN),
                dueThisWeek,
                overdueAccounts,
                recentMovements);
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
