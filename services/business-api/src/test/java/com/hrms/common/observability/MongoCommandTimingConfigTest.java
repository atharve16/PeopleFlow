package com.hrms.common.observability;

import ch.qos.logback.classic.Logger;
import com.mongodb.MongoClientSettings;
import com.mongodb.event.CommandFailedEvent;
import com.mongodb.event.ConnectionCheckOutFailedEvent;
import java.util.concurrent.TimeUnit;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class MongoCommandTimingConfigTest {
    @Test
    void registersDriverListenersForFailedEvents() {
        var builder = MongoClientSettings.builder();
        new MongoCommandTimingConfig().mongoCommandTiming().customize(builder);
        var settings = builder.build();
        assertThat(settings.getCommandListeners()).hasSize(1);
        assertThat(settings.getConnectionPoolSettings().getConnectionPoolListeners()).hasSize(1);
        CommandFailedEvent command = mock(CommandFailedEvent.class);
        when(command.getCommandName()).thenReturn("find");
        when(command.getElapsedTime(TimeUnit.MILLISECONDS)).thenReturn(7L);
        ConnectionCheckOutFailedEvent checkout = mock(ConnectionCheckOutFailedEvent.class);
        when(checkout.getElapsedTime(TimeUnit.MILLISECONDS)).thenReturn(9L);
        settings.getCommandListeners().get(0).commandFailed(command);
        settings.getConnectionPoolSettings().getConnectionPoolListeners().get(0).connectionCheckOutFailed(checkout);
    }

    @Test
    void reportsSlowAndFailedOperationsWithOnlyCurrentRequestId() {
        Logger logger = (Logger) LoggerFactory.getLogger(MongoCommandTimingConfig.class);
        ListAppender<ILoggingEvent> events = new ListAppender<>();
        events.start();
        logger.addAppender(events);
        try {
            MDC.put("requestId", "request-a");
            MongoCommandTimingConfig.logCheckout(249, false);
            MongoCommandTimingConfig.logCommand("find", 250, false);
            MongoCommandTimingConfig.logCheckout(251, false);
            assertThat(events.list).hasSize(2);
            assertThat(events.list.get(0).getFormattedMessage()).contains("request-a", "find", "250");
            MDC.remove("requestId");
            MongoCommandTimingConfig.logCommand("aggregate", 1, true);
            assertThat(events.list).hasSize(3);
            assertThat(events.list.get(2).getFormattedMessage()).contains("requestId=null", "failed=true");
            assertThat(events.list.get(2).getFormattedMessage()).doesNotContain("request-a");
        } finally {
            MDC.remove("requestId");
            logger.detachAppender(events);
            events.stop();
        }
    }
}
