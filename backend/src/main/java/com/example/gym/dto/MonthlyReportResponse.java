package com.example.gym.dto;

import java.math.BigDecimal;
import java.util.List;

/**
 * Money is split on purpose:
 *  - soldTotal      = cash sales + charges to accounts in the month (value of what left the shop)
 *  - collectedTotal = cash sales + account payments received in the month (cash + Yape that came in)
 *  - pendingBalance = what open accounts still owe today (never counted as received money)
 * totalRevenue ("Entró") is the money received, i.e. collectedTotal.
 *  - grossProfit    = what was sold (with a known unit cost) minus that cost; soldWithoutCost is the part
 *                     of the sales whose product had no cost yet, so it can't be counted as profit.
 */
public record MonthlyReportResponse(
        String month,
        long newClients,
        long productSales,
        int productUnits,
        BigDecimal cashSalesRevenue,
        BigDecimal accountChargesTotal,
        BigDecimal accountPaymentsTotal,
        BigDecimal soldTotal,
        BigDecimal collectedTotal,
        BigDecimal pendingBalance,
        BigDecimal totalRevenue,
        BigDecimal totalExpenses,
        BigDecimal netBalance,
        BigDecimal costTotal,
        BigDecimal grossProfit,
        BigDecimal soldWithoutCost,
        List<RankingItem> topProducts,
        List<RankingItem> topClients,
        List<ExpenseResponse> expenses,
        List<MovementResponse> movements) {
}
