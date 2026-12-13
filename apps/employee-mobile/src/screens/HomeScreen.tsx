import { Pressable, StyleSheet, Text, View } from "react-native";
import { summarizeAttendanceTimes } from "../attendance-calendar";
import {
  companyClockSummary,
  companyTodayIso,
  formatCalendarDate,
  formatDuration,
} from "../attendance-time";
import { AttendancePunchCard } from "../components/AttendancePunchCard";
import { CalendarIcon, ClockIcon } from "../icons";
import type { EmployeeTab } from "../navigation";
import {
  useHolidaysForDate,
  useLeaveBalances,
  useMyApprovedLeavesForDate,
  useMyAttendanceHistory,
  useMyAttendanceStatus,
  useMyLeaves,
  useMyPayrollList,
  useMyProfile,
  useMyTodayAttendance,
  useUnreadCount,
  useUpcomingHolidays,
} from "../query/hooks";
import { palette, radius, spacing, type BadgeTone } from "../theme";
import {
  Badge,
  Card,
  Empty,
  ErrorBanner,
  Screen,
  SectionHeader,
  SkeletonBox,
} from "../ui";
import { money } from "../validation";

const message = (err: unknown) =>
  err instanceof Error ? err.message : "Unable to load this section.";

function statusBadgeTone(status: string): BadgeTone {
  switch (status) {
    case "PRESENT":
    case "APPROVED":
    case "PAID":
      return "success";
    case "ABSENT":
    case "REJECTED":
      return "danger";
    case "HALF_DAY":
    case "PARTIAL":
    case "PENDING":
    case "INCOMPLETE":
      return "warning";
    case "HOLIDAY":
      return "info";
    case "ON_LEAVE":
      return "leave";
    default:
      return "neutral";
  }
}

