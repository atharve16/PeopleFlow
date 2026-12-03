package com.hrms.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Contact;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    private static final String GATEWAY_SCHEME = "gatewaySecret";

    @Bean
    OpenAPI hrmsOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("HRMS REST API")
                        .version("v1")
                        .description("Employee attendance, leave, geofencing, notifications, and payroll API")
                        .contact(new Contact().name("HRMS Platform Team")))
                .components(new Components().addSecuritySchemes(GATEWAY_SCHEME,
                        new SecurityScheme()
                                .name("X-HRMS-Internal-Secret")
                                .in(SecurityScheme.In.HEADER)
                                .type(SecurityScheme.Type.APIKEY)))
                .addSecurityItem(new SecurityRequirement().addList(GATEWAY_SCHEME));
    }
}
