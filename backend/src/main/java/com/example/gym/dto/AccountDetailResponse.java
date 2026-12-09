package com.example.gym.dto;

import java.util.List;

public record AccountDetailResponse(
        AccountSummaryResponse account,
        List<AccountChargeResponse> charges,
        List<AccountPaymentResponse> payments) {
}
