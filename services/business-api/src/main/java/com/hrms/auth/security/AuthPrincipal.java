package com.hrms.auth.security;

import com.hrms.auth.entity.UserRole;

import java.security.Principal;

public record AuthPrincipal(String userId, String normalizedEmail, UserRole role, String employeeId) implements Principal {
    public AuthPrincipal(String userId, String normalizedEmail, UserRole role) {
        this(userId, normalizedEmail, role, null);
    }
    @Override
    public String getName() {
        return userId;
    }
}
