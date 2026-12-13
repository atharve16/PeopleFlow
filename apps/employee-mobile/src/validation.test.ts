import { describe, expect, it } from "vitest";
import { gpsRequest, validateCorrection, validateLeave } from "./validation";

describe("employee forms", () => {
  it("applies the legacy leave date and reason rules", () => {
    const base = { leaveType: "CL", startDate: "2026-12-04", endDate: "2026-12-05", reason: "Family" };
    expect(validateLeave(base, "2026-12-04")).toBeNull();
    expect(validateLeave({ ...base, startDate: "2026-12-03" }, "2026-12-04")).toMatch(/past/);
    expect(validateLeave({ ...base, endDate: "2026-12-03" }, "2026-12-04")).toMatch(/earlier/);
    expect(validateLeave({ ...base, reason: " " }, "2026-12-04")).toMatch(/Reason/);
  });
  it("requires the missing attendance punch times and orders them", () => {
    const base = { attendanceDate: "2026-12-04", missingPunch: "BOTH", requestedCheckInTime: "09:00", requestedCheckOutTime: "18:00", reason: "Forgot device" };
    expect(validateCorrection(base)).toBeNull();
    expect(validateCorrection({ ...base, requestedCheckOutTime: "08:00" })).toMatch(/later/);
    expect(validateCorrection({ ...base, requestedCheckInTime: "" })).toMatch(/check-in/);
    expect(validateCorrection({ ...base, reason: " " })).toMatch(/Reason/);
    expect(validateCorrection({ ...base, requestedCheckOutTime: "00:39", requestedCheckOutDate: "2026-12-05" })).toBeNull();
    expect(validateCorrection({ ...base, requestedCheckOutTime: "00:39" })).toMatch(/later/);
    expect(validateCorrection({ ...base, requestedCheckOutDate: "2026-12-06" })).toMatch(/date/);
    expect(validateCorrection({ ...base, attendanceDate: "2026-02-30" })).toMatch(/date/);
    expect(validateCorrection({ ...base, missingPunch: "CHECK_IN", requestedCheckOutTime: "", requestedCheckInTime: "00:00" })).toBeNull();
    expect(validateCorrection({ ...base, missingPunch: "CHECK_OUT", requestedCheckInTime: "", requestedCheckOutTime: "18:00" })).toBeNull();
  });
  it("sends measured GPS evidence and rejects unreliable coordinates", () => {
    expect(gpsRequest({ latitude: 12.5, longitude: 77.5, accuracy: 15 })).toEqual({ latitude: 12.5, longitude: 77.5, accuracyMeters: 15 });
    expect(() => gpsRequest({ latitude: 91, longitude: 77.5, accuracy: 15 })).toThrow();
    expect(() => gpsRequest({ latitude: 12.5, longitude: 77.5, accuracy: null })).toThrow();
  });
});
