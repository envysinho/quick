package com.example.gym.config;

import java.sql.SQLException;
import java.util.List;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Hibernate (ddl-auto=update) never widens an enum check constraint. Without this, inserting an
 * ACCOUNT_SALE or ACCOUNT_PAYMENT movement would fail on a database created before accounts existed.
 */
@Component
@Order(0)
public class MovementTypeSchemaMigration implements ApplicationRunner {

    private final JdbcTemplate jdbcTemplate;

    public MovementTypeSchemaMigration(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public void run(ApplicationArguments args) throws SQLException {
        try (var connection = jdbcTemplate.getDataSource().getConnection()) {
            String product = connection.getMetaData().getDatabaseProductName();
            if (product == null || !product.toLowerCase().contains("postgresql")) {
                return;
            }
        }

        List<String> constraints = jdbcTemplate.queryForList("""
                SELECT c.conname
                FROM pg_constraint c
                JOIN pg_class t ON t.oid = c.conrelid
                JOIN pg_namespace n ON n.oid = t.relnamespace
                WHERE n.nspname = current_schema()
                  AND t.relname = 'movements'
                  AND c.contype = 'c'
                  AND pg_get_constraintdef(c.oid) ILIKE '%PRODUCT_SALE%'
                """, String.class);

        for (String constraint : constraints) {
            jdbcTemplate.execute("ALTER TABLE movements DROP CONSTRAINT IF EXISTS \"" + constraint.replace("\"", "\"\"") + "\"");
        }
        jdbcTemplate.execute("ALTER TABLE movements DROP CONSTRAINT IF EXISTS movements_type_check");
        jdbcTemplate.execute("""
                ALTER TABLE movements
                ADD CONSTRAINT movements_type_check
                CHECK (type IN ('MEMBERSHIP_SALE', 'MEMBERSHIP_RENEWAL', 'PRODUCT_SALE', 'ACCOUNT_SALE', 'ACCOUNT_PAYMENT'))
                """);
    }
}
