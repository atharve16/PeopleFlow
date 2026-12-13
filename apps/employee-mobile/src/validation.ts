import { ApiError } from "./errors";

export const LEAVE_TYPES = ["CL", "SL", "EL", "LWP", "CO"] as const;
export type LeaveType = typeof LEAVE_TYPES[number];
export const PUNCH_TYPES = ["CHECK_IN", "CHECK_OUT", "BOTH"] as const;
export type PunchType = typeof PUNCH_TYPES[number];

export const isoDate = (value: Date): string =>
  `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
export const isoTime = (value: Date): string =>
  `${String(value.getHours()).padStart(2, "0")}:${String(value.getMinutes()).padStart(2, "0")}`;
export const shortDate = (value?: string | null): string => (value ? value.slice(0, 10) : "—");
export const dateTime = (value?: string | null): string => (value ? new Date(value).toLocaleString() : "—");
export const money = (value: number): string =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(value);

export function validateLeave(
  input: { leaveType: string; startDate: string; endDate: string; reason: string },
  today = isoDate(new Date()),
): string | null {
  if (!LEAVE_TYPES.includes(input.leaveType as LeaveType)) return "Select a leave type.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(input.endDate)) {
    return "Select valid leave dates.";
  }
  if (input.startDate < today) return "Leave start date cannot be in the past.";
  if (input.endDate < input.startDate) return "End date cannot be earlier than start date.";
  if (!input.reason.trim()) return "Reason is required.";
  if (input.reason.trim().length > 500) return "Reason must be 500 characters or fewer.";
  return null;
}

export function validateCorrection(input: {
  attendanceDate: string;
  missingPunch: string;
  requestedCheckInTime?: string;
  requestedCheckOutTime?: string;
  requestedCheckOutDate?: string;
  reason: string;
}): string | null {
  if (!validIsoDate(input.attendanceDate)) return "Select an attendance date.";
  if (!PUNCH_TYPES.includes(input.missingPunch as PunchType)) return "Select a missing punch.";
  if (!input.reason.trim()) return "Reason is required.";
  if (input.reason.trim().length > 1000) return "Reason must be 1000 characters or fewer.";
  if (input.missingPunch !== "CHECK_OUT" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.requestedCheckInTime || "")) {
    return "Select a valid check-in time.";
  }
  if (input.missingPunch !== "CHECK_IN" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.requestedCheckOutTime || "")) {
    return "Select a valid check-out time.";
  }
  const outDate = input.requestedCheckOutDate ?? input.attendanceDate;
  if (input.missingPunch !== "CHECK_IN" && (!validIsoDate(outDate) || outDate < input.attendanceDate ||
      outDate > new Date(Date.UTC(Number(input.attendanceDate.slice(0, 4)), Number(input.attendanceDate.slice(5, 7)) - 1, Number(input.attendanceDate.slice(8, 10)) + 1)).toISOString().slice(0, 10))) {
    return "Check-out date must be the attendance date or following date.";
  }
  if (input.missingPunch === "BOTH" && input.requestedCheckInTime && input.requestedCheckOutTime &&
      outDate === input.attendanceDate && input.requestedCheckOutTime <= input.requestedCheckInTime) {
    return "Check-out must be later than check-in.";
  }
  return null;
}

function validIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function gpsRequest(coords: { latitude: number; longitude: number; accuracy: number | null }): {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
} {
  const { latitude, longitude, accuracy } = coords;
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new Error("Location could not be determined. Try again.");
  }
  if (accuracy === null || !Number.isFinite(accuracy) || accuracy <= 0 || accuracy > 1000) {
    throw new Error("GPS accuracy is too low. Move to an open area and try again.");
  }
  return { latitude, longitude, accuracyMeters: accuracy };
}

export function attendanceError(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return error instanceof Error ? error.message : "Attendance failed. Try again.";
  }
  if (error.status === 0 || error.code === "NETWORK_UNAVAILABLE") {
    return "No network connection. Check your internet and try again.";
  }
  switch (error.code) {
    case "OUTSIDE_GEOFENCE":
      return "You are outside your assigned office geofence. Move within the office perimeter and try again.";
    case "GPS_ACCURACY_TOO_LOW":
      return "GPS accuracy is too low for geofence verification. Move to an open area and try again.";
    case "NO_WORK_ASSIGNMENT":
      return error.message || "No valid work assignment applies now. Contact HR for your assigned shift and office.";
    case "NO_ACTIVE_CHECK_IN":
      return "No active check-in was found. Check in before checking out.";
    case "INVALID_ATTENDANCE_TRANSITION":
      return error.message || "Invalid attendance session transition.";
    case "CONFLICT":
      return error.message || "This attendance action conflicts with your current session state.";
    case "VALIDATION_ERROR":
      return error.message || "Some attendance details are invalid. Review and try again.";
    case "EMPLOYEE_INACTIVE":
      return "Your employee account is inactive. Contact HR.";
    case "UNAUTHORIZED":
      return "Your session expired. Sign in again.";
    case "FORBIDDEN":
      return "You are not authorized to perform this attendance action.";
    default:
      if (error.status >= 500) {
        return "The attendance service is temporarily unavailable. Try again shortly.";
      }
      return error.message;
  }
}
