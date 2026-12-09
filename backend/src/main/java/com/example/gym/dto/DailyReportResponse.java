package com.example.gym.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/** See MonthlyReportResponse for what soldTotal, collectedTotal and pendingBalance mean. */
public record DailyReportResponse(
        LocalDate date,
        long newClients,
        long productSales,
        int productUnits,
        BigDecimal cashSalesRevenue,
        BigDecimal accountChargesTotal,
        BigDecimal accountPaymentsTotal,
        BigDecimal soldTotal,
        BigDecimal collectedTotal,
        BigDecimal pendingBalance,
        BigDecimal cashRevenue,
        BigDecimal yapeRevenue,
        BigDecimal totalRevenue,
        BigDecimal totalExpenses,
        BigDecimal netBalance,
        CashRegisterResponse cashRegister,
        List<MovementResponse> movements) {
}
