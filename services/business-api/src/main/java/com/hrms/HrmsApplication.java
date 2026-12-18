package com.hrms;

import com.hrms.config.ApplicationProperties;
import com.hrms.config.EmployeeProperties;
import com.hrms.config.AttendanceProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.context.event.ApplicationStartedEvent;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.ApplicationListener;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
@EnableConfigurationProperties({ApplicationProperties.class, EmployeeProperties.class,
        AttendanceProperties.class})
public class HrmsApplication {

    public static void main(String[] args) {
        long start = System.nanoTime();
        SpringApplication app = new SpringApplication(HrmsApplication.class);
        app.addListeners((ApplicationListener<ApplicationStartedEvent>) event ->
                System.out.println("event=startup_phase phase=context_started elapsedMs=" + (System.nanoTime() - start) / 1_000_000));
        app.addListeners((ApplicationListener<ApplicationReadyEvent>) event ->
                System.out.println("event=startup_phase phase=application_ready elapsedMs=" + (System.nanoTime() - start) / 1_000_000));
        app.run(args);
    }
}
