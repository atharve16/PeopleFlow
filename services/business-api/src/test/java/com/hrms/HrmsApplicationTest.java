package com.hrms;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "spring.data.mongodb.auto-index-creation=false",
        "management.health.mongo.enabled=false",
        "management.endpoint.health.validate-group-membership=false",
        "app.gateway.shared-secret=local-test-shared-secret-at-least-32-characters"
})
@AutoConfigureMockMvc
class HrmsApplicationTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void startsApplicationAndExposesStandardHealthResponse() throws Exception {
        mockMvc.perform(get("/actuator/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));
    }

    @Test
    void deniesUnconfiguredApiRoutesByDefault() throws Exception {
        mockMvc.perform(get("/api/v1/private-probe"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void doesNotExposeInternalOpenApiDocument() throws Exception {
        mockMvc.perform(get("/v3/api-docs"))
                .andExpect(status().isForbidden());
    }
}
