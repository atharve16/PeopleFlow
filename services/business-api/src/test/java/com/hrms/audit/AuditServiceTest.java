package com.hrms.audit;

import com.hrms.audit.entity.AuditLog;
import com.hrms.audit.repository.AuditLogRepository;
import com.hrms.audit.service.AuditService;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.Clock;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class AuditServiceTest {
    @Test
    void systemRecoveryUsesExplicitSystemActor() {
        AuditLogRepository repository = mock(AuditLogRepository.class);
        AuditService service = new AuditService(repository, Clock.systemUTC());
        service.recordSystem("ATTENDANCE_AUTO_CLOSE_MIDNIGHT", "ATTENDANCE", "record-1",
                Map.of(), Map.of("status", "HALF_DAY"), "automatic closure");
        ArgumentCaptor<AuditLog> saved = ArgumentCaptor.forClass(AuditLog.class);
        verify(repository).save(saved.capture());
        assertThat(saved.getValue().getActorId()).isEqualTo("SYSTEM");
        assertThat(saved.getValue().getActorRole()).isEqualTo("SYSTEM");
        assertThat(saved.getValue().getAction()).isEqualTo("ATTENDANCE_AUTO_CLOSE_MIDNIGHT");
    }
}
