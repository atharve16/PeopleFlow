import { useCallback, useRef, useState } from "react";
import * as Location from "expo-location";
import { useCheckInMutation, useCheckOutMutation } from "../query/hooks";
import type { Attendance } from "../models";
import { attendanceError, gpsRequest } from "../validation";

export type PunchPhase = "idle" | "locating" | "submitting";

export function useAttendancePunch() {
  const inFlight = useRef(false);
  const [phase, setPhase] = useState<PunchPhase>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [lastAccuracyMeters, setLastAccuracyMeters] = useState<number | null>(null);

  const checkInMutation = useCheckInMutation();
  const checkOutMutation = useCheckOutMutation();

  const clearFeedback = useCallback(() => {
    setErrorMessage(null);
    setSuccessMessage(null);
  }, []);

  const punch = useCallback(
    async (mode: "check-in" | "check-out"): Promise<Attendance | null> => {
      if (inFlight.current) return null;
      inFlight.current = true;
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
        setLastAccuracyMeters(Math.round(payload.accuracyMeters));
        setPhase("submitting");

        const result =
          mode === "check-in"
            ? await checkInMutation.mutateAsync(payload)
            : await checkOutMutation.mutateAsync(payload);

        const officeName = result.officeSnapshot?.name;
        setSuccessMessage(
          mode === "check-in"
            ? `Checked in successfully${officeName ? ` at ${officeName}` : ""}.`
            : `Checked out successfully${officeName ? ` from ${officeName}` : ""}.`,
        );
        return result;
      } catch (err) {
        setErrorMessage(attendanceError(err));
        return null;
      } finally {
        setPhase("idle");
        inFlight.current = false;
      }
    },
    [checkInMutation, checkOutMutation],
  );

  return {
    punch,
    phase,
    isPending: phase !== "idle" || checkInMutation.isPending || checkOutMutation.isPending,
    errorMessage,
    successMessage,
    lastAccuracyMeters,
    clearFeedback,
  };
}
