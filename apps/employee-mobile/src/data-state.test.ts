import { expect, it } from "vitest";
import { loadSection, settledSection, visibleState } from "./data-state";

it("hides a previous date or record as soon as the load scope changes", () => {
  const previous = { scope: '["2026-12-08",0]', data: { workDate: "2026-12-08" }, error: null, pending: false };
  expect(visibleState(previous, '["2026-12-09",0]')).toEqual({ data: null, error: null, pending: true });
  expect(visibleState(previous, '["2026-12-08",1]')).toEqual({ data: null, error: null, pending: true });
  expect(visibleState({ scope: '["2026-12-09",0]', data: null, error: "Offline", pending: false }, '["2026-12-09",0]')).toEqual({ data: null, error: "Offline", pending: false });
});

it("distinguishes a loaded empty monthly balance from a failed request", async () => {
  expect(await loadSection(async () => [])).toEqual({ data: [], error: null });
  expect(await loadSection(async () => { throw new Error("Monthly balance unavailable"); })).toEqual({ data: null, error: "Monthly balance unavailable" });
});

it("keeps successful dashboard sections separate from failures and true empty results", () => {
  expect(settledSection({ status: "fulfilled", value: [] })).toEqual({ data: [], error: null });
  expect(settledSection({ status: "rejected", reason: new Error("Offline") })).toEqual({ data: null, error: "Offline" });
});
