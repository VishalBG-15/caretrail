package com.caretrail.config;

import com.caretrail.entity.User;
import com.caretrail.entity.enums.Role;
import com.caretrail.repository.UserRepository;
import com.caretrail.service.CatalogService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

/**
 * Runs on every start, after {@link DataSeeder}. It brings an existing database up to date and makes sure the
 * hospital admin exists, so that upgrading never needs a database reset:
 * <ol>
 *   <li>removes enum restrictions left by an older schema: check constraints (PostgreSQL) and native ENUM
 *       columns (H2, MySQL). They would reject the newer ADMIN role and CANCELLED status, and Hibernate's
 *       "update" mode never changes them,</li>
 *   <li>gives doctors without a specialty the default one,</li>
 *   <li>creates the admin account if there is no admin yet.</li>
 * </ol>
 */
@Slf4j
@Component
@Order(2)
@RequiredArgsConstructor
public class StartupTasks implements CommandLineRunner {

    private final JdbcTemplate jdbc;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${app.admin.email}")
    private String adminEmail;

    @Value("${app.admin.password}")
    private String adminPassword;

    @Override
    public void run(String... args) {
        dropOutdatedEnumConstraints();
        widenNativeEnumColumns();
        backfillDoctorSpecialties();
        ensureAdminExists();
    }

    /**
     * Older schemas have checks such as {@code role in ('PATIENT','DOCTOR','BILLING','INSURER')}. A check that
     * lists enum values but not the newest one is out of date and is removed; validation stays in the Java enums.
     */
    private void dropOutdatedEnumConstraints() {
        try {
            List<Map<String, Object>> checks = jdbc.queryForList("""
                    select tc.table_name as tbl, tc.constraint_name as cname, cc.check_clause as clause
                    from information_schema.table_constraints tc
                    join information_schema.check_constraints cc
                      on cc.constraint_schema = tc.constraint_schema and cc.constraint_name = tc.constraint_name
                    where tc.constraint_type = 'CHECK'
                    """);
            for (Map<String, Object> check : checks) {
                String clause = String.valueOf(check.get("clause"));
                boolean outdatedRole = clause.contains("'INSURER'") && !clause.contains("'ADMIN'");
                boolean outdatedStatus = clause.contains("'CONSULTATION_PENDING'") && !clause.contains("'CANCELLED'");
                if (outdatedRole || outdatedStatus) {
                    String table = String.valueOf(check.get("tbl"));
                    String name = String.valueOf(check.get("cname"));
                    jdbc.execute("alter table " + quote(table) + " drop constraint " + quote(name));
                    log.info("Dropped outdated enum check constraint {} on table {}", name, table);
                }
            }
        } catch (Exception ex) {
            // MySQL stores enums differently and has no such checks; never block startup over this clean-up.
            log.warn("Could not review enum check constraints: {}", ex.getMessage());
        }
    }

    /**
     * H2 and MySQL store Java enums in a native ENUM column that only accepts the values known when the table
     * was created, so an older database rejects ADMIN and CANCELLED. Those two columns are converted to plain
     * text once; the Java enums keep validating the values.
     */
    private void widenNativeEnumColumns() {
        try {
            String product = jdbc.execute((ConnectionCallback<String>) con -> con.getMetaData().getDatabaseProductName());
            List<Map<String, Object>> columns = jdbc.queryForList("""
                    select table_name as tbl, column_name as col, data_type as dtype
                    from information_schema.columns
                    where lower(table_name) in ('users', 'care_cases') and lower(column_name) in ('role', 'status')
                    """);
            for (Map<String, Object> column : columns) {
                if (!"enum".equalsIgnoreCase(String.valueOf(column.get("dtype")))) {
                    continue;
                }
                String table = String.valueOf(column.get("tbl"));
                String name = String.valueOf(column.get("col"));
                if (product != null && product.toLowerCase().contains("mysql")) {
                    jdbc.execute("alter table `" + table + "` modify column `" + name + "` varchar(30) not null");
                } else {
                    jdbc.execute("alter table " + quote(table) + " alter column " + quote(name) + " set data type varchar(30)");
                }
                log.info("Converted enum column {}.{} to text so that newer values are accepted", table, name);
            }
        } catch (Exception ex) {
            log.warn("Could not review enum columns: {}", ex.getMessage());
        }
    }

    private static String quote(String identifier) {
        return "\"" + identifier.replace("\"", "") + "\"";
    }

    private void backfillDoctorSpecialties() {
        List<User> doctors = userRepository.findByRoleAndSpecialtyIsNull(Role.DOCTOR);
        if (!doctors.isEmpty()) {
            doctors.forEach(d -> d.setSpecialty(CatalogService.DEFAULT_SPECIALTY));
            userRepository.saveAll(doctors);
            log.info("Set the specialty of {} existing doctor(s) to {}", doctors.size(), CatalogService.DEFAULT_SPECIALTY);
        }
    }

    private void ensureAdminExists() {
        if (userRepository.existsByRole(Role.ADMIN)) {
            return;
        }
        if (userRepository.existsByEmailIgnoreCase(adminEmail)) {
            log.warn("No admin exists, but {} is already used by another account. Set ADMIN_EMAIL to a free address.", adminEmail);
            return;
        }
        userRepository.save(User.builder()
                .fullName("Hospital Admin")
                .email(adminEmail.trim().toLowerCase())
                .passwordHash(passwordEncoder.encode(adminPassword))
                .role(Role.ADMIN)
                .departmentOrOrg(CatalogService.HOSPITAL_NAME)
                .active(true)
                .build());
        log.info("Created the hospital admin account {}", adminEmail);
    }
}
