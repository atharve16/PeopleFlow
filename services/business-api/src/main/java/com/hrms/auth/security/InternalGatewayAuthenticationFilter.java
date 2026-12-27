package com.hrms.auth.security;

import com.hrms.auth.entity.User;
import com.hrms.auth.entity.UserRole;
import com.hrms.auth.entity.UserStatus;
import com.hrms.auth.repository.UserRepository;
import com.hrms.auth.service.EmailNormalizer;
import com.hrms.employee.model.Employee;
import com.hrms.employee.model.EmploymentStatus;
import com.hrms.employee.repository.EmployeeRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/** Authenticates the Next.js gateway on every business API route. */
public final class InternalGatewayAuthenticationFilter extends OncePerRequestFilter {
    private static final Logger log = LoggerFactory.getLogger(InternalGatewayAuthenticationFilter.class);
    private static final String PREFIX = "x-hrms-internal-";
    private static final String SECRET = "X-HRMS-Internal-Secret";
    private static final String USER_ID = "X-HRMS-Internal-User-Id";
    private static final String APPLICATION = "X-HRMS-Internal-Application";

    private final byte[] expectedSecret;
    private final UserRepository users;
    private final EmployeeRepository employees;
    private final EmailNormalizer emails;
    private final SecurityErrorWriter errors;

    public InternalGatewayAuthenticationFilter(String sharedSecret, UserRepository users,
            EmployeeRepository employees, EmailNormalizer emails, SecurityErrorWriter errors) {
        if (sharedSecret == null || sharedSecret.length() < 32) {
            throw new IllegalArgumentException("INTERNAL_API_SHARED_SECRET must contain at least 32 characters");
        }
        this.expectedSecret = sharedSecret.getBytes(StandardCharsets.UTF_8);
        this.users = users;
        this.employees = employees;
        this.emails = emails;
        this.errors = errors;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
            FilterChain chain) throws ServletException, IOException {
        // No JWT or browser supplied identity can override a gateway request.
        if (request.getHeader("Authorization") != null || hasUnexpectedInternalHeader(request)) {
            errors.unauthorized(request, response);
            return;
        }
        String secret = singleHeader(request, SECRET);
        String userId = singleHeader(request, USER_ID);
        String application = singleHeader(request, APPLICATION);
        if (secret == null || userId == null || application == null
                || !MessageDigest.isEqual(expectedSecret, secret.getBytes(StandardCharsets.UTF_8))) {
            errors.unauthorized(request, response);
            return;
        }
        boolean adminRoute = request.getRequestURI().startsWith("/api/v1/admin/");
        if (request.getRequestURI().startsWith("/api/v1/auth/")
                || adminRoute != "admin".equals(application)) {
            errors.forbidden(request, response);
            return;
        }
        long actorStarted = System.nanoTime();
        AuthPrincipal principal;
        try {
            principal = resolvePrincipal(userId, application);
        } finally {
            log.info("event=actor_resolution requestId={} durationMs={}", MDC.get("requestId"),
                    (System.nanoTime() - actorStarted) / 1_000_000);
        }
        if (principal == null) {
            errors.unauthorized(request, response);
            return;
        }
        var authentication = new UsernamePasswordAuthenticationToken(principal, null,
                List.of(new SimpleGrantedAuthority("ROLE_" + principal.role().name())));
        try {
            SecurityContextHolder.getContext().setAuthentication(authentication);
            chain.doFilter(request, response);
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    // Kept here for the later employee gateway: reciprocal ownership is checked
    // before any employee identity could be admitted by an enabled route policy.
    AuthPrincipal resolvePrincipal(String userId, String application) {
        if (!userId.matches("[A-Za-z0-9_-]{1,100}")) return null;
        User user = users.findById(userId).orElse(null);
        if (user == null || user.getStatus() != UserStatus.ACTIVE || user.getNormalizedEmail() == null
                || !userId.equals(user.getId())) return null;
        String employeeId = null;
        if ("admin".equals(application)) {
            if (user.getRole() != UserRole.ADMIN) return null;
        } else if ("employee".equals(application)) {
            if (user.getRole() != UserRole.EMPLOYEE || user.getEmployeeId() == null) return null;
            Employee employee = employees.findByUserId(userId).orElse(null);
            if (employee == null || !user.getEmployeeId().equals(employee.getId())
                    || !userId.equals(employee.getUserId()) || employee.getEmploymentStatus() != EmploymentStatus.ACTIVE
                    || !user.getNormalizedEmail().equals(emails.normalize(employee.getEmail()))) return null;
            employeeId = employee.getId();
        } else return null;
        return new AuthPrincipal(user.getId(), user.getNormalizedEmail(), user.getRole(), employeeId);
    }

    private static String singleHeader(HttpServletRequest request, String name) {
        List<String> values = Collections.list(request.getHeaders(name));
        if (values.size() != 1) return null;
        String value = values.getFirst();
        return value == null || value.isBlank() || value.indexOf(',') >= 0 || value.indexOf('\r') >= 0 || value.indexOf('\n') >= 0 ? null : value;
    }

    private static boolean hasUnexpectedInternalHeader(HttpServletRequest request) {
        return Collections.list(request.getHeaderNames()).stream().map(name -> name.toLowerCase(Locale.ROOT))
                .anyMatch(name -> name.startsWith(PREFIX) && !name.equals(SECRET.toLowerCase(Locale.ROOT))
                        && !name.equals(USER_ID.toLowerCase(Locale.ROOT)) && !name.equals(APPLICATION.toLowerCase(Locale.ROOT)));
    }
}
