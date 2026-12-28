package com.hrms.attendance;

import com.hrms.attendance.dto.AttendanceSearch;
import com.hrms.attendance.dto.GpsRequest;
import com.hrms.attendance.dto.AttendanceSummaryResponse;
import com.hrms.attendance.model.AttendanceRecord;
import com.hrms.attendance.model.AttendanceStatus;
import com.hrms.attendance.model.AttendanceSession;
import com.hrms.attendance.model.SessionStatus;
import com.hrms.attendance.repository.AttendanceRepository;
import com.hrms.attendance.service.AttendanceCalculationService;
import com.hrms.attendance.service.AttendanceScheduleService;
import com.hrms.attendance.service.AttendanceService;
import com.hrms.attendance.service.GeofenceService;
import com.hrms.audit.service.AuditService;
import com.hrms.common.exceptions.ApiException;
import com.hrms.common.utils.CompanyTimeProvider;
import com.hrms.config.AttendanceProperties;
import com.hrms.employee.repository.EmployeeRepository;
import com.hrms.employee.model.Employee;
import com.hrms.employee.model.EmploymentStatus;
import com.hrms.auth.security.AuthPrincipal;
import com.hrms.auth.entity.UserRole;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;

import java.time.LocalDate;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class AttendanceServiceTest {
    @Test
    void repeatedPunchKeyReturnsRecordedStateWithoutAnotherWriteOrGpsCheck() {
        AttendanceRepository records = mock(AttendanceRepository.class);
        EmployeeRepository employees = mock(EmployeeRepository.class);
        Employee employee = new Employee();
        employee.setId("employee-1");
        employee.setUserId("user-1");
        employee.setEmploymentStatus(EmploymentStatus.ACTIVE);
        when(employees.findByUserId("user-1")).thenReturn(Optional.of(employee));
        AttendanceRecord record = new AttendanceRecord();
        record.setEmployeeId("employee-1");
        record.setWorkDate(LocalDate.of(2026, 12, 27));
        AttendanceSession session = new AttendanceSession();
        session.setCheckInRequestId("request-key-123456");
        session.getPunchRequestIds().add("request-key-123456");
        record.setSessions(List.of(session));
        when(records.findByEmployeeIdAndPunchRequestId("employee-1", "request-key-123456"))
                .thenReturn(Optional.of(record));
        GeofenceService geofence = mock(GeofenceService.class);
        AttendanceService service = new AttendanceService(records, employees,
                mock(AttendanceScheduleService.class), geofence,
                mock(AttendanceCalculationService.class), mock(CompanyTimeProvider.class),
                mock(AuditService.class), new AttendanceProperties(120, 240, 240, 24));
        AuthPrincipal principal = new AuthPrincipal("user-1", "employee@example.com", UserRole.EMPLOYEE);
        GpsRequest gps = new GpsRequest(12.0, 77.0, 10.0);

        assertThat(service.checkIn(principal, gps, "request-key-123456").workDate())
                .isEqualTo(LocalDate.of(2026, 12, 27));
        assertThat(service.punchOperation(new AuthPrincipal("user-1", "employee@example.com", UserRole.EMPLOYEE, "employee-1"),
                "request-key-123456").orElseThrow().action()).isEqualTo("check-in");
        assertThat(service.punchOperation(new AuthPrincipal("other", "other@example.com", UserRole.EMPLOYEE, "other-employee"),
                "request-key-123456")).isEmpty();
        assertThatThrownBy(() -> service.checkOut(principal, gps, "request-key-123456"))
                .isInstanceOf(ApiException.class);
        verify(records, never()).save(any());
        verifyNoInteractions(geofence);
    }
    @Test
    void statusReadsOnlyTodaysRecordOnceAndNeverRunsClosure() {
        AttendanceRepository records = mock(AttendanceRepository.class);
        EmployeeRepository employees = mock(EmployeeRepository.class);
        CompanyTimeProvider time = mock(CompanyTimeProvider.class);
        LocalDate today = LocalDate.of(2026, 12, 27);
        Employee employee = new Employee();
        employee.setId("employee-1");
        employee.setUserId("user-1");
        employee.setEmploymentStatus(EmploymentStatus.ACTIVE);
        when(employees.findByUserId("user-1")).thenReturn(Optional.of(employee));
        when(time.companyDate()).thenReturn(today);
        when(time.companyZoneId()).thenReturn(ZoneId.of("Asia/Kolkata"));
        AttendanceService service = new AttendanceService(records, employees,
                mock(AttendanceScheduleService.class), mock(GeofenceService.class),
                mock(AttendanceCalculationService.class), time, mock(AuditService.class),
                new AttendanceProperties(120, 240, 240, 24));
        AuthPrincipal principal = new AuthPrincipal("user-1", "employee@example.com", UserRole.EMPLOYEE);

        when(records.findByEmployeeIdAndWorkDate("employee-1", today)).thenReturn(Optional.empty());
        assertThat(service.status(principal).attendance()).isNull();
        AttendanceRecord record = new AttendanceRecord();
        record.setWorkDate(today);
        AttendanceSession session = new AttendanceSession();
        session.setStatus(SessionStatus.OPEN);
        session.setCheckInAt(Instant.parse("2026-12-27T09:00:00Z"));
        record.setSessions(List.of(session));
        when(records.findByEmployeeIdAndWorkDate("employee-1", today)).thenReturn(Optional.of(record));
        assertThat(service.status(principal).activeSession()).isTrue();
        assertThat(service.status(principal).lastCheckInAt()).isEqualTo("2026-12-27T09:00:00Z");
        assertThat(service.status(principal).companyDate()).isEqualTo("2026-12-27");
        assertThat(service.status(principal).companyTimeZone()).isEqualTo("Asia/Kolkata");
        verify(records, times(5)).findByEmployeeIdAndWorkDate("employee-1", today);
        verifyNoMoreInteractions(records);
    }

    @Test
    void statusReusesEmployeeIdVerifiedByJavaGatewayFilter() {
        AttendanceRepository records = mock(AttendanceRepository.class);
        EmployeeRepository employees = mock(EmployeeRepository.class);
        CompanyTimeProvider time = mock(CompanyTimeProvider.class);
        LocalDate today = LocalDate.of(2026, 12, 27);
        when(time.companyDate()).thenReturn(today);
        when(time.companyZoneId()).thenReturn(ZoneId.of("UTC"));
        AttendanceService service = new AttendanceService(records, employees,
                mock(AttendanceScheduleService.class), mock(GeofenceService.class),
                mock(AttendanceCalculationService.class), time, mock(AuditService.class),
                new AttendanceProperties(120, 240, 240, 24));
        AuthPrincipal verified = new AuthPrincipal("user-1", "employee@example.com", UserRole.EMPLOYEE, "employee-1");

        assertThat(service.status(verified).activeSession()).isFalse();
        assertThat(service.status(verified).companyTimeZone()).isEqualTo("UTC");
        verifyNoInteractions(employees);
        verify(records, times(2)).findByEmployeeIdAndWorkDate("employee-1", today);
    }
    @Test
    void returnsZeroSummaryForEmptyCollection() {
        AttendanceRepository records = mock(AttendanceRepository.class);
        when(records.search(any())).thenReturn(new PageImpl<>(List.of()));
        AttendanceService service = service(records);

        AttendanceSummaryResponse summary = service.summary(search(
                LocalDate.of(2026, 11, 14), LocalDate.of(2026, 11, 14)));

        assertThat(summary).isEqualTo(new AttendanceSummaryResponse(0, 0, 0, 0, 0, 0, 0, 0));
    }

    @Test
    void aggregatesStatusesAndHandlesRecordsWithNoSessions() {
        AttendanceRecord present = new AttendanceRecord();
        present.setAttendanceStatus(AttendanceStatus.PRESENT);
        present.setTotalWorkedMinutes(480);
        present.setLateByMinutes(5);
        present.setOvertimeMinutes(20);
        present.setSessions(null);
        AttendanceRecord partial = new AttendanceRecord();
        partial.setAttendanceStatus(AttendanceStatus.PARTIAL);
        partial.setTotalWorkedMinutes(120);
        partial.setEarlyDepartureByMinutes(30);
        AttendanceRecord incomplete = new AttendanceRecord();
        incomplete.setAttendanceStatus(AttendanceStatus.INCOMPLETE);

        AttendanceRepository records = mock(AttendanceRepository.class);
        when(records.search(any())).thenReturn(new PageImpl<>(List.of(present, partial, incomplete)));
        AttendanceSummaryResponse summary = service(records).summary(search(null, null));

        assertThat(summary.totalRecords()).isEqualTo(3);
        assertThat(summary.presentCount()).isEqualTo(1);
        assertThat(summary.partialCount()).isEqualTo(1);
        assertThat(summary.incompleteCount()).isEqualTo(1);
        assertThat(summary.totalWorkedMinutes()).isEqualTo(600);
        assertThat(summary.totalLateMinutes()).isEqualTo(5);
        assertThat(summary.totalEarlyDepartureMinutes()).isEqualTo(30);
        assertThat(summary.totalOvertimeMinutes()).isEqualTo(20);
        assertThat(present.getSessions()).isEmpty();
    }

    @Test
    void rejectsReversedDateRangeBeforeQueryingMongo() {
        AttendanceRepository records = mock(AttendanceRepository.class);
        AttendanceService service = service(records);

        assertThatThrownBy(() -> service.summary(search(
                LocalDate.of(2026, 11, 15), LocalDate.of(2026, 11, 14))))
                .isInstanceOf(ApiException.class)
                .hasMessage("toDate cannot be earlier than fromDate");
        verifyNoInteractions(records);
    }

    private static AttendanceSearch search(LocalDate from, LocalDate to) {
        return new AttendanceSearch(null, null, null, null, null, null, from, to,
                0, 100, "workDate", "desc");
    }

    private static AttendanceService service(AttendanceRepository records) {
        return new AttendanceService(records, mock(EmployeeRepository.class),
                mock(AttendanceScheduleService.class), mock(GeofenceService.class),
                mock(AttendanceCalculationService.class), mock(CompanyTimeProvider.class),
                mock(AuditService.class), new AttendanceProperties(120, 240, 240, 24));
    }
}
