package com.example.gym.dto;

import java.math.BigDecimal;

/** One line of a "top" list in the report: a product or a client, how many times/units and how much. */
public record RankingItem(Long id, String name, long count, BigDecimal amount) {
}
