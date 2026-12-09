package com.example.gym.dto;

import java.math.BigDecimal;
import java.util.List;

public record DashboardResponse(
        long totalClients,
        long activeAccounts,
        long totalProducts,
        BigDecimal todayRevenue,
        BigDecimal pendingBalance,
        List<AccountSummaryResponse> dueThisWeek,
        List<AccountSummaryResponse> overdueAccounts,
        List<MovementResponse> recentMovements) {
}
