package com.hrms.common.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.mongo.MongoClientSettingsBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Duration;
import java.util.concurrent.TimeUnit;

@Configuration
public class MongoPoolConfig {
    @Bean
    MongoClientSettingsBuilderCustomizer mongoPoolSettings(
            @Value("${MONGODB_MIN_POOL_SIZE:2}") int minPool,
            @Value("${MONGODB_MAX_POOL_SIZE:30}") int maxPool,
            @Value("${MONGODB_MAX_WAIT_TIME:5s}") Duration maxWait,
            @Value("${MONGODB_SERVER_SELECTION_TIMEOUT:5s}") Duration serverSelection,
            @Value("${MONGODB_SOCKET_TIMEOUT:20s}") Duration socketTimeout) {
        if (minPool < 0 || maxPool < 1 || minPool > maxPool) throw new IllegalArgumentException("Invalid MongoDB pool size");
        if (maxWait.isNegative() || maxWait.isZero() || serverSelection.isNegative() || serverSelection.isZero()
                || socketTimeout.isNegative() || socketTimeout.isZero()) throw new IllegalArgumentException("MongoDB timeouts must be positive");
        return builder -> {
            builder.applyToConnectionPoolSettings(pool -> pool.minSize(minPool).maxSize(maxPool)
                    .maxWaitTime(maxWait.toMillis(), TimeUnit.MILLISECONDS));
            builder.applyToClusterSettings(cluster -> cluster.serverSelectionTimeout(serverSelection.toMillis(), TimeUnit.MILLISECONDS));
            builder.applyToSocketSettings(socket -> socket.readTimeout(socketTimeout.toMillis(), TimeUnit.MILLISECONDS));
        };
    }
}
