package com.hrms.common.observability;

import com.mongodb.event.CommandFailedEvent;
import com.mongodb.event.CommandListener;
import com.mongodb.event.CommandSucceededEvent;
import com.mongodb.event.ConnectionCheckOutFailedEvent;
import com.mongodb.event.ConnectionCheckedOutEvent;
import com.mongodb.event.ConnectionPoolListener;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.boot.autoconfigure.mongo.MongoClientSettingsBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.concurrent.TimeUnit;

@Configuration
public class MongoCommandTimingConfig {
    private static final Logger log = LoggerFactory.getLogger(MongoCommandTimingConfig.class);
    private static final long SLOW_MS = 250;

    @Bean
    MongoClientSettingsBuilderCustomizer mongoCommandTiming() {
        return builder -> {
            builder.applyToConnectionPoolSettings(pool -> pool.addConnectionPoolListener(new ConnectionPoolListener() {
                @Override public void connectionCheckedOut(ConnectionCheckedOutEvent event) {
                    logCheckout(event.getElapsedTime(TimeUnit.MILLISECONDS), false);
                }
                @Override public void connectionCheckOutFailed(ConnectionCheckOutFailedEvent event) {
                    logCheckout(event.getElapsedTime(TimeUnit.MILLISECONDS), true);
                }
            }));
            builder.addCommandListener(new CommandListener() {
                @Override public void commandSucceeded(CommandSucceededEvent event) {
                    logCommand(event.getCommandName(), event.getElapsedTime(TimeUnit.MILLISECONDS), false);
                }
                @Override public void commandFailed(CommandFailedEvent event) {
                    logCommand(event.getCommandName(), event.getElapsedTime(TimeUnit.MILLISECONDS), true);
                }
            });
        };
    }

    static void logCheckout(long durationMs, boolean failed) {
        if (failed || durationMs >= SLOW_MS) {
            log.info("event=mongo_checkout requestId={} durationMs={} failed={}",
                    MDC.get("requestId"), durationMs, failed);
        }
    }

    static void logCommand(String command, long durationMs, boolean failed) {
        if (failed || durationMs >= SLOW_MS) {
            log.info("event=mongo_command requestId={} command={} durationMs={} failed={}",
                    MDC.get("requestId"), command, durationMs, failed);
        }
    }
}
