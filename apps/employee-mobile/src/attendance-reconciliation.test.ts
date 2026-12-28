import { describe, expect, it, vi } from "vitest";
import type { PendingPunch } from "./api";
import type { AttendanceStatus } from "./models";
import { ApiError } from "./errors";
import { classifyPunchReconciliation, punchBaseline, requiresPendingVerification, requiresPunchReconciliation, resolvePunchReconciliation } from "./attendance-reconciliation";

const date = "2026-12-27";
const empty: AttendanceStatus = { activeSession: false, attendance: null, lastCheckInAt: null, companyDate: date };
const active: AttendanceStatus = {
  activeSession: true, lastCheckInAt: `${date}T09:00:00Z`, companyDate: date,
  attendance: {
    id: "attendance-1", workDate: date, attendanceStatus: "INCOMPLETE", activeSession: true,
    totalWorkedMinutes: 0, totalBreakMinutes: 0, lateByMinutes: 0, overtimeMinutes: 0,
    sessions: [{ sessionId: "session-A", checkInAt: `${date}T09:00:00Z`, checkOutAt: null,
      status: "OPEN", checkInDistanceMeters: 10, checkOutDistanceMeters: 0 }],
  },
};
const closed: AttendanceStatus = {
  ...active, activeSession: false,
  attendance: { ...active.attendance!, activeSession: false,
    sessions: [{ ...active.attendance!.sessions[0], status: "COMPLETED", checkOutAt: `${date}T17:00:00Z` }] },
};
const pending = (mode: PendingPunch["mode"], before: AttendanceStatus, key = "different-key-123456"): PendingPunch =>
  ({ userId: "user-1", mode, key, workDate: date, baseline: punchBaseline(before) });

