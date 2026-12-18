
package com.hrms.config;

import com.hrms.auth.security.InternalGatewayAuthenticationFilter;
import com.hrms.auth.security.SecurityErrorWriter;
import com.hrms.auth.repository.UserRepository;
import com.hrms.auth.service.EmailNormalizer;
import com.hrms.employee.repository.EmployeeRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    @Order(1)
    SecurityFilterChain gatewaySecurityFilterChain(HttpSecurity http,
            UserRepository users, EmployeeRepository employees, EmailNormalizer emails,
            SecurityErrorWriter errorWriter,
            @Value("${app.gateway.shared-secret:}") String sharedSecret) throws Exception {
        var gatewayFilter = new InternalGatewayAuthenticationFilter(sharedSecret, users, employees, emails, errorWriter);
        return http.securityMatcher("/api/v1/**")
                .csrf(csrf -> csrf.disable())
                .cors(cors -> cors.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .formLogin(form -> form.disable())
                .httpBasic(basic -> basic.disable())
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint((request, response, exception) -> errorWriter.unauthorized(request, response))
                        .accessDeniedHandler((request, response, exception) -> errorWriter.forbidden(request, response)))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/api/v1/admin/**").hasRole("ADMIN")
                        .requestMatchers("/api/v1/auth/**").denyAll()
                        .anyRequest().hasRole("EMPLOYEE"))
                .addFilterBefore(gatewayFilter, UsernamePasswordAuthenticationFilter.class)
                .build();
    }

    @Bean
    @Order(2)
    SecurityFilterChain publicSecurityFilterChain(HttpSecurity http) throws Exception {
        return http
                .csrf(csrf -> csrf.disable())
                .cors(cors -> cors.disable())
                .formLogin(form -> form.disable())
                .httpBasic(basic -> basic.disable())
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/actuator/health", "/actuator/health/liveness", "/actuator/health/readiness", "/error").permitAll()
                        .anyRequest().denyAll()
                )
                .build();
    }
}
