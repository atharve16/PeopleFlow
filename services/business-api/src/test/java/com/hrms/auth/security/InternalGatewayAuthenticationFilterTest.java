package com.hrms.auth.security;

import com.hrms.audit.entity.AuditLog;
import com.hrms.audit.repository.AuditLogRepository;
import com.hrms.audit.service.AuditService;
import com.hrms.auth.entity.User;
import com.hrms.auth.entity.UserRole;
import com.hrms.auth.entity.UserStatus;
import com.hrms.auth.repository.UserRepository;
import com.hrms.auth.service.EmailNormalizer;
import com.hrms.employee.model.Employee;
import com.hrms.employee.model.EmploymentStatus;
import com.hrms.employee.repository.EmployeeRepository;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.Clock;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class InternalGatewayAuthenticationFilterTest {
    private static final String SECRET = "local-test-shared-secret-at-least-32-characters";
    private final UserRepository users = mock(UserRepository.class);
    private final EmployeeRepository employees = mock(EmployeeRepository.class);
    private final SecurityErrorWriter errors = mock(SecurityErrorWriter.class);
    private final InternalGatewayAuthenticationFilter filter =
            new InternalGatewayAuthenticationFilter(SECRET, users, employees, new EmailNormalizer(), errors);
    private User admin;

    @BeforeEach
    void setUp() throws Exception {
        admin = user("admin-id", UserRole.ADMIN);
        when(users.findById("admin-id")).thenReturn(Optional.of(admin));
        doAnswer(invocation -> { ((MockHttpServletResponse) invocation.getArgument(1)).setStatus(401); return null; })
                .when(errors).unauthorized(any(), any());
        doAnswer(invocation -> { ((MockHttpServletResponse) invocation.getArgument(1)).setStatus(403); return null; })
                .when(errors).forbidden(any(), any());
        SecurityContextHolder.clearContext();
    }

    @Test
    void requiresOneCorrectSecretAndUnforgeableIdentityHeaders() throws Exception {
        for (String mode : new String[] {"missing", "wrong", "duplicate", "authorization", "extra", "bad-user", "employee-app"}) {
            MockHttpServletRequest request = request();
            if (mode.equals("missing")) request.removeHeader("X-HRMS-Internal-Secret");
            if (mode.equals("wrong")) request.removeHeader("X-HRMS-Internal-Secret");
            if (mode.equals("wrong")) request.addHeader("X-HRMS-Internal-Secret", "wrong-secret");
            if (mode.equals("duplicate")) request.addHeader("X-HRMS-Internal-User-Id", "other-id");
            if (mode.equals("authorization")) request.addHeader("Authorization", "Bearer forged");
            if (mode.equals("extra")) request.addHeader("X-HRMS-Internal-Role", "ADMIN");
            if (mode.equals("bad-user")) request.removeHeader("X-HRMS-Internal-User-Id");
            if (mode.equals("bad-user")) request.addHeader("X-HRMS-Internal-User-Id", "unknown-id");
            if (mode.equals("employee-app")) request.removeHeader("X-HRMS-Internal-Application");
            if (mode.equals("employee-app")) request.addHeader("X-HRMS-Internal-Application", "employee");
            MockHttpServletResponse response = new MockHttpServletResponse();
            FilterChain chain = mock(FilterChain.class);
            filter.doFilter(request, response, chain);
            assertThat(response.getStatus()).as(mode).isIn(401, 403);
            verifyNoInteractions(chain);
        }
    }

    @Test
    void currentStatusAndRoleDetermineAccess() throws Exception {
        admin.setStatus(UserStatus.INACTIVE);
        assertRejected();
        admin.setStatus(UserStatus.ACTIVE);
        admin.setRole(UserRole.EMPLOYEE);
        assertRejected();
    }

    @Test
    void existingPrincipalCarriesTrustedAuditActor() throws Exception {
        AtomicReference<AuthPrincipal> observed = new AtomicReference<>();
        MockHttpServletResponse response = new MockHttpServletResponse();
        filter.doFilter(request(), response, (req, res) ->
                observed.set((AuthPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal()));
        assertThat(response.getStatus()).isEqualTo(200);
        assertThat(observed.get().userId()).isEqualTo("admin-id");
        assertThat(observed.get().role()).isEqualTo(UserRole.ADMIN);
        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
        AuditLogRepository auditRepository = mock(AuditLogRepository.class);
        new AuditService(auditRepository, Clock.systemUTC()).record(observed.get(), "UPDATE", "EMPLOYEE", "emp-1", Map.of(), Map.of(), null);
        var captor = org.mockito.ArgumentCaptor.forClass(AuditLog.class);
        verify(auditRepository).save(captor.capture());
        assertThat(captor.getValue().getActorId()).isEqualTo("admin-id");
        assertThat(captor.getValue().getActorRole()).isEqualTo("ADMIN");
    }

    @Test
    void employeeIdentityRequiresReciprocalActiveOwnership() {
        User user = user("employee-id", UserRole.EMPLOYEE);
        user.setEmployeeId("emp-1");
        when(users.findById("employee-id")).thenReturn(Optional.of(user));
        Employee employee = new Employee();
        employee.setId("emp-1");
        employee.setUserId("employee-id");
        employee.setEmail("EMPLOYEE@EXAMPLE.COM");
        employee.setEmploymentStatus(EmploymentStatus.ACTIVE);
        when(employees.findByUserId("employee-id")).thenReturn(Optional.of(employee));
        assertThat(filter.resolvePrincipal("employee-id", "employee").userId()).isEqualTo("employee-id");
        employee.setUserId("someone-else");
        assertThat(filter.resolvePrincipal("employee-id", "employee")).isNull();
        employee.setUserId("employee-id");
        employee.setEmploymentStatus(EmploymentStatus.INACTIVE);
        assertThat(filter.resolvePrincipal("employee-id", "employee")).isNull();
    }

    @Test
    void employeeRouteAcceptsOnlyLinkedActiveEmployeeAndRejectsJavaAuth() throws Exception {
        User user = user("employee-id", UserRole.EMPLOYEE);
        user.setEmployeeId("emp-1");
        when(users.findById("employee-id")).thenReturn(Optional.of(user));
        Employee employee = new Employee();
        employee.setId("emp-1"); employee.setUserId("employee-id");
        employee.setEmail("employee@example.com"); employee.setEmploymentStatus(EmploymentStatus.ACTIVE);
        when(employees.findByUserId("employee-id")).thenReturn(Optional.of(employee));

        MockHttpServletRequest attendance = new MockHttpServletRequest("GET", "/api/v1/attendance/me");
        attendance.addHeader("X-HRMS-Internal-Secret", SECRET);
        attendance.addHeader("X-HRMS-Internal-User-Id", "employee-id");
        attendance.addHeader("X-HRMS-Internal-Application", "employee");
        AtomicReference<AuthPrincipal> observed = new AtomicReference<>();
        filter.doFilter(attendance, new MockHttpServletResponse(), (req, res) ->
                observed.set((AuthPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal()));
        assertThat(observed.get().userId()).isEqualTo("employee-id");
        assertThat(observed.get().employeeId()).isEqualTo("emp-1");

        MockHttpServletRequest auth = new MockHttpServletRequest("POST", "/api/v1/auth/request-otp");
        auth.addHeader("X-HRMS-Internal-Secret", SECRET);
        auth.addHeader("X-HRMS-Internal-User-Id", "employee-id");
        auth.addHeader("X-HRMS-Internal-Application", "employee");
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);
        filter.doFilter(auth, response, chain);
        assertThat(response.getStatus()).isEqualTo(403);
        verifyNoInteractions(chain);
    }

    private void assertRejected() throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();
        filter.doFilter(request(), response, mock(FilterChain.class));
        assertThat(response.getStatus()).isEqualTo(401);
    }

    private static MockHttpServletRequest request() {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/admin/employees");
        request.addHeader("X-HRMS-Internal-Secret", SECRET);
        request.addHeader("X-HRMS-Internal-User-Id", "admin-id");
        request.addHeader("X-HRMS-Internal-Application", "admin");
        return request;
    }

    private static User user(String id, UserRole role) {
        User user = new User();
        user.setId(id);
        user.setEmail(role == UserRole.ADMIN ? "admin@example.com" : "employee@example.com");
        user.setNormalizedEmail(user.getEmail());
        user.setRole(role);
        user.setStatus(UserStatus.ACTIVE);
        return user;
    }
}
