import { describe, expect, it } from "vitest";
import { parseAttendanceStatus } from "./attendance-status";

describe("attendance status response", () => {
  it("accepts a valid empty status and optional legacy company fields", () => {
    expect(parseAttendanceStatus({ activeSession: false, attendance: null })).toEqual({
      activeSession: false, attendance: null, lastCheckInAt: null,
    });
  });
  it("rejects a successful envelope with missing or inconsistent attendance data", () => {
    for (const data of [null, {}, { activeSession: true, attendance: null },
      { activeSession: false, attendance: { id: "a", workDate: "bad", activeSession: false, sessions: [] } },
      { activeSession: false, attendance: null, companyDate: "bad" }]) {
      expect(() => parseAttendanceStatus(data)).toThrowError(/could not be verified/);
    }
  });
});
