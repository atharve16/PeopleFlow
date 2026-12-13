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
import { AlertIcon, CheckIcon, ClockIcon, PinIcon } from "../icons";
import {
  useCancelCorrectionMutation,
  useMonthlyAttendanceData,
  useMyAttendanceCorrections,
  useMyAttendanceStatus,
  useMyProfile,
  useMyTodayAttendance,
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

  // Correction form state
  const [corrDate, setCorrDate] = useState(today);
  const [corrPunch, setCorrPunch] = useState<PunchType>("CHECK_OUT");
  const [corrInTime, setCorrInTime] = useState("");
  const [corrOutTime, setCorrOutTime] = useState("");
  const [corrReason, setCorrReason] = useState("");

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const profileQuery = useMyProfile();
  const statusQuery = useMyAttendanceStatus();
  const todayQuery = useMyTodayAttendance(today);
  const correctionsQuery = useMyAttendanceCorrections();
  const monthly = useMonthlyAttendanceData(calMonth.year, calMonth.monthIndex0);

  // Also load current month if user navigated to another month, so Today's Overview always knows holidays/leaves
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
    !isCurrentMonth,
  );
  const todayHolidaySource = isCurrentMonth
    ? monthly.holidaysQuery.data ?? []
    : currentMonthly.holidaysQuery.data ?? [];
  const todayLeaveSource = isCurrentMonth
    ? monthly.leavesQuery.data?.content ?? []
    : currentMonthly.leavesQuery.data?.content ?? [];

  const { punch, phase, isPending, errorMessage, successMessage } = useAttendancePunch();
  const submitCorrection = useSubmitCorrectionMutation();
  const cancelCorrection = useCancelCorrectionMutation();

  const overview = useMemo(
    () =>
      deriveTodayOverview({
        today,
        statusData: statusQuery.data ?? null,
        todayRecord: todayQuery.data ?? null,
        holidays: todayHolidaySource,
        approvedLeaves: todayLeaveSource,
        nowMs,
      }),
    [today, statusQuery.data, todayQuery.data, todayHolidaySource, todayLeaveSource, nowMs],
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
    todayQuery.isRefetching ||
    monthly.isFetching ||
    correctionsQuery.isRefetching;

  const refreshAll = () => {
    void Promise.all([
      statusQuery.refetch(),
      todayQuery.refetch(),
      monthly.refetchAll(),
      correctionsQuery.refetch(),
    ]);
  };

  const handleOpenCorrectionForDate = (date: string, missingPunch: "CHECK_OUT" | "BOTH") => {
    setCorrDate(date);
    setCorrPunch(missingPunch);
    setShowCorrectionForm(true);
  };

  const handleSubmitCorrection = async () => {
    const invalid = validateCorrection({
      attendanceDate: corrDate,
      missingPunch: corrPunch,
      requestedCheckInTime: corrInTime,
      requestedCheckOutTime: corrOutTime,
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
      });
      setCorrReason("");
      setShowCorrectionForm(false);
      Alert.alert("Correction requested", "HR can now review your request.");
    } catch (cause) {
      Alert.alert("Correction", message(cause));
    }
  };

  const isWorking = overview.state === "WORKING";
  const punchButtonTitle =
    phase === "locating"
      ? "Verifying GPS…"
      : phase === "submitting"
        ? isWorking
          ? "Checking out…"
          : "Checking in…"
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
      <Card elevated>
        <View style={local.overviewTop}>
          <View style={local.overviewDateCol}>
            <Text style={local.eyebrow}>TODAY&apos;S OVERVIEW</Text>
            <Text style={local.overviewDate}>{formatCalendarDateWithWeekday(today)}</Text>
          </View>
          <Badge
            label={overview.label}
            tone={overviewTone(overview.state)}
            dot={isWorking}
          />
        </View>

        {statusQuery.isLoading && todayQuery.isLoading ? (
          <View style={local.stackGap}>
            <SkeletonBox height={18} width="80%" />
            <SkeletonBox height={64} borderRadius={radius.md} />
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
                <Text style={local.statLabel}>Check In</Text>
                <Text style={local.statValue}>{overview.checkInDisplay}</Text>
              </View>
              <View style={local.statDivider} />
              <View style={local.statCol}>
                <Text style={local.statLabel}>Check Out</Text>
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
                <Text style={local.statLabel}>Working Hours</Text>
                <Text style={local.statValue} numberOfLines={1}>
                  {overview.hasMissedCheckout &&
                  (overview.attendance?.totalWorkedMinutes ?? 0) <= 0
                    ? "Missed"
                    : overview.workedDisplay.replace(" (active)", "")}
                </Text>
              </View>
            </View>

            <View style={local.metaRow}>
              <View style={local.metaPill}>
                <ClockIcon size={12} color={palette.primary} />
                <Text style={local.metaText}>{overview.sessionStateLabel}</Text>
              </View>
              {overview.officeName ? (
                <View style={local.metaPill}>
                  <PinIcon size={12} color={palette.muted} />
                  <Text style={local.metaText}>{overview.officeName}</Text>
                </View>
              ) : null}
              {overview.shiftName ? (
                <View style={local.metaPill}>
                  <Text style={local.metaText}>
                    {overview.shiftName}
                    {overview.shiftHours
                      ? ` (${formatShiftTime(overview.shiftHours.split(" – ")[0])} – ${formatShiftTime(overview.shiftHours.split(" – ")[1])})`
                      : ""}
                  </Text>
                </View>
              ) : null}
            </View>

            <Button
              title={punchButtonTitle}
              loading={isPending}
              disabled={isPending || !statusQuery.data}
              danger={isWorking}
              secondary={overview.state === "COMPLETED"}
              onPress={() => void punch(isWorking ? "check-out" : "check-in")}
            />

            {successMessage && (
              <View style={local.successBox}>
                <CheckIcon size={15} color={palette.successText} />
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
                onChange={setCorrDate}
                maximumDate={new Date()}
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
                  label="Requested check-in time"
                  value={corrInTime}
                  onChange={setCorrInTime}
                />
              )}
              {corrPunch !== "CHECK_IN" && (
                <TimeField
                  label="Requested check-out time"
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
            <SkeletonBox height={44} />
          ) : correctionsQuery.isError ? (
            <ErrorBanner
              message={message(correctionsQuery.error)}
              onRetry={() => void correctionsQuery.refetch()}
            />
          ) : correctionsQuery.data?.length ? (
            <View style={local.corrList}>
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
              hint="Tap New request above if you missed a punch."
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
    gap: 2,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: "700",
    color: palette.primary,
    letterSpacing: 0.7,
  },
  overviewDate: {
    fontSize: 17,
    fontWeight: "800",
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
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
  },
  statCol: {
    flex: 1,
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 4,
  },
  statDivider: {
    width: 1,
    height: 30,
    backgroundColor: palette.border,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: palette.muted,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  statValue: {
    fontSize: 14,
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
    fontWeight: "600",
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
    borderWidth: 1,
    borderColor: palette.successBorder,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  successText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    color: palette.successText,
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
    fontSize: 13,
    color: palette.dangerText,
    lineHeight: 18,
  },
  formContainer: {
    gap: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderColor: palette.border,
  },
  corrList: {
    gap: 0,
  },
  corrItem: {
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderColor: palette.border,
    gap: 4,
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
    fontSize: 14,
    fontWeight: "700",
    color: palette.ink,
    flex: 1,
  },
  corrMeta: {
    fontSize: 13,
    color: palette.inkSecondary,
    lineHeight: 18,
  },
  corrAdmin: {
    fontSize: 12,
    color: palette.primaryDark,
    fontWeight: "600",
  },
  cancelLinkBtn: {
    alignSelf: "flex-start",
    paddingTop: 4,
  },
  cancelLinkText: {
    fontSize: 13,
    fontWeight: "700",
    color: palette.danger,
  },
});
