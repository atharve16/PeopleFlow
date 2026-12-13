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
import { AlertIcon, CheckIcon, ClockIcon, PinIcon } from "../icons";
import type { Attendance, AttendanceStatus, Holiday, Leave } from "../models";
import { palette, radius, shadows, spacing } from "../theme";
import { Badge, Button, Card, ErrorBanner, SkeletonBox } from "../ui";

type Props = {
  statusData: AttendanceStatus | null;
  todayRecord: Attendance | null;
  holidays?: Holiday[];
  approvedLeaves?: Leave[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
};

export function AttendancePunchCard({
  statusData,
  todayRecord,
  holidays = [],
  approvedLeaves = [],
  loading,
  error,
  onRetry,
}: Props) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const { punch, phase, isPending, errorMessage, successMessage, lastAccuracyMeters } =
    useAttendancePunch();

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
      <Card elevated style={local.heroCard}>
        <SkeletonBox width="45%" height={14} />
        <SkeletonBox width="70%" height={26} />
        <SkeletonBox width="100%" height={48} borderRadius={radius.md} />
      </Card>
    );
  }

  if (error && !statusData) {
    return (
      <Card elevated style={local.heroCard}>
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
        : isActive
          ? "Check Out"
          : isCompletedToday
            ? "Check In Again"
            : "Check In";

  return (
    <Card elevated style={[local.heroCard, isActive && local.heroCardActive]}>
      {/* Top row: Date & Status Badge */}
      <View style={local.topRow}>
        <View style={local.dateColumn}>
          <Text style={local.eyebrow}>TODAY&apos;S ATTENDANCE</Text>
          <Text style={local.dateText}>{clock.dateLabel}</Text>
        </View>
        <Badge label={statusBadge.label} tone={statusBadge.tone} dot={isActive} />
      </View>

      {/* Main state block */}
      {isActive ? (
        <View style={local.metricsGrid}>
          <View style={local.metricCell}>
            <View style={local.metricLabelRow}>
              <ClockIcon size={13} color={palette.success} />
              <Text style={local.metricLabel}>Checked In</Text>
            </View>
            <Text style={local.metricValue}>{checkedInAtDisplay}</Text>
          </View>
          <View style={local.metricDivider} />
          <View style={local.metricCell}>
            <Text style={local.metricLabel}>Working Duration</Text>
            <Text style={[local.metricValue, { color: palette.successText }]}>
              {summary ? summary.workedLabel.replace(" (active)", "") : formatDuration(0)}
            </Text>
          </View>
        </View>
      ) : isCompletedToday && summary ? (
        <View style={local.metricsGrid}>
          <View style={local.metricCell}>
            <Text style={local.metricLabel}>Check In</Text>
            <Text style={local.metricValue}>{summary.firstCheckIn}</Text>
          </View>
          <View style={local.metricDivider} />
          <View style={local.metricCell}>
            <Text style={local.metricLabel}>Check Out</Text>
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
            <Text style={local.metricLabel}>Total Hours</Text>
            <Text style={local.metricValue}>
              {hasMissedCheckout && (attendance?.totalWorkedMinutes ?? 0) <= 0
                ? "—"
                : formatDuration(attendance?.totalWorkedMinutes)}
            </Text>
          </View>
        </View>
      ) : (
        <View style={local.clockRow}>
          <View>
            <Text style={local.clockValue}>{clock.timeLabel}</Text>
            <Text style={local.clockHint}>
              {todayHoliday
                ? `Today is a company holiday (${todayHoliday.name}).`
                : todayLeave
                  ? `You have an approved ${todayLeave.leaveTypeName} today.`
                  : "Ready to start your shift with office GPS verification."}
            </Text>
          </View>
        </View>
      )}

      {/* Office & Shift pills if available */}
      {(attendance?.officeSnapshot || attendance?.shiftSnapshot) && (
        <View style={local.metaRow}>
          {attendance.officeSnapshot?.name ? (
            <View style={local.metaPill}>
              <PinIcon size={12} color={palette.primary} />
              <Text style={local.metaText}>{attendance.officeSnapshot.name}</Text>
            </View>
          ) : null}
          {attendance.shiftSnapshot?.shiftName ? (
            <View style={local.metaPill}>
              <ClockIcon size={12} color={palette.muted} />
              <Text style={local.metaText}>
                {attendance.shiftSnapshot.shiftName} ({formatShiftTime(attendance.shiftSnapshot.startTime)} –{" "}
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
        disabled={isPending || !statusData}
        danger={isActive}
        secondary={isCompletedToday}
        onPress={() => void punch(isActive ? "check-out" : "check-in")}
        style={local.ctaButton}
      />

      <View style={local.geofenceNoteRow}>
        <PinIcon size={12} color={palette.muted} />
        <Text style={local.geofenceNote}>
          Office geofence &amp; high-accuracy GPS verification required
          {lastAccuracyMeters !== null ? ` · Last GPS ±${lastAccuracyMeters}m` : ""}
        </Text>
      </View>

      {successMessage && (
        <View style={local.successBox} accessibilityLiveRegion="polite">
          <CheckIcon size={15} color={palette.successText} />
          <Text style={local.successText}>{successMessage}</Text>
        </View>
      )}

      {errorMessage && (
        <View style={local.errorBox} accessibilityRole="alert">
          <AlertIcon size={16} color={palette.dangerText} />
          <Text style={local.errorText}>{errorMessage}</Text>
        </View>
      )}
    </Card>
  );
}

const local = StyleSheet.create({
  heroCard: {
    borderColor: palette.primaryBorder,
    backgroundColor: palette.surface,
    gap: spacing.md,
  },
  heroCardActive: {
    borderColor: palette.successBorder,
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 10,
  },
  dateColumn: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.7,
    color: palette.primary,
  },
  dateText: {
    fontSize: 16,
    fontWeight: "700",
    color: palette.ink,
  },
  clockRow: {
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: palette.border,
    padding: spacing.md,
  },
  clockValue: {
    fontSize: 28,
    fontWeight: "800",
    color: palette.ink,
    letterSpacing: -0.5,
  },
  clockHint: {
    fontSize: 13,
    color: palette.muted,
    marginTop: 4,
    lineHeight: 18,
  },
  metricsGrid: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: palette.border,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
  },
  metricCell: {
    flex: 1,
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 4,
  },
  metricDivider: {
    width: 1,
    height: 32,
    backgroundColor: palette.border,
  },
  metricLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: palette.muted,
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  metricValue: {
    fontSize: 15,
    fontWeight: "800",
    color: palette.ink,
    textAlign: "center",
  },
  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  metaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: palette.surfaceAlt,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  metaText: {
    fontSize: 12,
    color: palette.inkSecondary,
    fontWeight: "600",
  },
  ctaButton: {
    minHeight: 50,
    borderRadius: radius.md,
    ...shadows.card,
  },
  geofenceNoteRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  geofenceNote: {
    flex: 1,
    fontSize: 12,
    color: palette.muted,
    lineHeight: 17,
  },
  successBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: palette.successSoft,
    borderWidth: 1,
    borderColor: palette.successBorder,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  successText: {
    flex: 1,
    color: palette.successText,
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 18,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: palette.dangerSoft,
    borderWidth: 1,
    borderColor: palette.dangerBorder,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  errorText: {
    flex: 1,
    color: palette.dangerText,
    fontSize: 13,
    fontWeight: "500",
    lineHeight: 18,
  },
});
