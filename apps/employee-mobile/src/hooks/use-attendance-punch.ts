import { useCallback, useEffect, useRef, useState } from "react";
import * as Location from "expo-location";
import { useCheckInMutation, useCheckOutMutation } from "../query/hooks";
import { useQueryClient } from "@tanstack/react-query";
import { activeEmployeeUserId, business, clearPendingPunch, loadPendingPunch, newRequestId, savePendingPunch, type PendingPunch } from "../api";
import { companyTodayIso } from "../attendance-time";
import { operationMatches, type PunchOperation } from "../attendance-reconciliation";
import { ApiError } from "../errors";
import type { Attendance, AttendanceStatus } from "../models";
import { attendanceKeys } from "../query/keys";
import { attendanceError, gpsRequest } from "../validation";

export type PunchPhase = "idle" | "locating" | "submitting" | "reconciling";
let punchInProgress = false;

export function useAttendancePunch(statusData: AttendanceStatus | null) {
  const inFlight = useRef(false);
  const reconciliationInFlight = useRef(false);
  const unresolved = useRef<PendingPunch | null>(null);
  const [retryMode, setRetryMode] = useState<"check-in" | "check-out" | null>(null);
  const [restoringPending, setRestoringPending] = useState(true);
  const [storageBlocked, setStorageBlocked] = useState(false);
  const client = useQueryClient();
  const [phase, setPhase] = useState<PunchPhase>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [lastAccuracyMeters, setLastAccuracyMeters] = useState<number | null>(null);

  const checkInMutation = useCheckInMutation();
  const checkOutMutation = useCheckOutMutation();

  const reconcile = useCallback(async (pending: PendingPunch) => {
    if (activeEmployeeUserId() !== pending.userId) return null;
    if (reconciliationInFlight.current) return null;
    reconciliationInFlight.current = true;
    setPhase("reconciling");
    try {
      const operation = await business<PunchOperation | null>(`attendance/me/punches/${pending.key}`);
      if (activeEmployeeUserId() !== pending.userId) return null;
      const status = await business<AttendanceStatus>("attendance/me/status");
      if (activeEmployeeUserId() !== pending.userId) return null;
      client.setQueryData(attendanceKeys.myStatus(), status);
      if (operationMatches(pending.mode, operation) && operation) {
        client.setQueryData(attendanceKeys.myToday(operation.attendance.workDate), operation.attendance);
        if (status.attendance) client.setQueryData(attendanceKeys.myToday(status.attendance.workDate), status.attendance);
        void client.invalidateQueries({ queryKey: attendanceKeys.myHistories() });
        void client.invalidateQueries({ queryKey: attendanceKeys.myMonths() });
        await clearPendingPunch(pending.key);
        unresolved.current = null;
        setRetryMode(null);
        setErrorMessage(null);
        setSuccessMessage(pending.mode === "check-in" ? "Check-in confirmed." : "Check-out confirmed.");
        return operation.attendance;
      }
      if (operation) {
        setStorageBlocked(true);
        setErrorMessage("This punch key belongs to another action. Contact your administrator.");
        return null;
      }
      if (pending.workDate !== companyTodayIso()) {
        await clearPendingPunch(pending.key);
        unresolved.current = null;
        setRetryMode(null);
        setErrorMessage("The earlier punch was not recorded. Review attendance before starting a new action.");
        return null;
      }
      setErrorMessage("This punch is not recorded yet. Retry the same action safely.");
      return null;
    } catch {
      setErrorMessage("Attendance status is still unknown. Retry the same action to check safely.");
      return null;
    } finally {
      reconciliationInFlight.current = false;
      setPhase("idle");
    }
  }, [client]);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      try {
        const pending = await loadPendingPunch();
        if (!mounted || !pending) return;
        unresolved.current = pending;
        setRetryMode(pending.mode);
        await reconcile(pending);
      } catch {
        if (mounted) {
          setStorageBlocked(true);
          setErrorMessage("Saved punch state is unavailable. Attendance actions are paused.");
        }
      } finally {
        if (mounted) setRestoringPending(false);
      }
    })();
    return () => { mounted = false; };
  }, [reconcile]);

  useEffect(() => {
    const pending = unresolved.current;
    if (!pending || !statusData || restoringPending || inFlight.current) return;
    void reconcile(pending);
  }, [statusData, restoringPending, reconcile]);

  const clearFeedback = useCallback(() => {
    setErrorMessage(null);
    setSuccessMessage(null);
  }, []);

  const punch = useCallback(
    async (mode: "check-in" | "check-out"): Promise<Attendance | null> => {
      if (inFlight.current || restoringPending || storageBlocked) return null;
      if (punchInProgress) {
        setErrorMessage("An attendance action is already in progress.");
        return null;
      }
      if (unresolved.current && unresolved.current.mode !== mode) {
        setErrorMessage("Confirm the previous attendance action before starting a different one.");
        return null;
      }
      if (unresolved.current && unresolved.current.workDate !== companyTodayIso()) {
        setErrorMessage("The previous punch is from another day. Confirm its result before starting a new action.");
        return null;
      }
      const actorUserId = activeEmployeeUserId();
      if (!actorUserId || (unresolved.current && unresolved.current.userId !== actorUserId)) {
        setErrorMessage("The signed-in account changed. Sign in again before punching.");
        return null;
      }
      inFlight.current = true;
      punchInProgress = true;
      setErrorMessage(null);
      setSuccessMessage(null);
      setPhase("locating");

      try {
        const servicesEnabled = await Location.hasServicesEnabledAsync();
        if (!servicesEnabled) {
          throw new Error("Device location services are turned off. Enable GPS / Location and try again.");
        }

        const existingPerm = await Location.getForegroundPermissionsAsync();
        let status = existingPerm.status;
        if (status !== "granted") {
          const requested = await Location.requestForegroundPermissionsAsync();
          status = requested.status;
          if (status !== "granted") {
            throw new Error(
              requested.canAskAgain === false
                ? "Location permission was denied. Enable precise location permission for PeopleFlow in your device Settings."
                : "Location permission is required to verify your office geofence.",
            );
          }
        }

        const position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });

        const payload = gpsRequest(position.coords);
        if (activeEmployeeUserId() !== actorUserId)
          throw new ApiError(401, "SESSION_CHANGED", "The signed-in account changed during this punch.");
        setLastAccuracyMeters(Math.round(payload.accuracyMeters));
        setPhase("submitting");

        const pending = unresolved.current ?? { userId: actorUserId, mode, key: newRequestId(), workDate: companyTodayIso() };
        if (!unresolved.current) {
          await savePendingPunch(mode, pending.key, pending.workDate);
          if (activeEmployeeUserId() !== actorUserId) {
            await clearPendingPunch(pending.key);
            throw new ApiError(401, "SESSION_CHANGED", "The signed-in account changed during this punch.");
          }
          unresolved.current = pending;
        }
        const idempotencyKey = pending.key;
        const result =
          mode === "check-in"
            ? await checkInMutation.mutateAsync({ ...payload, idempotencyKey })
            : await checkOutMutation.mutateAsync({ ...payload, idempotencyKey });

        try { await clearPendingPunch(idempotencyKey); }
        catch { setErrorMessage("Punch recorded, but saved retry state could not be cleared. It will be checked next time."); }
        unresolved.current = null;
        setRetryMode(null);

        const officeName = result.officeSnapshot?.name;
        setSuccessMessage(
          mode === "check-in"
            ? `Checked in successfully${officeName ? ` at ${officeName}` : ""}.`
            : `Checked out successfully${officeName ? ` from ${officeName}` : ""}.`,
        );
        return result;
      } catch (err) {
        if (err instanceof ApiError && (err.status === 0 || err.status === 409 || err.status >= 500 || err.code === "UNREADABLE_RESPONSE")) {
          const pending = unresolved.current;
          if (pending) {
            setRetryMode(mode);
            return await reconcile(pending);
          }
        }
        if (unresolved.current) {
          const key = unresolved.current.key;
          try { await clearPendingPunch(key); unresolved.current = null; setRetryMode(null); }
          catch { setStorageBlocked(true); setErrorMessage("Saved punch state could not be cleared. Attendance actions are paused."); return null; }
        }
        setErrorMessage(attendanceError(err));
        return null;
      } finally {
        setPhase("idle");
        inFlight.current = false;
        punchInProgress = false;
      }
    },
    [checkInMutation, checkOutMutation, reconcile, restoringPending, storageBlocked],
  );

  return {
    punch,
    phase,
    isPending: restoringPending || storageBlocked || phase !== "idle" || checkInMutation.isPending || checkOutMutation.isPending,
    errorMessage,
    successMessage,
    lastAccuracyMeters,
    retryMode,
    clearFeedback,
  };
}
