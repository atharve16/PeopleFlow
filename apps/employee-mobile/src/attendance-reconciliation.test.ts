import { describe, expect, it } from "vitest";
import { operationMatches } from "./attendance-reconciliation";

const attendance = {
  id: "attendance-1", workDate: "2026-12-27", attendanceStatus: "INCOMPLETE" as const,
  totalWorkedMinutes: 0, totalBreakMinutes: 0, lateByMinutes: 0, overtimeMinutes: 0,
  activeSession: true,
  sessions: [{ sessionId: "session-1", checkInAt: "2026-12-27T09:00:00Z",
    checkOutAt: null, status: "OPEN" as const, checkInDistanceMeters: 10, checkOutDistanceMeters: 0 }],
};

describe("ambiguous punch reconciliation", () => {
  it("rejects a different operation even when attendance state looks similar", () => {
    expect(operationMatches("check-in", { action: "check-out", attendance })).toBe(false);
    expect(operationMatches("check-in", { action: "check-in", attendance })).toBe(true);
    expect(operationMatches("check-in", null)).toBe(false);
  });
});
