package com.example.gym.config;

import java.util.Arrays;
import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import com.example.gym.security.JwtAuthenticationFilter;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final String allowedOrigins;

    public SecurityConfig(
            JwtAuthenticationFilter jwtAuthenticationFilter,
            @Value("${app.cors.allowed-origins}") String allowedOrigins) {
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
        this.allowedOrigins = allowedOrigins;
    }

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .csrf(csrf -> csrf.disable())
                .cors(Customizer.withDefaults())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.POST, "/api/auth/login").permitAll()
                        .requestMatchers("/api/users/me", "/api/users/me/**").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/users/*/token").hasRole("SUDO")
                        .requestMatchers(HttpMethod.GET, "/api/users", "/api/users/**")
                        .hasAnyRole("SUDO", "OWNER", "ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/users").hasAnyRole("SUDO", "OWNER", "ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/users/*/impersonate").hasRole("SUDO")
                        .requestMatchers(HttpMethod.PUT, "/api/users/**").hasAnyRole("SUDO", "OWNER", "ADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/api/users/**").hasAnyRole("SUDO", "OWNER", "ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/accounts/*/due-date").hasAnyRole("SUDO", "OWNER", "ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/accounts/*/cancel").hasAnyRole("SUDO", "OWNER")
                        .requestMatchers(HttpMethod.POST, "/api/accounts/*/charges/*/void").hasAnyRole("SUDO", "OWNER", "ADMIN")
                        .requestMatchers("/api/accounts", "/api/accounts/**").hasAnyRole("SUDO", "OWNER", "ADMIN", "USER")
                        .requestMatchers(HttpMethod.GET, "/api/dashboard").hasAnyRole("SUDO", "OWNER", "ADMIN", "USER")
                        .requestMatchers(HttpMethod.GET, "/api/movements").hasAnyRole("SUDO", "OWNER", "ADMIN", "USER")
                        .requestMatchers(HttpMethod.POST, "/api/movements/product-sale")
                        .hasAnyRole("SUDO", "OWNER", "ADMIN", "USER")
                        .requestMatchers(HttpMethod.POST, "/api/movements/*/void").hasAnyRole("SUDO", "OWNER", "ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/inventory/**").hasAnyRole("SUDO", "OWNER", "ADMIN", "USER")
                        .requestMatchers(HttpMethod.POST, "/api/inventory/**").hasAnyRole("SUDO", "OWNER", "ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/reports/**").hasAnyRole("SUDO", "OWNER")
                        .requestMatchers(HttpMethod.GET, "/api/cash-register", "/api/cash-register/**")
                        .hasAnyRole("SUDO", "OWNER", "ADMIN", "USER")
                        .requestMatchers(HttpMethod.POST, "/api/cash-register", "/api/cash-register/**")
                        .hasAnyRole("SUDO", "OWNER", "ADMIN", "USER")
                        .requestMatchers(HttpMethod.GET, "/api/expenses", "/api/expenses/**")
                        .hasAnyRole("SUDO", "OWNER", "ADMIN", "USER")
                        .requestMatchers(HttpMethod.POST, "/api/expenses", "/api/expenses/**")
                        .hasAnyRole("SUDO", "OWNER", "ADMIN", "USER")
                        .requestMatchers(HttpMethod.GET, "/api/clients/**").hasAnyRole("SUDO", "OWNER", "ADMIN", "USER")
                        .requestMatchers(HttpMethod.POST, "/api/clients")
                        .hasAnyRole("SUDO", "OWNER", "ADMIN", "USER")
                        .requestMatchers(HttpMethod.PUT, "/api/clients/**").hasAnyRole("SUDO", "OWNER", "ADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/api/clients/**").hasAnyRole("SUDO", "OWNER")
                        .requestMatchers(HttpMethod.GET, "/api/membership-plans/**").hasAnyRole("SUDO", "OWNER", "ADMIN", "USER")
                        .requestMatchers(HttpMethod.GET, "/api/membership-qr/**").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/memberships/validate")
                        .hasAnyRole("SUDO", "OWNER", "ADMIN", "USER", "ACCESS")
                        .requestMatchers(HttpMethod.POST, "/api/memberships")
                        .hasAnyRole("SUDO", "OWNER", "ADMIN", "USER")
                        .requestMatchers(HttpMethod.POST, "/api/memberships/renew")
                        .hasAnyRole("SUDO", "OWNER", "ADMIN", "USER")
                        .requestMatchers(HttpMethod.PUT, "/api/memberships/**")
                        .hasAnyRole("SUDO", "OWNER", "ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/memberships/*/qr-download-links")
                        .hasAnyRole("SUDO", "OWNER", "ADMIN", "USER")
                        .requestMatchers(HttpMethod.POST, "/api/membership-plans").hasAnyRole("SUDO", "OWNER", "ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/membership-plans/**").hasAnyRole("SUDO", "OWNER", "ADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/api/membership-plans/**").hasAnyRole("SUDO", "OWNER", "ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/products/**").hasAnyRole("SUDO", "OWNER", "ADMIN", "USER")
                        .requestMatchers(HttpMethod.POST, "/api/products").hasAnyRole("SUDO", "OWNER", "ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/products/**").hasAnyRole("SUDO", "OWNER", "ADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/api/products/**").hasAnyRole("SUDO", "OWNER")
                        .requestMatchers(HttpMethod.PUT, "/api/store").hasRole("OWNER")
                        .requestMatchers("/api/**").hasAnyRole("SUDO", "OWNER", "ADMIN", "USER")
                        .anyRequest().permitAll())
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(Arrays.stream(allowedOrigins.split(","))
                .map(String::trim)
                .filter(origin -> !origin.isEmpty())
                .toList());
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("*"));
        configuration.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    AuthenticationManager authenticationManager(AuthenticationConfiguration configuration) throws Exception {
        return configuration.getAuthenticationManager();
    }
}
