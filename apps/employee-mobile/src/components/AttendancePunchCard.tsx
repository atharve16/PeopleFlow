import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { summarizeAttendanceTimes } from "../attendance-calendar";
import {
  companyClockSummary,
  formatDuration,
  formatShiftTime,
  formatTimeShort,
} from "../attendance-time";
import { useAttendancePunch } from "../hooks/use-attendance-punch";
import { requiresPendingVerification } from "../attendance-reconciliation";
import { AlertIcon, CheckIcon, ClockIcon, PinIcon } from "../icons";
import type { Attendance, AttendanceStatus, Holiday, Leave } from "../models";
import { palette, radius, spacing } from "../theme";
import { Badge, Button, Card, ErrorBanner, SkeletonBox } from "../ui";

type Props = {
  statusData: AttendanceStatus | null;
  todayRecord: Attendance | null;
  holidays?: Holiday[];
  approvedLeaves?: Leave[];
  loading?: boolean;
  actionEnabled?: boolean;
  statusUpdatedAt?: number;
  error?: string | null;
  onRetry?: () => void;
};

export function AttendancePunchCard({
  statusData,
  todayRecord,
  holidays = [],
  approvedLeaves = [],
  loading,
  actionEnabled = true,
  statusUpdatedAt,
  error,
  onRetry,
}: Props) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const { punch, confirmPending, phase, isPending, errorMessage, successMessage, lastAccuracyMeters,
    retryMode, reconciliationOutcome } =
    useAttendancePunch(statusData);

  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(interval);
  }, []);

  const clock = companyClockSummary(new Date(nowMs));
  const attendance = statusData?.attendance ?? todayRecord ?? null;
  const isActive = Boolean(statusData?.activeSession || attendance?.activeSession);
  const sessions = attendance?.sessions ?? [];
  const hasSessionsToday =
    sessions.length > 0 && attendance?.workDate === clock.dateIso;
  const statusFresh = Boolean(statusUpdatedAt && nowMs - statusUpdatedAt < 90_000);

  const todayHoliday = holidays.find((h) => h.date?.slice(0, 10) === clock.dateIso) ?? null;
  const todayLeave =
    approvedLeaves.find(
      (l) =>
        l.status === "APPROVED" &&
        l.startDate.slice(0, 10) <= clock.dateIso &&
        l.endDate.slice(0, 10) >= clock.dateIso,
    ) ?? null;

  if (loading && !statusData) {
    return (
      <Card style={local.heroCard}>
        <SkeletonBox width="45%" height={14} />
        <SkeletonBox width="65%" height={24} />
        <SkeletonBox width="100%" height={46} borderRadius={radius.md} />
      </Card>
    );
  }

  if (error && !statusData) {
    return (
      <Card style={local.heroCard}>
        <ErrorBanner
          message={`Attendance status unavailable: ${error}`}
          onRetry={onRetry}
        />
      </Card>
    );
  }

  const summary =
    attendance && hasSessionsToday
      ? summarizeAttendanceTimes(attendance, clock.dateIso, nowMs)
      : null;

  const openSession = sessions.find((s) => s.status === "OPEN" && !s.checkOutAt) ?? null;
  const checkedInAtDisplay = openSession
    ? formatTimeShort(openSession.checkInAt)
    : summary?.firstCheckIn ?? formatTimeShort(statusData?.lastCheckInAt);

  const isCompletedToday = !isActive && hasSessionsToday;
  const needsConfirmation = requiresPendingVerification(retryMode, reconciliationOutcome, isActive);
  const hasMissedCheckout = Boolean(summary?.hasMissedCheckout);

  const statusBadge = isActive
    ? { label: "Working · Checked In", tone: "success" as const }
    : isCompletedToday
      ? hasMissedCheckout
        ? { label: "Incomplete Check-out", tone: "warning" as const }
        : {
            label:
              attendance?.attendanceStatus === "PARTIAL"
                ? "Completed · Partial"
                : "Completed · Present",
            tone: "primary" as const,
          }
      : todayHoliday
        ? { label: `Holiday · ${todayHoliday.name}`, tone: "info" as const }
        : todayLeave
          ? { label: `On Leave · ${todayLeave.leaveType}`, tone: "leave" as const }
          : { label: "Not Checked In", tone: "neutral" as const };

  const buttonLabel =
    phase === "locating"
      ? "Verifying GPS location…"
      : phase === "submitting"
        ? isActive
          ? "Recording check-out…"
          : "Recording check-in…"
        : phase === "reconciling"
          ? "Confirming attendance…"
        : needsConfirmation
          ? retryMode === "check-in" ? "Verify Previous Check In" : "Verify Previous Check Out"
        : retryMode
          ? retryMode === "check-in" ? "Retry Check In" : "Retry Check Out"
        : isActive
          ? "Check Out"
          : isCompletedToday
            ? "Check In Again"
            : "Check In";

  return (
    <Card style={local.heroCard}>
      {/* Top row: Date & Status Badge */}
      <View style={local.topRow}>
        <View style={local.dateColumn}>
          <Text style={local.subLabel}>Today&apos;s attendance</Text>
          <Text style={local.dateText}>{clock.dateLabel}</Text>
        </View>
        <Badge label={statusBadge.label} tone={statusBadge.tone} dot={isActive} />
      </View>

      {/* Main state block */}
      {isActive ? (
        <View style={local.metricsGrid}>
          <View style={local.metricCell}>
            <Text style={local.metricLabel}>Checked in</Text>
            <Text style={local.metricValue}>{checkedInAtDisplay}</Text>
          </View>
          <View style={local.metricDivider} />
          <View style={local.metricCell}>
            <Text style={local.metricLabel}>Working duration</Text>
            <Text style={[local.metricValue, { color: palette.successText }]}>
              {summary ? summary.workedLabel.replace(" (active)", "") : formatDuration(0)}
            </Text>
          </View>
        </View>
      ) : isCompletedToday && summary ? (
        <View style={local.metricsGrid}>
          <View style={local.metricCell}>
            <Text style={local.metricLabel}>Check in</Text>
            <Text style={local.metricValue}>{summary.firstCheckIn}</Text>
          </View>
          <View style={local.metricDivider} />
          <View style={local.metricCell}>
            <Text style={local.metricLabel}>Check out</Text>
            <Text
              style={[
                local.metricValue,
                hasMissedCheckout && { color: palette.danger },
              ]}
            >
              {summary.lastCheckOut}
            </Text>
          </View>
          <View style={local.metricDivider} />
          <View style={local.metricCell}>
            <Text style={local.metricLabel}>Total hours</Text>
            <Text style={local.metricValue}>
              {hasMissedCheckout && (attendance?.totalWorkedMinutes ?? 0) <= 0
                ? "—"
                : formatDuration(attendance?.totalWorkedMinutes)}
            </Text>
          </View>
        </View>
      ) : (
        <View style={local.clockRow}>
          <Text style={local.clockValue}>{clock.timeLabel}</Text>
          <Text style={local.clockHint}>
            {todayHoliday
              ? `Company holiday: ${todayHoliday.name}.`
              : todayLeave
                ? `Approved ${todayLeave.leaveTypeName} scheduled today.`
                : "Ready to start your shift with office GPS verification."}
          </Text>
        </View>
      )}

      {/* Compact Office & Shift metadata */}
      {(attendance?.officeSnapshot || attendance?.shiftSnapshot) && (
        <View style={local.metaLine}>
          {attendance.officeSnapshot?.name ? (
            <View style={local.metaItem}>
              <PinIcon size={12} color={palette.muted} />
              <Text style={local.metaText}>{attendance.officeSnapshot.name}</Text>
            </View>
          ) : null}
          {attendance.shiftSnapshot?.shiftName ? (
            <View style={local.metaItem}>
              <ClockIcon size={12} color={palette.muted} />
              <Text style={local.metaText}>
                {attendance.shiftSnapshot.shiftName} (
                {formatShiftTime(attendance.shiftSnapshot.startTime)} –{" "}
                {formatShiftTime(attendance.shiftSnapshot.endTime)})
              </Text>
            </View>
          ) : null}
        </View>
      )}

      {/* Primary Check-In / Check-Out CTA */}
      <Button
        title={buttonLabel}
        loading={isPending}
        disabled={isPending || (!needsConfirmation && (!statusData || !actionEnabled || !statusFresh))}
        danger={isActive}
        secondary={isCompletedToday}
        onPress={() => { if (needsConfirmation) void confirmPending();
          else void punch(retryMode ?? (isActive ? "check-out" : "check-in")); }}
        style={local.ctaButton}
      />
      {statusData && error ? (
        <ErrorBanner message={`Attendance status needs refreshing: ${error}`} onRetry={onRetry} />
      ) : statusData && !statusFresh && !isPending ? (
        <ErrorBanner message="Attendance status is out of date. Refresh before punching." onRetry={onRetry} />
      ) : null}

      <Text style={local.geofenceNote}>
        Office geofence verification required
        {lastAccuracyMeters !== null ? ` · Last GPS ±${lastAccuracyMeters}m` : ""}
      </Text>

      {successMessage && (
        <View style={local.successBox} accessibilityLiveRegion="polite">
          <CheckIcon size={14} color={palette.successText} />
          <Text style={local.successText}>{successMessage}</Text>
        </View>
      )}

      {errorMessage && (
        <View style={local.errorBox} accessibilityRole="alert">
          <AlertIcon size={15} color={palette.dangerText} />
          <Text style={local.errorText}>{errorMessage}</Text>
        </View>
      )}
    </Card>
  );
}

