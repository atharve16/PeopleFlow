import { afterEach, expect, it } from "vitest";
import { companyTodayIso, setCompanyTimeZone } from "./attendance-time";

afterEach(() => setCompanyTimeZone("Asia/Kolkata"));

it("uses the timezone supplied by the business API for company dates", () => {
  const instant = new Date("2026-12-27T22:00:00Z");
  setCompanyTimeZone("Asia/Kolkata");
  expect(companyTodayIso(instant)).toBe("2026-12-28");
  setCompanyTimeZone("UTC");
  expect(companyTodayIso(instant)).toBe("2026-12-27");
});
