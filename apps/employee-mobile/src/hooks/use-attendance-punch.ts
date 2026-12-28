import { useCallback, useEffect, useRef, useState } from "react";
import * as Location from "expo-location";
import { useCheckInMutation, useCheckOutMutation } from "../query/hooks";
import { useQueryClient } from "@tanstack/react-query";
import { activeEmployeeUserId, archivePendingPunch, business, clearArchivedPunch, clearPendingPunch,
  loadArchivedPunches, loadPendingPunch, newRequestId, savePendingPunch, type PendingPunch } from "../api";
import { companyTodayIso, setCompanyTimeZone } from "../attendance-time";
import { operationMatches, punchBaseline, requiresPunchReconciliation, resolvePunchReconciliation, type PunchOperation } from "../attendance-reconciliation";
import type { ReconciliationOutcome } from "../attendance-reconciliation";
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
  const [reconciliationOutcome, setReconciliationOutcome] = useState<ReconciliationOutcome | null>(null);
  const lastAutoReconcileAt = useRef(0);
  const archiveScanned = useRef(false);
  const [restoringPending, setRestoringPending] = useState(true);
  const [storageBlocked, setStorageBlocked] = useState(false);
  const client = useQueryClient();
  const [phase, setPhase] = useState<PunchPhase>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [lastAccuracyMeters, setLastAccuracyMeters] = useState<number | null>(null);

  const checkInMutation = useCheckInMutation();
  const checkOutMutation = useCheckOutMutation();
  const statusAvailable = Boolean(statusData);

  const reconcile = useCallback(async (pending: PendingPunch) => {
    if (activeEmployeeUserId() !== pending.userId) return null;
    if (reconciliationInFlight.current) return null;
    reconciliationInFlight.current = true;
    lastAutoReconcileAt.current = Date.now();
    setPhase("reconciling");
    try {
      const { operation, status, relevantStatus, outcome } = await resolvePunchReconciliation(pending,
        (key) => business<PunchOperation | null>(`attendance/me/punches/${key}`),
        () => business<AttendanceStatus>("attendance/me/status"),
        (date) => business<Attendance | null>(`attendance/me?date=${date}`));
      if (activeEmployeeUserId() !== pending.userId) return null;
      setReconciliationOutcome(outcome);
      await client.cancelQueries({ queryKey: attendanceKeys.myStatus() });
      if (activeEmployeeUserId() !== pending.userId) return null;
      setCompanyTimeZone(status.companyTimeZone);
      client.setQueryData(attendanceKeys.myStatus(), status);
      if (outcome === "EXACT_OPERATION_CONFIRMED" && operation) {
        client.setQueryData(attendanceKeys.myToday(operation.attendance.workDate), operation.attendance);
        if (status.attendance) client.setQueryData(attendanceKeys.myToday(status.attendance.workDate), status.attendance);
        void client.invalidateQueries({ queryKey: attendanceKeys.myHistories() });
        void client.invalidateQueries({ queryKey: attendanceKeys.myMonths() });
        await clearPendingPunch(pending.key, pending.userId);
        unresolved.current = null;
        setRetryMode(null);
        setErrorMessage(null);
        setSuccessMessage(pending.mode === "check-in" ? "Check-in confirmed." : "Check-out confirmed.");
        return operation.attendance;
      }
      if (outcome === "OPERATION_KEY_ACTION_MISMATCH") {
        setStorageBlocked(true);
        setErrorMessage("This punch key belongs to another action. Contact your administrator.");
        return null;
      }
      if (outcome === "OPERATION_SUPERSEDED_BY_ANOTHER_ACTION") {
        if (status.attendance) client.setQueryData(attendanceKeys.myToday(status.attendance.workDate), status.attendance);
        if (relevantStatus.attendance) client.setQueryData(attendanceKeys.myToday(relevantStatus.attendance.workDate), relevantStatus.attendance);
        void client.invalidateQueries({ queryKey: attendanceKeys.myHistories() });
        void client.invalidateQueries({ queryKey: attendanceKeys.myMonths() });
        await archivePendingPunch(pending.key, pending.userId);
        unresolved.current = null;
        setRetryMode(null);
        setErrorMessage(pending.mode === "check-in"
          ? "Another check-in is recorded. This device's key was not found; it is saved for later verification."
          : "Another check-out is recorded. This device's key was not found; it is saved for later verification.");
        return null;
      }
      if (outcome === "OPERATION_NOT_FOUND_AND_STATE_UNCHANGED" && status.companyDate &&
          status.companyDate !== pending.workDate) {
        await archivePendingPunch(pending.key, pending.userId);
        unresolved.current = null;
        setRetryMode(null);
        setErrorMessage("The previous day's punch was not found. Its key is saved for later verification; review that day's attendance.");
        return null;
      }
      setErrorMessage(outcome === "OPERATION_STATE_UNKNOWN"
        ? "The previous punch could not be resolved. Its key is saved; refresh attendance when connected."
        : "This punch is not recorded yet. Retry the same action safely.");
      return null;
    } catch (error) {
      setReconciliationOutcome("OPERATION_STATE_UNKNOWN");
      console.warn("event=attendance_reconciliation_failed", {
        code: error instanceof ApiError ? error.code : "UNEXPECTED_ERROR",
        status: error instanceof ApiError ? error.status : null,
        type: error instanceof Error ? error.name : typeof error,
      });
      setErrorMessage("The previous punch could not be verified. Check your connection, then verify it again. Its key is saved.");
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
    if (restoringPending || storageBlocked || !statusAvailable || archiveScanned.current) return;
    let mounted = true;
    const timer = setTimeout(() => { archiveScanned.current = true; void (async () => {
      try {
        const archived = await loadArchivedPunches();
        if (archived.length && !unresolved.current)
          setErrorMessage("An earlier punch is still unconfirmed. Review that day's attendance.");
        for (const pending of archived) {
          if (!mounted || activeEmployeeUserId() !== pending.userId) return;
          const operation = await business<PunchOperation | null>(`attendance/me/punches/${pending.key}`);
          if (!mounted || activeEmployeeUserId() !== pending.userId) return;
          if (!operation) continue;
          if (!operationMatches(pending.mode, operation)) {
            setStorageBlocked(true);
            setErrorMessage("A saved punch key belongs to another action. Contact your administrator.");
            return;
          }
          await clearArchivedPunch(pending.key, pending.userId);
          client.setQueryData(attendanceKeys.myToday(operation.attendance.workDate), operation.attendance);
          void client.invalidateQueries({ queryKey: attendanceKeys.myHistories() });
          void client.invalidateQueries({ queryKey: attendanceKeys.myMonths() });
          void client.invalidateQueries({ queryKey: attendanceKeys.myStatus() });
          setSuccessMessage("An earlier attendance punch was confirmed.");
        }
        if (archived.length && !(await loadArchivedPunches()).length && !unresolved.current)
          setErrorMessage(null);
      } catch (error) {
        if (mounted && error instanceof ApiError && error.code === "PENDING_PUNCH_CORRUPT") {
          setStorageBlocked(true);
          setErrorMessage("Saved punch history is unreadable. Attendance actions are paused.");
        }
      }
    })(); }, 10_000);
    return () => { mounted = false; clearTimeout(timer); };
  }, [restoringPending, storageBlocked, statusAvailable, client]);

  useEffect(() => {
    const pending = unresolved.current;
    if (!pending || !statusData || restoringPending || inFlight.current ||
        Date.now() - lastAutoReconcileAt.current < 15_000) return;
    void reconcile(pending);
  }, [statusData, restoringPending, reconcile]);

  const clearFeedback = useCallback(() => {
    setErrorMessage(null);
    setSuccessMessage(null);
  }, []);

  const confirmPending = useCallback(async () => {
    if (!unresolved.current || inFlight.current || restoringPending || storageBlocked) return null;
    return reconcile(unresolved.current);
  }, [reconcile, restoringPending, storageBlocked]);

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
      if (unresolved.current && (reconciliationOutcome !== "OPERATION_NOT_FOUND_AND_STATE_UNCHANGED" ||
          (mode === "check-in" ? statusData?.activeSession : !statusData?.activeSession))) {
        return await reconcile(unresolved.current);
      }
      if (unresolved.current && unresolved.current.workDate !== (statusData?.companyDate ?? companyTodayIso())) {
        return await reconcile(unresolved.current);
      }
      const actorUserId = activeEmployeeUserId();
      if (!actorUserId || (unresolved.current && unresolved.current.userId !== actorUserId)) {
        setErrorMessage("The signed-in account changed. Sign in again before punching.");
        return null;
      }
      if (!statusData) {
        setErrorMessage("Load authoritative attendance status before punching.");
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

        const pending = unresolved.current ?? { userId: actorUserId, mode, key: newRequestId(),
          workDate: statusData.companyDate ?? companyTodayIso(), baseline: punchBaseline(statusData) };
        if (!unresolved.current) {
          await savePendingPunch(mode, pending.key, pending.workDate, pending.baseline);
          if (activeEmployeeUserId() !== actorUserId) {
            throw new ApiError(401, "SESSION_CHANGED", "The signed-in account changed during this punch.");
          }
          unresolved.current = pending;
        }
        const idempotencyKey = pending.key;
        const result =
          mode === "check-in"
            ? await checkInMutation.mutateAsync({ ...payload, idempotencyKey })
            : await checkOutMutation.mutateAsync({ ...payload, idempotencyKey });

        try { await clearPendingPunch(idempotencyKey, pending.userId); }
        catch {
          setStorageBlocked(true);
          setErrorMessage("Punch recorded, but saved retry state could not be cleared. Attendance actions are paused.");
          return result;
        }
        unresolved.current = null;
        setRetryMode(null);
        setReconciliationOutcome(null);

        const officeName = result.officeSnapshot?.name;
        setSuccessMessage(
          mode === "check-in"
            ? `Checked in successfully${officeName ? ` at ${officeName}` : ""}.`
            : `Checked out successfully${officeName ? ` from ${officeName}` : ""}.`,
        );
        return result;
      } catch (err) {
        if (requiresPunchReconciliation(err)) {
          const pending = unresolved.current;
          if (pending) {
            setRetryMode(mode);
            return await reconcile(pending);
          }
        }
        if (unresolved.current) {
          const key = unresolved.current.key;
          try { await clearPendingPunch(key, unresolved.current.userId); unresolved.current = null; setRetryMode(null); }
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
    [checkInMutation, checkOutMutation, reconcile, reconciliationOutcome, restoringPending, storageBlocked, statusData],
  );

  return {
    punch,
    phase,
    isPending: restoringPending || storageBlocked || phase !== "idle" || checkInMutation.isPending || checkOutMutation.isPending,
    errorMessage,
    successMessage,
    lastAccuracyMeters,
    retryMode,
    reconciliationOutcome,
    confirmPending,
    clearFeedback,
  };
}
