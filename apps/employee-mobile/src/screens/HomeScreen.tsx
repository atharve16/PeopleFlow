import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { summarizeAttendanceTimes } from "../attendance-calendar";
import {
  companyClockSummary,
  companyTodayIso,
  formatCalendarDate,
  formatDuration,
} from "../attendance-time";
import { AttendancePunchCard } from "../components/AttendancePunchCard";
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
  const [lowerSectionsVisible, setLowerSectionsVisible] = useState(false);
  const today = companyTodayIso();
  const clock = companyClockSummary();

  const statusQuery = useMyAttendanceStatus();
  const secondaryEnabled = lowerSectionsVisible && statusQuery.isSuccess;
  const profileQuery = useMyProfile(secondaryEnabled);
  const historyQuery = useMyAttendanceHistory({
    page: 0,
    limit: 5,
    sortBy: "workDate",
    sortDirection: "desc",
  }, secondaryEnabled);
  const balancesQuery = useLeaveBalances(secondaryEnabled);
  const leavesQuery = useMyLeaves(0, 3, secondaryEnabled);
  const approvedTodayLeavesQuery = useMyApprovedLeavesForDate(today, secondaryEnabled);
  const todayHolidayQuery = useHolidaysForDate(today, secondaryEnabled);
  const holidaysQuery = useUpcomingHolidays(secondaryEnabled);
  const unreadQuery = useUnreadCount(secondaryEnabled);
  const payrollQuery = useMyPayrollList(0, 1, secondaryEnabled);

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
      statusQuery.refetch(),
      ...(secondaryEnabled ? [profileQuery.refetch(), historyQuery.refetch(), balancesQuery.refetch(),
        leavesQuery.refetch(), approvedTodayLeavesQuery.refetch(), todayHolidayQuery.refetch(),
        holidaysQuery.refetch(), unreadQuery.refetch(), payrollQuery.refetch()] : []),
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
    statusQuery.data?.attendance?.totalWorkedMinutes ?? 0;

  return (
    <Screen refreshing={isRefreshing} onRefresh={refreshAll} onScroll={(offsetY) => { if (offsetY > 180) setLowerSectionsVisible(true); }}>
      {/* Compact Greeting Row */}
      <View style={local.greetingBanner}>
        <View style={local.greetingLeft}>
          <Text style={local.greetingEyebrow}>{clock.greeting}</Text>
          <Text style={local.greetingTitle}>{fullName || "Welcome back"}</Text>
          {profile ? (
            <Text style={local.roleText}>
              {profile.designation || "Employee"} · {profile.employeeCode}
            </Text>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open Profile"
          onPress={() => open("Profile")}
          style={({ pressed }) => [local.avatar, pressed && local.pressed]}
        >
          <Text style={local.avatarText}>{initials}</Text>
        </Pressable>
      </View>

      {/* Attendance Check-in / Check-out */}
      <AttendancePunchCard
        statusData={statusQuery.data ?? null}
        todayRecord={null}
        holidays={todayHolidayQuery.data ?? []}
        approvedLeaves={approvedTodayLeavesQuery.data?.content ?? []}
        loading={statusQuery.isLoading}
        actionEnabled={statusQuery.isSuccess && !statusQuery.isFetching}
        statusUpdatedAt={statusQuery.dataUpdatedAt}
        error={statusQuery.isError ? message(statusQuery.error) : null}
        onRetry={() => void statusQuery.refetch()}
      />

      {/* Compact 2x2 Quick Summary Grid */}
      <View style={local.statsGrid}>
        <Pressable
          accessibilityRole="button"
          onPress={() => open("Attendance")}
          style={({ pressed }) => [local.statCard, pressed && local.pressed]}
        >
          <Text style={local.statLabel}>Logged today</Text>
          {statusQuery.isLoading ? (
            <SkeletonBox width="55%" height={20} />
          ) : statusQuery.isError && !statusQuery.data ? (
            <Text style={local.statError}>Unavailable</Text>
          ) : (
            <Text style={local.statValue}>{formatDuration(workedMinutesToday)}</Text>
          )}
          <Text style={local.statHint}>Attendance log</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => open("Leave")}
          style={({ pressed }) => [local.statCard, pressed && local.pressed]}
        >
          <Text style={local.statLabel}>Leave balance</Text>
          {!secondaryEnabled ? (
            <Text style={local.statValue}>—</Text>
          ) : balancesQuery.isLoading ? (
            <SkeletonBox width="55%" height={20} />
          ) : balancesQuery.isError && !balancesQuery.data ? (
            <Text style={local.statError}>Unavailable</Text>
          ) : (
            <Text style={local.statValue}>
              {totalAvailableLeave !== null ? `${totalAvailableLeave} days` : "—"}
            </Text>
          )}
          <Text style={local.statHint}>Available</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => open("Notifications")}
          style={({ pressed }) => [local.statCard, pressed && local.pressed]}
        >
          <View style={local.statTop}>
            <Text style={local.statLabel}>Notifications</Text>
            {unreadCount !== null && unreadCount > 0 && <View style={local.unreadDot} />}
          </View>
          {!secondaryEnabled ? (
            <Text style={local.statValue}>—</Text>
          ) : unreadQuery.isLoading ? (
            <SkeletonBox width="40%" height={20} />
          ) : unreadQuery.isError && !unreadQuery.data ? (
            <Text style={local.statError}>Unavailable</Text>
          ) : (
            <Text style={local.statValue}>{unreadCount ?? 0}</Text>
          )}
          <Text style={local.statHint}>Unread</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => open("Payroll")}
          style={({ pressed }) => [local.statCard, pressed && local.pressed]}
        >
          <Text style={local.statLabel}>Latest pay</Text>
          {!secondaryEnabled ? (
            <Text style={local.statValue}>—</Text>
          ) : payrollQuery.isLoading ? (
            <SkeletonBox width="70%" height={20} />
          ) : payrollQuery.isError && !payrollQuery.data ? (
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
              : "No payslips"}
          </Text>
        </Pressable>
      </View>

      {/* Recent Attendance */}
      <Card>
        <SectionHeader
          title="Recent attendance"
          subtitle="Latest recorded punches"
          actionLabel="Calendar"
          onAction={() => open("Attendance")}
        />
        {historyQuery.isLoading ? (
          <View style={local.stackGap}>
            <SkeletonBox height={40} />
            <SkeletonBox height={40} />
          </View>
        ) : historyQuery.isError && !historyQuery.data ? (
          <ErrorBanner
            message={message(historyQuery.error)}
            onRetry={() => void historyQuery.refetch()}
          />
        ) : historyQuery.data?.content.length ? (
          <View>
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
          subtitle="Recent applications"
          actionLabel="Manage"
          onAction={() => open("Leave")}
        />
        {leavesQuery.isLoading ? (
          <SkeletonBox height={40} />
        ) : leavesQuery.isError && !leavesQuery.data ? (
          <ErrorBanner
            message={message(leavesQuery.error)}
            onRetry={() => void leavesQuery.refetch()}
          />
        ) : leavesQuery.data?.content.length ? (
          <View>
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
            hint="Apply directly from the Leave tab."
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
          <SkeletonBox height={40} />
        ) : holidaysQuery.isError && !holidaysQuery.data ? (
          <ErrorBanner
            message={message(holidaysQuery.error)}
            onRetry={() => void holidaysQuery.refetch()}
          />
        ) : holidaysQuery.data?.length ? (
          <View>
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
                  <Text style={local.holidayDate}>{formatCalendarDate(item.date)}</Text>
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
    paddingVertical: 2,
  },
  greetingLeft: {
    flex: 1,
    gap: 1,
  },
  greetingEyebrow: {
    fontSize: 12.5,
    fontWeight: "500",
    color: palette.muted,
  },
  greetingTitle: {
    fontSize: 20,
    fontWeight: "600",
    color: palette.ink,
    letterSpacing: -0.3,
  },
  roleText: {
    fontSize: 12.5,
    fontWeight: "500",
    color: palette.muted,
    marginTop: 1,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: palette.primarySoft,
    borderWidth: 1,
    borderColor: palette.primaryBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 13.5,
    fontWeight: "600",
    color: palette.primaryDark,
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm + 2,
  },
  statCard: {
    width: "48%",
    flexGrow: 1,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md + 2,
    paddingVertical: spacing.md,
    gap: 3,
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
    fontWeight: "500",
    color: palette.muted,
  },
  statValue: {
    fontSize: 18,
    fontWeight: "600",
    color: palette.ink,
    letterSpacing: -0.2,
    fontVariant: ["tabular-nums"],
  },
  statError: {
    fontSize: 13,
    fontWeight: "600",
    color: palette.danger,
  },
  statHint: {
    fontSize: 11.5,
    color: palette.subtle,
    fontWeight: "400",
  },
  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: palette.primary,
  },
  stackGap: {
    gap: 8,
  },
  rowItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    gap: 10,
  },
  rowItemLast: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  rowMain: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: 13.5,
    fontWeight: "600",
    color: palette.ink,
  },
  rowSub: {
    fontSize: 12,
    color: palette.muted,
    fontVariant: ["tabular-nums"],
  },
  missedInline: {
    color: palette.danger,
    fontWeight: "600",
  },
  rowRight: {
    alignItems: "flex-end",
    gap: 3,
  },
  rowMeta: {
    fontSize: 11.5,
    color: palette.muted,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
  holidayDate: {
    fontSize: 12.5,
    fontWeight: "600",
    color: palette.inkSecondary,
    fontVariant: ["tabular-nums"],
  },
});
