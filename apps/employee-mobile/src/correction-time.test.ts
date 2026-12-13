import { describe, expect, it } from "vitest";
import { correctionPickerValue } from "./correction-time";

describe("correction time picker", () => {
  it("does not initialize an empty time from the device clock", () => {
    expect(correctionPickerValue("", new Date("2026-12-04T00:39:00Z"))).toBeNull();
    expect(correctionPickerValue("25:00")).toBeNull();
  });
  it("preserves edited check-in, check-out, and midnight values", () => {
    for (const value of ["09:15", "18:30", "00:00"]) {
      const selected = correctionPickerValue(value);
      expect(selected?.getHours()).toBe(Number(value.slice(0, 2)));
      expect(selected?.getMinutes()).toBe(Number(value.slice(3, 5)));
    }
  });
});