export function HomeScreen({ open }: { open: (tab: EmployeeTab) => void }) {
  const today = companyTodayIso();
  const clock = companyClockSummary();

  const profileQuery = useMyProfile();
  const statusQuery = useMyAttendanceStatus();
  const todayQuery = useMyTodayAttendance(today);
  const historyQuery = useMyAttendanceHistory({
    page: 0,
    limit: 5,
    sortBy: "workDate",
    sortDirection: "desc",
  });
  const balancesQuery = useLeaveBalances();
  const leavesQuery = useMyLeaves(0, 3);
  const approvedTodayLeavesQuery = useMyApprovedLeavesForDate(today);
  const todayHolidayQuery = useHolidaysForDate(today);
  const holidaysQuery = useUpcomingHolidays();
  const unreadQuery = useUnreadCount();
  const payrollQuery = useMyPayrollList(0, 1);

  const isRefreshing =
    statusQuery.isRefetching ||
    historyQuery.isRefetching ||
    balancesQuery.isRefetching ||
    leavesQuery.isRefetching ||
    holidaysQuery.isRefetching ||
    unreadQuery.isRefetching ||
    payrollQuery.isRefetching;

  const refreshAll = () => {
    void Promise.all([
      profileQuery.refetch(),
      statusQuery.refetch(),
      todayQuery.refetch(),
      historyQuery.refetch(),
      balancesQuery.refetch(),
      leavesQuery.refetch(),
      approvedTodayLeavesQuery.refetch(),
      todayHolidayQuery.refetch(),
      holidaysQuery.refetch(),
      unreadQuery.refetch(),
      payrollQuery.refetch(),
    ]);
  };

  const profile = profileQuery.data;
  const fullName = profile ? `${profile.firstName} ${profile.lastName}`.trim() : null;
  const initials = profile
    ? `${profile.firstName?.[0] ?? ""}${profile.lastName?.[0] ?? ""}`.toUpperCase()
    : "PF";

  const totalAvailableLeave = balancesQuery.data
    ? balancesQuery.data.reduce(
        (sum, b) => sum + (Number.isFinite(b.availableDays) ? b.availableDays : 0),
        0,
      )
    : null;

  const unreadCount = unreadQuery.data?.unreadCount ?? null;
  const latestPayroll = payrollQuery.data?.items?.[0] ?? null;
  const upcomingHoliday = holidaysQuery.data?.[0] ?? null;
  const workedMinutesToday =
    statusQuery.data?.attendance?.totalWorkedMinutes ??
    todayQuery.data?.totalWorkedMinutes ??
    0;

  return (
    <Screen refreshing={isRefreshing} onRefresh={refreshAll}>
      {/* Greeting Header */}
      <View style={local.greetingBanner}>
        <View style={local.greetingLeft}>
          <Text style={local.greetingEyebrow}>{clock.greeting}</Text>
          <Text style={local.greetingTitle}>{fullName || "Welcome back"}</Text>
          {profile ? (
            <View style={local.roleRow}>
              <Text style={local.roleText}>
                {profile.designation || "Employee"} · {profile.employeeCode}
              </Text>
            </View>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open Profile"
          onPress={() => open("Profile")}
          style={local.avatar}
        >
          <Text style={local.avatarText}>{initials}</Text>
        </Pressable>
      </View>

      {/* Prominent Attendance Check-in / Check-out Hero */}
      <AttendancePunchCard
        statusData={statusQuery.data ?? null}
        todayRecord={todayQuery.data ?? null}
        holidays={todayHolidayQuery.data ?? []}
        approvedLeaves={approvedTodayLeavesQuery.data?.content ?? []}
        loading={statusQuery.isLoading}
        error={statusQuery.isError ? message(statusQuery.error) : null}
        onRetry={() => void statusQuery.refetch()}
      />

      {/* 2x2 Quick Metric Grid */}
      <View style={local.statsGrid}>
        <Pressable
          accessibilityRole="button"
          onPress={() => open("Attendance")}
          style={({ pressed }) => [local.statCard, pressed && local.pressed]}
        >
          <View style={local.statTop}>
            <Text style={local.statLabel}>Logged Today</Text>
            <ClockIcon size={15} color={palette.primary} />
          </View>
          {statusQuery.isLoading ? (
            <SkeletonBox width="60%" height={22} />
          ) : statusQuery.isError ? (
            <Text style={local.statError}>Unavailable</Text>
          ) : (
            <Text style={local.statValue}>{formatDuration(workedMinutesToday)}</Text>
          )}
          <Text style={local.statHint}>Tap for calendar &amp; logs</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => open("Leave")}
          style={({ pressed }) => [local.statCard, pressed && local.pressed]}
        >
          <View style={local.statTop}>
            <Text style={local.statLabel}>Leave Balance</Text>
            <CalendarIcon size={15} color={palette.leave} />
          </View>
          {balancesQuery.isLoading ? (
            <SkeletonBox width="60%" height={22} />
          ) : balancesQuery.isError ? (
            <Text style={local.statError}>Unavailable</Text>
          ) : (
            <Text style={local.statValue}>
              {totalAvailableLeave !== null ? `${totalAvailableLeave}d` : "—"}
            </Text>
          )}
          <Text style={local.statHint}>Available days</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => open("Notifications")}
          style={({ pressed }) => [local.statCard, pressed && local.pressed]}
        >
          <View style={local.statTop}>
            <Text style={local.statLabel}>Alerts</Text>
            {unreadCount !== null && unreadCount > 0 && (
              <View style={local.unreadDot} />
            )}
          </View>
          {unreadQuery.isLoading ? (
            <SkeletonBox width="45%" height={22} />
          ) : unreadQuery.isError ? (
            <Text style={local.statError}>Unavailable</Text>
          ) : (
            <Text style={local.statValue}>{unreadCount ?? 0}</Text>
          )}
          <Text style={local.statHint}>Unread notifications</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => open("Payroll")}
          style={({ pressed }) => [local.statCard, pressed && local.pressed]}
        >
          <View style={local.statTop}>
            <Text style={local.statLabel}>Latest Pay</Text>
          </View>
          {payrollQuery.isLoading ? (
            <SkeletonBox width="70%" height={22} />
          ) : payrollQuery.isError ? (
            <Text style={local.statError}>Unavailable</Text>
          ) : latestPayroll ? (
            <Text style={local.statValue} numberOfLines={1}>
              {money(latestPayroll.netSalary)}
            </Text>
          ) : (
            <Text style={local.statValue}>—</Text>
          )}
          <Text style={local.statHint}>
            {latestPayroll
              ? `${latestPayroll.payrollMonth}/${latestPayroll.payrollYear} · ${latestPayroll.status}`
              : "No payslips yet"}
          </Text>
        </Pressable>
      </View>

      {/* Recent Attendance */}
      <Card>
        <SectionHeader
          title="Recent attendance"
          subtitle="Your latest daily punches"
          actionLabel="Calendar"
          onAction={() => open("Attendance")}
        />
        {historyQuery.isLoading ? (
          <View style={local.stackGap}>
            <SkeletonBox height={44} />
            <SkeletonBox height={44} />
          </View>
        ) : historyQuery.isError ? (
          <ErrorBanner
            message={message(historyQuery.error)}
            onRetry={() => void historyQuery.refetch()}
          />
        ) : historyQuery.data?.content.length ? (
          <View style={local.list}>
            {historyQuery.data.content.map((item, idx) => {
              const summary = summarizeAttendanceTimes(item, today);
              const isLast = idx === historyQuery.data.content.length - 1;
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  onPress={() => open("Attendance")}
                  style={[local.rowItem, isLast && local.rowItemLast]}
                >
                  <View style={local.rowMain}>
                    <Text style={local.rowTitle}>{formatCalendarDate(item.workDate)}</Text>
                    <Text style={local.rowSub}>
                      In {summary.firstCheckIn} · Out{" "}
                      <Text style={summary.hasMissedCheckout ? local.missedInline : undefined}>
                        {summary.lastCheckOut}
                      </Text>
                    </Text>
                  </View>
                  <View style={local.rowRight}>
                    <Badge
                      label={item.attendanceStatus.replaceAll("_", " ")}
                      tone={statusBadgeTone(item.attendanceStatus)}
                    />
                    <Text style={local.rowMeta}>
                      {summary.hasMissedCheckout && item.totalWorkedMinutes <= 0
                        ? "Missed checkout"
                        : formatDuration(item.totalWorkedMinutes)}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <Empty
            message="No attendance records yet"
            hint="Your check-ins and worked hours will appear here."
          />
        )}
      </Card>

      {/* Recent Leave Requests */}
      <Card>
        <SectionHeader
          title="Leave requests"
          subtitle="Recent leave applications & status"
          actionLabel="Manage"
          onAction={() => open("Leave")}
        />
        {leavesQuery.isLoading ? (
          <SkeletonBox height={44} />
        ) : leavesQuery.isError ? (
          <ErrorBanner
            message={message(leavesQuery.error)}
            onRetry={() => void leavesQuery.refetch()}
          />
        ) : leavesQuery.data?.content.length ? (
          <View style={local.list}>
            {leavesQuery.data.content.map((item, idx) => {
              const isLast = idx === leavesQuery.data.content.length - 1;
              return (
                <View key={item.id} style={[local.rowItem, isLast && local.rowItemLast]}>
                  <View style={local.rowMain}>
                    <Text style={local.rowTitle}>
                      {item.leaveTypeName} ({item.leaveType})
                    </Text>
                    <Text style={local.rowSub}>
                      {formatCalendarDate(item.startDate)}
                      {item.endDate !== item.startDate
                        ? ` – ${formatCalendarDate(item.endDate)}`
                        : ""}{" "}
                      · {item.totalDays} day(s)
                    </Text>
                  </View>
                  <Badge
                    label={item.status}
                    tone={statusBadgeTone(item.status)}
                  />
                </View>
              );
            })}
          </View>
        ) : (
          <Empty
            message="No leave requests yet"
            hint="Need time off? Apply directly from the Leave tab."
          />
        )}
      </Card>

      {/* Upcoming Holidays */}
      <Card>
        <SectionHeader
          title="Upcoming holidays"
          subtitle={upcomingHoliday ? `Next: ${upcomingHoliday.name}` : "Company calendar"}
          actionLabel="View all"
          onAction={() => open("Holidays")}
        />
        {holidaysQuery.isLoading ? (
          <SkeletonBox height={44} />
        ) : holidaysQuery.isError ? (
          <ErrorBanner
            message={message(holidaysQuery.error)}
            onRetry={() => void holidaysQuery.refetch()}
          />
        ) : holidaysQuery.data?.length ? (
          <View style={local.list}>
            {holidaysQuery.data.slice(0, 3).map((item, idx) => {
              const isLast = idx === Math.min(3, holidaysQuery.data.length) - 1;
              return (
                <View key={item.id} style={[local.rowItem, isLast && local.rowItemLast]}>
                  <View style={local.rowMain}>
                    <Text style={local.rowTitle}>{item.name}</Text>
                    {item.description ? (
                      <Text style={local.rowSub} numberOfLines={1}>
                        {item.description}
                      </Text>
                    ) : null}
                  </View>
                  <Badge label={formatCalendarDate(item.date)} tone="info" />
                </View>
              );
            })}
          </View>
        ) : (
          <Empty message="No upcoming holidays scheduled" />
        )}
      </Card>
    </Screen>
  );
}

const local = StyleSheet.create({
  greetingBanner: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 2,
  },
  greetingLeft: {
    flex: 1,
    gap: 2,
  },
  greetingEyebrow: {
    fontSize: 13,
    fontWeight: "600",
    color: palette.muted,
  },
  greetingTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: palette.ink,
    letterSpacing: -0.4,
  },
  roleRow: {
    marginTop: 2,
  },
  roleText: {
    fontSize: 13,
    fontWeight: "600",
    color: palette.primary,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: palette.primarySoft,
    borderWidth: 1.5,
    borderColor: palette.primaryBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 16,
    fontWeight: "800",
    color: palette.primaryDark,
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md,
  },
  statCard: {
    width: "48%",
    flexGrow: 1,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radius.lg,
    padding: spacing.md + 2,
    gap: 6,
  },
  pressed: {
    opacity: 0.85,
  },
  statTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  statLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: palette.muted,
  },
  statValue: {
    fontSize: 21,
    fontWeight: "800",
    color: palette.ink,
    letterSpacing: -0.3,
  },
  statError: {
    fontSize: 14,
    fontWeight: "700",
    color: palette.danger,
  },
  statHint: {
    fontSize: 11,
    color: palette.subtle,
    fontWeight: "500",
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: palette.warning,
  },
  stackGap: {
    gap: 8,
  },
  list: {
    gap: 0,
  },
  rowItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderColor: palette.border,
    gap: 10,
  },
  rowItemLast: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  rowMain: {
    flex: 1,
    gap: 3,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: palette.ink,
  },
  rowSub: {
    fontSize: 12,
    color: palette.muted,
  },
  missedInline: {
    color: palette.danger,
    fontWeight: "700",
  },
  rowRight: {
    alignItems: "flex-end",
    gap: 4,
  },
  rowMeta: {
    fontSize: 11,
    color: palette.muted,
    fontWeight: "600",
  },
});
