package com.example.gym.config;

import java.sql.SQLException;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Rules Hibernate cannot express (partial unique indexes) plus the cleanup of tables inherited
 * from the gym project. Runs after ddl-auto=update and is safe to run on every start.
 *
 * - One open account per client: the code checks it, and the database enforces it, so two quick
 *   clicks can never open two.
 * - One phone per live client: deleted clients do not count.
 * - The old gym tables (plans, memberships, attendances) are dropped, but only when they are empty:
 *   a database that still holds data in them is left alone and the app logs a warning.
 */
@Component
@Order(1)
public class SchemaHardening implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(SchemaHardening.class);

    // Children first: memberships and attendances point at clients and plans.
    private static final List<String> GYM_TABLES = List.of("client_attendances", "client_memberships", "membership_plans");

    private final JdbcTemplate jdbcTemplate;

    public SchemaHardening(JdbcTemplate jdbcTemplate) {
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

        uniqueIndex("uk_account_one_open_per_client",
                "accounts (client_id) WHERE status = 'OPEN'");
        uniqueIndex("uk_client_phone",
                "clients (phone) WHERE phone IS NOT NULL AND phone <> '' AND deleted_at IS NULL");
        dropGymTablesIfEmpty();
    }

    private void uniqueIndex(String name, String definition) {
        try {
            jdbcTemplate.execute("CREATE UNIQUE INDEX IF NOT EXISTS " + name + " ON " + definition);
        } catch (org.springframework.dao.DataAccessException ex) {
            // Existing duplicates: do not stop the app, tell whoever runs it what to fix.
            log.warn("No se pudo crear el índice único {}: {}. Hay datos repetidos que hay que corregir.", name,
                    ex.getMostSpecificCause().getMessage());
        }
    }

    private void dropGymTablesIfEmpty() {
        for (String table : GYM_TABLES) {
            Boolean exists = jdbcTemplate.queryForObject(
                    "SELECT to_regclass(?) IS NOT NULL", Boolean.class, "public." + table);
            if (!Boolean.TRUE.equals(exists)) {
                continue;
            }
            Long rows = jdbcTemplate.queryForObject("SELECT count(*) FROM " + table, Long.class);
            if (rows != null && rows == 0) {
                jdbcTemplate.execute("DROP TABLE " + table);
                log.info("Tabla heredada del gimnasio eliminada: {}", table);
            } else {
                log.warn("La tabla heredada {} tiene {} filas: no se elimina.", table, rows);
            }
        }
    }
}
