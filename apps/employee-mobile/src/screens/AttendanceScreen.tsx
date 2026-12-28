import { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import {
  buildMonthCalendar,
  deriveTodayOverview,
  type CalendarDayCell,
  type TodayOverviewState,
} from "../attendance-calendar";
import {
  companyTodayIso,
  formatCalendarDateWithWeekday,
  formatShiftTime,
  shiftMonth,
} from "../attendance-time";
import { AttendanceCalendar } from "../components/AttendanceCalendar";
import { AttendanceDaySheet } from "../components/AttendanceDaySheet";
import { useAttendancePunch } from "../hooks/use-attendance-punch";
import { requiresPendingVerification } from "../attendance-reconciliation";
import { AlertIcon, CheckIcon, ClockIcon, PinIcon } from "../icons";
import {
  useCancelCorrectionMutation,
  useMonthlyAttendanceData,
  useMyAttendanceCorrections,
  useMyAttendanceStatus,
  useMyProfile,
  useSubmitCorrectionMutation,
} from "../query/hooks";
import { palette, radius, spacing, type BadgeTone } from "../theme";
import {
  Badge,
  Button,
  Card,
  Choices,
  DateField,
  Empty,
  ErrorBanner,
  Screen,
  SectionHeader,
  SkeletonBox,
  TextField,
  TimeField,
} from "../ui";
import { PUNCH_TYPES, validateCorrection, type PunchType } from "../validation";

const message = (err: unknown) =>
  err instanceof Error ? err.message : "Something went wrong. Try again.";

function overviewTone(state: TodayOverviewState): BadgeTone {
  switch (state) {
    case "WORKING":
      return "success";
    case "COMPLETED":
      return "primary";
    case "INCOMPLETE_CHECKOUT":
      return "warning";
    case "ABSENT":
      return "danger";
    case "HOLIDAY":
      return "info";
    case "ON_LEAVE":
      return "leave";
    default:
      return "neutral";
  }
}

export function AttendanceScreen() {
  const today = companyTodayIso();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const initialDate = new Date();
  const [calMonth, setCalMonth] = useState(() => ({
    year: initialDate.getFullYear(),
    monthIndex0: initialDate.getMonth(),
  }));
  const [selectedDay, setSelectedDay] = useState<CalendarDayCell | null>(null);
  const [showCorrectionForm, setShowCorrectionForm] = useState(false);

  const [corrDate, setCorrDate] = useState(today);
  const [corrPunch, setCorrPunch] = useState<PunchType>("CHECK_OUT");
  const [corrInTime, setCorrInTime] = useState("");
  const [corrOutTime, setCorrOutTime] = useState("");
  const [corrOutDate, setCorrOutDate] = useState(today);
  const [corrReason, setCorrReason] = useState("");

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const statusQuery = useMyAttendanceStatus();
  const profileQuery = useMyProfile(statusQuery.isSuccess);
  const correctionsQuery = useMyAttendanceCorrections(statusQuery.isSuccess);
  const monthly = useMonthlyAttendanceData(calMonth.year, calMonth.monthIndex0, statusQuery.isSuccess);

  const currentMonthRef = useMemo(() => {
    const d = new Date();
    return { year: d.getFullYear(), monthIndex0: d.getMonth() };
  }, []);
  const isCurrentMonth =
    calMonth.year === currentMonthRef.year &&
    calMonth.monthIndex0 === currentMonthRef.monthIndex0;
  const currentMonthly = useMonthlyAttendanceData(
    currentMonthRef.year,
    currentMonthRef.monthIndex0,
    !isCurrentMonth && statusQuery.isSuccess,
  );
  const todayHolidaySource = isCurrentMonth
    ? monthly.holidaysQuery.data ?? []
    : currentMonthly.holidaysQuery.data ?? [];
  const todayLeaveSource = isCurrentMonth
    ? monthly.leavesQuery.data?.content ?? []
    : currentMonthly.leavesQuery.data?.content ?? [];

  const { punch, confirmPending, phase, isPending, errorMessage, successMessage, retryMode,
    reconciliationOutcome } =
    useAttendancePunch(statusQuery.data ?? null);
  const submitCorrection = useSubmitCorrectionMutation();
  const cancelCorrection = useCancelCorrectionMutation();

  const overview = useMemo(
    () =>
      deriveTodayOverview({
        today,
        statusData: statusQuery.data ?? null,
        todayRecord: null,
        holidays: todayHolidaySource,
        approvedLeaves: todayLeaveSource,
        nowMs,
      }),
    [today, statusQuery.data, todayHolidaySource, todayLeaveSource, nowMs],
  );

  const calendar = useMemo(
    () =>
      buildMonthCalendar({
        year: calMonth.year,
        monthIndex0: calMonth.monthIndex0,
        today,
        attendanceRecords: monthly.historyQuery.data?.content ?? [],
        holidays: monthly.holidaysQuery.data ?? [],
        approvedLeaves: monthly.leavesQuery.data?.content ?? [],
        joiningDate: profileQuery.data?.joiningDate ?? null,
        hasHistoryData: monthly.historyQuery.isSuccess,
      }),
    [
      calMonth.year,
      calMonth.monthIndex0,
      today,
      monthly.historyQuery.data,
      monthly.historyQuery.isSuccess,
      monthly.holidaysQuery.data,
      monthly.leavesQuery.data,
      profileQuery.data?.joiningDate,
    ],
  );

  const isRefreshing =
    statusQuery.isRefetching ||
    monthly.isFetching ||
    correctionsQuery.isRefetching;

  const refreshAll = () => {
    void Promise.all([
      statusQuery.refetch(),
      ...(statusQuery.isSuccess ? [monthly.refetchAll(), correctionsQuery.refetch()] : []),
    ]);
  };

  const handleOpenCorrectionForDate = (date: string, missingPunch: "CHECK_OUT" | "BOTH") => {
    setCorrDate(date);
    setCorrOutDate(date);
    setCorrPunch(missingPunch);
    setCorrInTime("");
    setCorrOutTime("");
    setCorrReason("");
    setShowCorrectionForm(true);
  };

  const handleSubmitCorrection = async () => {
    const invalid = validateCorrection({
      attendanceDate: corrDate,
      missingPunch: corrPunch,
      requestedCheckInTime: corrInTime,
      requestedCheckOutTime: corrOutTime,
      requestedCheckOutDate: corrOutDate,
      reason: corrReason,
    });
    if (invalid) {
      Alert.alert("Correction", invalid);
      return;
    }
    try {
      await submitCorrection.mutateAsync({
        attendanceDate: corrDate,
        missingPunch: corrPunch,
        reason: corrReason.trim(),
        ...(corrPunch !== "CHECK_OUT" ? { requestedCheckInTime: corrInTime } : {}),
        ...(corrPunch !== "CHECK_IN" ? { requestedCheckOutTime: corrOutTime } : {}),
        ...(corrPunch !== "CHECK_IN" ? { requestedCheckOutDate: corrOutDate } : {}),
      });
      setCorrReason("");
      setShowCorrectionForm(false);
      Alert.alert("Correction requested", "HR can now review your request.");
    } catch (cause) {
      Alert.alert("Correction", message(cause));
    }
  };

  const isWorking = overview.state === "WORKING";
  const needsConfirmation = requiresPendingVerification(retryMode, reconciliationOutcome, isWorking);
  const punchButtonTitle =
    phase === "locating"
      ? "Verifying GPS…"
      : phase === "submitting"
        ? isWorking
          ? "Checking out…"
          : "Checking in…"
        : phase === "reconciling"
          ? "Confirming attendance…"
        : needsConfirmation
          ? retryMode === "check-in" ? "Verify Previous Check In" : "Verify Previous Check Out"
        : retryMode
          ? retryMode === "check-in" ? "Retry Check In" : "Retry Check Out"
        : isWorking
          ? "Check Out"
          : overview.state === "COMPLETED"
            ? "Check In Again"
            : "Check In";

  const partialWarning =
    monthly.holidaysQuery.isError && monthly.leavesQuery.isError
      ? "Holiday and leave records could not be loaded for this month."
      : monthly.holidaysQuery.isError
        ? "Holiday schedule could not be loaded for this month."
        : monthly.leavesQuery.isError
          ? "Approved leave records could not be loaded for this month."
          : null;

  return (
    <Screen refreshing={isRefreshing} onRefresh={refreshAll}>
      {/* A. Today's Attendance Overview */}
      <Card>
        <View style={local.overviewTop}>
          <View style={local.overviewDateCol}>
            <Text style={local.subLabel}>Today</Text>
            <Text style={local.overviewDate}>{formatCalendarDateWithWeekday(today)}</Text>
          </View>
          <Badge
            label={overview.label}
            tone={overviewTone(overview.state)}
            dot={isWorking}
          />
        </View>

        {statusQuery.isLoading ? (
          <View style={local.stackGap}>
            <SkeletonBox height={16} width="75%" />
            <SkeletonBox height={58} borderRadius={radius.md} />
          </View>
        ) : statusQuery.isError && !statusQuery.data ? (
          <ErrorBanner
            message={`Unable to load today's status: ${message(statusQuery.error)}`}
            onRetry={() => void statusQuery.refetch()}
          />
        ) : (
          <>
            <Text style={local.overviewDesc}>{overview.description}</Text>

            <View style={local.overviewStats}>
              <View style={local.statCol}>
                <Text style={local.statLabel}>Check in</Text>
                <Text style={local.statValue}>{overview.checkInDisplay}</Text>
              </View>
              <View style={local.statDivider} />
              <View style={local.statCol}>
                <Text style={local.statLabel}>Check out</Text>
                <Text
                  style={[
                    local.statValue,
                    overview.hasMissedCheckout && { color: palette.danger },
                  ]}
                >
                  {overview.checkOutDisplay}
                </Text>
              </View>
              <View style={local.statDivider} />
              <View style={local.statCol}>
                <Text style={local.statLabel}>Hours</Text>
                <Text style={local.statValue} numberOfLines={1}>
                  {overview.hasMissedCheckout &&
                  (overview.attendance?.totalWorkedMinutes ?? 0) <= 0
                    ? "Missed"
                    : overview.workedDisplay.replace(" (active)", "")}
                </Text>
              </View>
            </View>

            <View style={local.metaLine}>
              <View style={local.metaItem}>
                <ClockIcon size={12} color={palette.muted} />
                <Text style={local.metaText}>{overview.sessionStateLabel}</Text>
              </View>
              {overview.officeName ? (
                <View style={local.metaItem}>
                  <PinIcon size={12} color={palette.muted} />
                  <Text style={local.metaText}>{overview.officeName}</Text>
                </View>
              ) : null}
              {overview.shiftName ? (
                <Text style={local.metaText}>
                  {overview.shiftName}
                  {overview.shiftHours
                    ? ` (${formatShiftTime(overview.shiftHours.split(" – ")[0])} – ${formatShiftTime(overview.shiftHours.split(" – ")[1])})`
                    : ""}
                </Text>
              ) : null}
            </View>

            <Button
              title={punchButtonTitle}
              loading={isPending}
              disabled={isPending || (!needsConfirmation && (!statusQuery.isSuccess || statusQuery.isFetching ||
                !statusQuery.data || nowMs - statusQuery.dataUpdatedAt >= 90_000))}
              danger={isWorking}
              secondary={overview.state === "COMPLETED"}
              onPress={() => { if (needsConfirmation) void confirmPending();
                else void punch(retryMode ?? (isWorking ? "check-out" : "check-in")); }}
            />
            {statusQuery.isError && statusQuery.data ? (
              <ErrorBanner message="Attendance status needs refreshing." onRetry={() => void statusQuery.refetch()} />
            ) : statusQuery.data && nowMs - statusQuery.dataUpdatedAt >= 90_000 ? (
              <ErrorBanner message="Attendance status is out of date. Refresh before punching." onRetry={() => void statusQuery.refetch()} />
            ) : null}

            {successMessage && (
              <View style={local.successBox}>
                <CheckIcon size={14} color={palette.successText} />
                <Text style={local.successText}>{successMessage}</Text>
              </View>
            )}
            {errorMessage && (
              <View style={local.errorBox}>
                <AlertIcon size={15} color={palette.dangerText} />
                <Text style={local.errorText}>{errorMessage}</Text>
              </View>
            )}
          </>
        )}
      </Card>

      {/* B. Monthly Attendance Calendar */}
      <AttendanceCalendar
        year={calMonth.year}
        monthIndex0={calMonth.monthIndex0}
        isCurrentMonth={isCurrentMonth}
        cells={calendar.cells}
        summary={calendar.summary}
        loading={monthly.isLoading}
        errorMessage={
          monthly.historyQuery.isError
            ? `Attendance history unavailable: ${message(monthly.historyQuery.error)}`
            : null
        }
        partialWarning={partialWarning}
        onPrevMonth={() =>
          setCalMonth((prev) => shiftMonth(prev.year, prev.monthIndex0, -1))
        }
        onNextMonth={() =>
          setCalMonth((prev) => shiftMonth(prev.year, prev.monthIndex0, 1))
        }
        onResetCurrentMonth={() => setCalMonth(currentMonthRef)}
        onRetry={() => void monthly.refetchAll()}
        onSelectDay={(cell) => setSelectedDay(cell)}
      />

      {/* Attendance Correction Requests */}
      <View>
        <Card>
          <SectionHeader
            title="Attendance corrections"
            subtitle="Fix missed check-in or check-out punches"
            actionLabel={showCorrectionForm ? "Hide form" : "New request"}
            onAction={() => setShowCorrectionForm((v) => !v)}
          />

          {showCorrectionForm && (
            <View style={local.formContainer}>
              <DateField
                label="Attendance date"
                value={corrDate}
                onChange={(date) => { setCorrDate(date); setCorrOutDate(date); }}
                maximumDate={new Date(`${today}T23:59:59`)}
              />
              <Choices
                label="Missing punch"
                options={PUNCH_TYPES}
                value={corrPunch}
                onChange={setCorrPunch}
                name={(v) => v.replaceAll("_", " ")}
              />
              {corrPunch !== "CHECK_OUT" && (
                <TimeField
                  label="Requested check-in time (company time)"
                  value={corrInTime}
                  onChange={setCorrInTime}
                />
              )}
              {corrPunch !== "CHECK_IN" && (
                <DateField
                  label="Requested check-out date"
                  value={corrOutDate}
                  onChange={setCorrOutDate}
                  maximumDate={new Date(`${today}T23:59:59`)}
                />
              )}
              {corrPunch !== "CHECK_IN" && (
                <TimeField
                  label="Requested check-out time (company time)"
                  value={corrOutTime}
                  onChange={setCorrOutTime}
                />
              )}
              <TextField
                label="Reason"
                value={corrReason}
                onChangeText={setCorrReason}
                placeholder="Explain why the punch was missed…"
                multiline
                maxLength={1000}
              />
              <Button
                title="Submit correction request"
                loading={submitCorrection.isPending}
                disabled={submitCorrection.isPending}
                onPress={() => void handleSubmitCorrection()}
              />
            </View>
          )}

          {correctionsQuery.isLoading ? (
            <SkeletonBox height={40} />
          ) : correctionsQuery.isError ? (
            <ErrorBanner
              message={message(correctionsQuery.error)}
              onRetry={() => void correctionsQuery.refetch()}
            />
          ) : correctionsQuery.data?.length ? (
            <View>
              {correctionsQuery.data.map((item, idx) => {
                const isLast = idx === correctionsQuery.data.length - 1;
                const badgeTone: BadgeTone =
                  item.status === "APPROVED"
                    ? "success"
                    : item.status === "REJECTED"
                      ? "danger"
                      : item.status === "PENDING"
                        ? "warning"
                        : "neutral";
                return (
                  <View key={item.id} style={[local.corrItem, isLast && local.corrItemLast]}>
                    <View style={local.corrTop}>
                      <Text style={local.corrDate}>
                        {formatCalendarDateWithWeekday(item.attendanceDate)}
                      </Text>
                      <Badge label={item.status} tone={badgeTone} />
                    </View>
                    <Text style={local.corrMeta}>
                      {item.missingPunch.replaceAll("_", " ")} · {item.reason}
                    </Text>
                    {item.adminResponse ? (
                      <Text style={local.corrAdmin}>HR: {item.adminResponse}</Text>
                    ) : null}
                    {item.status === "PENDING" && (
                      <Pressable
                        accessibilityRole="button"
                        disabled={cancelCorrection.isPending}
                        onPress={() =>
                          Alert.alert(
                            "Cancel correction?",
                            "This correction request will be cancelled.",
                            [
                              { text: "Keep" },
                              {
                                text: "Cancel request",
                                style: "destructive",
                                onPress: () => {
                                  void cancelCorrection.mutateAsync(item.id).catch((err) => {
                                    Alert.alert("Correction", message(err));
                                  });
                                },
                              },
                            ],
                          )
                        }
                        style={local.cancelLinkBtn}
                      >
                        <Text style={local.cancelLinkText}>Cancel request</Text>
                      </Pressable>
                    )}
                  </View>
                );
              })}
            </View>
          ) : (
            <Empty
              message="No correction requests"
              hint="Select New request above if you missed a punch."
            />
          )}
        </Card>
      </View>

      {/* C. Native Attendance Detail Bottom Sheet */}
      <AttendanceDaySheet
        cell={selectedDay}
        today={today}
        onClose={() => setSelectedDay(null)}
        onRequestCorrection={handleOpenCorrectionForDate}
      />
    </Screen>
  );
}

const local = StyleSheet.create({
  overviewTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 10,
  },
  overviewDateCol: {
    flex: 1,
    gap: 1,
  },
  subLabel: {
    fontSize: 12,
    fontWeight: "500",
    color: palette.muted,
  },
  overviewDate: {
    fontSize: 16,
    fontWeight: "600",
    color: palette.ink,
  },
  overviewDesc: {
    fontSize: 13,
    color: palette.inkSecondary,
    lineHeight: 19,
  },
  overviewStats: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: palette.surfaceAlt,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    borderRadius: radius.md,
    paddingVertical: 11,
    paddingHorizontal: spacing.xs,
  },
  statCol: {
    flex: 1,
    alignItems: "center",
    gap: 2,
    paddingHorizontal: 4,
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
    backgroundColor: palette.borderStrong,
  },
  statLabel: {
    fontSize: 11.5,
    fontWeight: "500",
    color: palette.muted,
  },
  statValue: {
    fontSize: 14.5,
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
    fontWeight: "500",
    color: palette.inkSecondary,
  },
  stackGap: {
    gap: 8,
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
    fontSize: 12.5,
    fontWeight: "500",
    color: palette.successText,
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
    fontSize: 12.5,
    color: palette.dangerText,
    lineHeight: 18,
  },
  formContainer: {
    gap: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
  },
  corrItem: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    gap: 3,
  },
  corrItemLast: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  corrTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  corrDate: {
    fontSize: 13.5,
    fontWeight: "600",
    color: palette.ink,
    flex: 1,
  },
  corrMeta: {
    fontSize: 12.5,
    color: palette.inkSecondary,
    lineHeight: 18,
  },
  corrAdmin: {
    fontSize: 12,
    color: palette.primaryDark,
    fontWeight: "500",
  },
  cancelLinkBtn: {
    alignSelf: "flex-start",
    paddingTop: 3,
  },
  cancelLinkText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: palette.danger,
  },
});
