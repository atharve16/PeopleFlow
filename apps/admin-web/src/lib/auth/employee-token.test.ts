import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { employeeSessionIdFromAccessToken, issueEmployeeAccessToken } from "./employee-token";

const sessionId = "507f1f77bcf86cd799439011";
const prior = process.env.EXPO_ACCESS_TOKEN_SECRET;
beforeEach(() => { process.env.EXPO_ACCESS_TOKEN_SECRET = "employee-test-secret-at-least-32-characters"; });
afterEach(() => { if (prior === undefined) delete process.env.EXPO_ACCESS_TOKEN_SECRET; else process.env.EXPO_ACCESS_TOKEN_SECRET = prior; });

describe("employee access tokens", () => {
  it("binds an employee session and rejects modified credentials", () => {
    const issued = issueEmployeeAccessToken(sessionId);
    expect(issued.expiresInSeconds).toBe(900);
    expect(employeeSessionIdFromAccessToken(issued.accessToken)).toBe(sessionId);
    expect(employeeSessionIdFromAccessToken(`${issued.accessToken}x`)).toBeNull();
    expect(employeeSessionIdFromAccessToken("Bearer " + issued.accessToken)).toBeNull();
  });
  it("does not issue access without a configured server secret", () => {
    delete process.env.EXPO_ACCESS_TOKEN_SECRET;
    expect(() => issueEmployeeAccessToken(sessionId)).toThrow("EXPO_ACCESS_TOKEN_SECRET");
  });
});