describe("punch reconciliation outcomes", () => {
  it("does not offer a replay when a pending check-in already sees an active session", () => {
    expect(requiresPendingVerification("check-in", "OPERATION_STATE_UNKNOWN", true)).toBe(true);
    expect(requiresPendingVerification("check-in", "OPERATION_NOT_FOUND_AND_STATE_UNCHANGED", true)).toBe(true);
    expect(requiresPendingVerification("check-in", "OPERATION_NOT_FOUND_AND_STATE_UNCHANGED", false)).toBe(false);
    expect(requiresPendingVerification(null, null, true)).toBe(false);
  });
  it("does not offer a replay when a pending check-out already sees a closed session", () => {
    expect(requiresPendingVerification("check-out", "OPERATION_STATE_UNKNOWN", false)).toBe(true);
    expect(requiresPendingVerification("check-out", "OPERATION_NOT_FOUND_AND_STATE_UNCHANGED", false)).toBe(true);
    expect(requiresPendingVerification("check-out", "OPERATION_NOT_FOUND_AND_STATE_UNCHANGED", true)).toBe(false);
  });
  it("A: resolves a competing check-in with another key without claiming this key succeeded", () => {
    expect(classifyPunchReconciliation(pending("check-in", empty), null, active))
      .toBe("OPERATION_SUPERSEDED_BY_ANOTHER_ACTION");
  });
  it("B: resolves a competing check-out with another key", () => {
    expect(classifyPunchReconciliation(pending("check-out", active), null, closed))
      .toBe("OPERATION_SUPERSEDED_BY_ANOTHER_ACTION");
  });
  it("C: confirms only the exact key after its committed response is lost", () => {
    expect(classifyPunchReconciliation(pending("check-in", empty, "committed-key-123456"),
      { action: "check-in", attendance: active.attendance! }, active))
      .toBe("EXACT_OPERATION_CONFIRMED");
  });
  it("D: retains the same key when no operation or state change is found", () => {
    expect(classifyPunchReconciliation(pending("check-in", empty), null, empty))
      .toBe("OPERATION_NOT_FOUND_AND_STATE_UNCHANGED");
  });
  it("E: retains the key when status is unavailable or belongs to another company date", () => {
    expect(classifyPunchReconciliation(pending("check-in", empty), null, null)).toBe("OPERATION_STATE_UNKNOWN");
    expect(classifyPunchReconciliation(pending("check-in", empty), null, { ...empty, companyDate: "2026-12-28" }))
      .toBe("OPERATION_STATE_UNKNOWN");
  });
  it("blocks a key reused for the other action", () => {
    expect(classifyPunchReconciliation(pending("check-in", empty),
      { action: "check-out", attendance: closed.attendance! }, closed))
      .toBe("OPERATION_KEY_ACTION_MISMATCH");
  });
  it("detects a later completed competing session even if activeSession is false again", () => {
    expect(classifyPunchReconciliation(pending("check-in", empty), null, closed))
      .toBe("OPERATION_SUPERSEDED_BY_ANOTHER_ACTION");
  });
  it("rechecks a losing check-in key before resolving the competing operation", async () => {
    const lookup = vi.fn().mockResolvedValue(null);
    const result = await resolvePunchReconciliation(pending("check-in", empty), lookup, async () => active);
    expect(result.outcome).toBe("OPERATION_SUPERSEDED_BY_ANOTHER_ACTION");
    expect(lookup).toHaveBeenCalledTimes(2);
  });
  it("rechecks a losing check-out key before resolving the competing operation", async () => {
    const lookup = vi.fn().mockResolvedValue(null);
    const result = await resolvePunchReconciliation(pending("check-out", active), lookup, async () => closed);
    expect(result.outcome).toBe("OPERATION_SUPERSEDED_BY_ANOTHER_ACTION");
    expect(lookup).toHaveBeenCalledTimes(2);
  });
  it("confirms an operation that commits between the first key lookup and status", async () => {
    const lookup = vi.fn().mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ action: "check-in", attendance: active.attendance });
    const readStatus = vi.fn().mockResolvedValue(active);
    const result = await resolvePunchReconciliation(pending("check-in", empty), lookup, readStatus);
    expect(result.outcome).toBe("EXACT_OPERATION_CONFIRMED");
    expect(readStatus).toHaveBeenCalledTimes(2);
  });
  it("retains an unrecorded key without an extra lookup", async () => {
    const lookup = vi.fn().mockResolvedValue(null);
    const result = await resolvePunchReconciliation(pending("check-in", empty), lookup, async () => empty);
    expect(result.outcome).toBe("OPERATION_NOT_FOUND_AND_STATE_UNCHANGED");
    expect(lookup).toHaveBeenCalledTimes(1);
  });
  it("leaves the operation unresolved if either authoritative request fails", async () => {
    await expect(resolvePunchReconciliation(pending("check-in", empty), async () => { throw new Error("offline"); },
      async () => active)).rejects.toThrow("offline");
    await expect(resolvePunchReconciliation(pending("check-in", empty), async () => null,
      async () => { throw new Error("status unavailable"); })).rejects.toThrow("status unavailable");
  });
  it("resolves a competing check-in after the company date advances using that day's record", async () => {
    const readWorkDate = vi.fn().mockResolvedValue(active.attendance);
    const result = await resolvePunchReconciliation(pending("check-in", empty), async () => null,
      async () => ({ ...empty, companyDate: "2026-12-28" }), readWorkDate);
    expect(result.outcome).toBe("OPERATION_SUPERSEDED_BY_ANOTHER_ACTION");
    expect(result.status.companyDate).toBe("2026-12-28");
    expect(result.relevantStatus.attendance?.workDate).toBe(date);
    expect(readWorkDate).toHaveBeenCalledWith(date);
  });
  it("keeps an old unrecorded operation distinct from today's status", async () => {
    const result = await resolvePunchReconciliation(pending("check-in", empty), async () => null,
      async () => ({ ...empty, companyDate: "2026-12-28" }), async () => null);
    expect(result.outcome).toBe("OPERATION_NOT_FOUND_AND_STATE_UNCHANGED");
    expect(result.status.companyDate).toBe("2026-12-28");
  });
  it("reconciles optimistic-lock and unique-index conflicts as well as lost responses", () => {
    expect(requiresPunchReconciliation(new ApiError(409, "CONFLICT", "The record changed concurrently"))).toBe(true);
    expect(requiresPunchReconciliation(new ApiError(409, "CONFLICT", "A unique database constraint rejected the request"))).toBe(true);
    expect(requiresPunchReconciliation(new ApiError(0, "REQUEST_TIMEOUT", "Response lost"))).toBe(true);
    expect(requiresPunchReconciliation(new ApiError(400, "VALIDATION_ERROR", "Invalid GPS"))).toBe(false);
  });
});
