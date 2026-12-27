import type { Attendance } from "./models";

export type PunchOperation = { action: "check-in" | "check-out"; attendance: Attendance };

export function operationMatches(mode: "check-in" | "check-out", operation: PunchOperation | null): boolean {
  return operation?.action === mode;
}