const local = StyleSheet.create({
  heroCard: {
    gap: spacing.md,
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 10,
  },
  dateColumn: {
    flex: 1,
    gap: 1,
  },
  subLabel: {
    fontSize: 12,
    fontWeight: "500",
    color: palette.muted,
  },
  dateText: {
    fontSize: 15.5,
    fontWeight: "600",
    color: palette.ink,
  },
  clockRow: {
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    gap: 3,
  },
  clockValue: {
    fontSize: 24,
    fontWeight: "600",
    color: palette.ink,
    letterSpacing: -0.4,
    fontVariant: ["tabular-nums"],
  },
  clockHint: {
    fontSize: 12.5,
    color: palette.muted,
    lineHeight: 18,
  },
  metricsGrid: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    paddingVertical: 11,
    paddingHorizontal: spacing.xs,
  },
  metricCell: {
    flex: 1,
    alignItems: "center",
    gap: 2,
    paddingHorizontal: 4,
  },
  metricDivider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
    backgroundColor: palette.borderStrong,
  },
  metricLabel: {
    fontSize: 11.5,
    fontWeight: "500",
    color: palette.muted,
  },
  metricValue: {
    fontSize: 15,
    fontWeight: "600",
    color: palette.ink,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  metaLine: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
  },
  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  metaText: {
    fontSize: 12,
    color: palette.inkSecondary,
    fontWeight: "500",
  },
  ctaButton: {
    minHeight: 46,
    borderRadius: radius.md,
  },
  geofenceNote: {
    fontSize: 12,
    color: palette.muted,
    textAlign: "center",
  },
  successBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: palette.successSoft,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.successBorder,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  successText: {
    flex: 1,
    color: palette.successText,
    fontSize: 12.5,
    fontWeight: "500",
    lineHeight: 18,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: palette.dangerSoft,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.dangerBorder,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  errorText: {
    flex: 1,
    color: palette.dangerText,
    fontSize: 12.5,
    fontWeight: "500",
    lineHeight: 18,
  },
});
