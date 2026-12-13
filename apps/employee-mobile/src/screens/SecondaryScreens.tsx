import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import {
  companyTodayIso,
  formatCalendarDate,
  formatDateTimeShort,
  formatWeekdayName,
  parseIsoDateParts,
} from "../attendance-time";
import { payslipIdentity } from "../payslip";
import {
  useApplyLeaveMutation,
  useCancelLeaveMutation,
  useHolidays,
  useLeaveBalances,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useMonthlyLeaveBalance,
  useMyLeaves,
  useMyPayrollDetail,
  useMyPayrollList,
  useMyProfile,
  useNotifications,
  useUnreadCount,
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
  Heading,
  Line,
  Screen,
  SectionHeader,
  SkeletonBox,
  TextField,
} from "../ui";
import { dateTime, LEAVE_TYPES, money, shortDate, validateLeave, type LeaveType } from "../validation";

const SHORT_MONTHS = [
  "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
  "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
] as const;

const message = (err: unknown) =>
  err instanceof Error ? err.message : "Something went wrong. Try again.";

function toneForStatus(status: string): BadgeTone {
  switch (status) {
    case "APPROVED":
    case "PAID":
    case "ACTIVE":
      return "success";
    case "PENDING":
    case "DRAFT":
    case "REVIEWED":
      return "warning";
    case "REJECTED":
    case "INACTIVE":
      return "danger";
    case "FINALIZED":
      return "primary";
    default:
      return "neutral";
  }
}

function Paging({
  page,
  last,
  onPage,
}: {
  page: number;
  last: boolean;
  onPage: (next: number) => void;
}) {
  if (page === 0 && last) return null;
  return (
    <View style={local.pagingRow}>
      {page > 0 ? (
        <Button title="Previous" secondary compact onPress={() => onPage(page - 1)} />
      ) : (
        <View />
      )}
      {!last ? (
        <Button title="Next" secondary compact onPress={() => onPage(page + 1)} />
      ) : null}
    </View>
  );
}

export function LeaveScreen({
  selected,
  setSelected,
}: {
  selected: string | null;
  setSelected: (id: string | null) => void;
}) {
  const today = companyTodayIso();
  const [page, setPage] = useState(0);
  const [leaveType, setLeaveType] = useState<LeaveType>("CL");
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [reason, setReason] = useState("");

  const balancesQuery = useLeaveBalances();
  const periodQuery = useMonthlyLeaveBalance(today.slice(0, 7));
  const requestsQuery = useMyLeaves(page, 15);
  const applyMutation = useApplyLeaveMutation();
  const cancelMutation = useCancelLeaveMutation();

  const details = requestsQuery.data?.content.find((item) => item.id === selected) ?? null;

  const submitLeave = async () => {
    const invalid = validateLeave({ leaveType, startDate, endDate, reason }, today);
    if (invalid) {
      Alert.alert("Leave", invalid);
      return;
    }
    try {
      await applyMutation.mutateAsync({
        leaveType,
        startDate,
        endDate,
        reason: reason.trim(),
      });
      setReason("");
      Alert.alert("Leave submitted", "Your request is awaiting review.");
    } catch (cause) {
      Alert.alert("Leave", message(cause));
    }
  };

  const refreshAll = () => {
    void Promise.all([
      balancesQuery.refetch(),
      periodQuery.refetch(),
      requestsQuery.refetch(),
    ]);
  };

  if (details) {
    return (
      <Screen
        leading={
          <Button title="Back to leave requests" secondary onPress={() => setSelected(null)} />
        }
        refreshing={requestsQuery.isRefetching}
        onRefresh={refreshAll}
      >
        <Card>
          <View style={local.topRow}>
            <Heading>{details.leaveTypeName}</Heading>
            <Badge label={details.status} tone={toneForStatus(details.status)} />
          </View>
          <Line label="Leave type" value={`${details.leaveTypeName} (${details.leaveType})`} />
          <Line
            label="Dates"
            value={`${formatCalendarDate(details.startDate)} – ${formatCalendarDate(details.endDate)}`}
          />
          <Line label="Duration" value={`${details.totalDays} day(s)`} />
          <Line label="Paid leave" value={details.paid ? "Yes" : "No"} />
          <Line label="Reason" value={details.reason} last={!details.adminRemarks && !details.reviewedAt} />
          {details.adminRemarks ? (
            <Line label="HR remarks" value={details.adminRemarks} last={!details.reviewedAt} />
          ) : null}
          {details.reviewedAt ? (
            <Line label="Reviewed" value={dateTime(details.reviewedAt)} last />
          ) : null}
          {details.status === "PENDING" && (
            <Button
              title="Cancel leave request"
              danger
              loading={cancelMutation.isPending}
              disabled={cancelMutation.isPending}
              onPress={() =>
                Alert.alert("Cancel leave?", "This leave request will be cancelled.", [
                  { text: "Keep" },
                  {
                    text: "Cancel leave",
                    style: "destructive",
                    onPress: () => {
                      void cancelMutation
                        .mutateAsync(details.id)
                        .then(() => setSelected(null))
                        .catch((err) => Alert.alert("Leave", message(err)));
                    },
                  },
                ])
              }
            />
          )}
        </Card>
      </Screen>
    );
  }

  return (
    <Screen
      refreshing={
        balancesQuery.isRefetching || periodQuery.isRefetching || requestsQuery.isRefetching
      }
      onRefresh={refreshAll}
    >
      <Card>
        <SectionHeader title="Leave balances" subtitle="Allocated days for the current year" />
        {balancesQuery.isLoading ? (
          <SkeletonBox height={52} />
        ) : balancesQuery.isError ? (
          <ErrorBanner
            message={message(balancesQuery.error)}
            onRetry={() => void balancesQuery.refetch()}
          />
        ) : balancesQuery.data?.length ? (
          <View style={local.balanceGrid}>
            {balancesQuery.data.map((item) => (
              <View key={item.id} style={local.balanceTile}>
                <View style={local.balanceTop}>
                  <Text style={local.balanceCode}>{item.leaveType}</Text>
                  <Text style={local.balanceValue}>{item.availableDays}d</Text>
                </View>
                <Text style={local.balanceName} numberOfLines={1}>
                  {item.leaveTypeName}
                </Text>
                <Text style={local.balanceMeta}>
                  {item.pendingDays} pending · {item.usedDays} used
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <Empty message="No leave balance is assigned." />
        )}

        <View style={local.divider} />
        <Text style={local.subSectionTitle}>Current month ledger</Text>
        {periodQuery.isLoading ? (
          <SkeletonBox height={36} />
        ) : periodQuery.isError ? (
          <ErrorBanner
            message={`Monthly leave balance unavailable: ${message(periodQuery.error)}`}
            onRetry={() => void periodQuery.refetch()}
          />
        ) : periodQuery.data?.length ? (
          periodQuery.data.map((item, idx) => (
            <Line
              key={item.id}
              label={`${item.leaveType} · ${item.period}`}
              value={`${item.availableDays} available · ${item.usedDays} used`}
              last={idx === periodQuery.data.length - 1}
            />
          ))
        ) : (
          <Empty message="No monthly leave balance is assigned." />
        )}
      </Card>

      <Card>
        <SectionHeader title="Apply for leave" subtitle="Submit a request for HR review" />
        <Choices
          label="Leave type"
          options={LEAVE_TYPES}
          value={leaveType}
          onChange={setLeaveType}
        />
        <DateField
          label="Start date"
          value={startDate}
          onChange={(value) => {
            setStartDate(value);
            if (endDate < value) setEndDate(value);
          }}
          minimumDate={new Date()}
        />
        <DateField
          label="End date"
          value={endDate}
          onChange={setEndDate}
          minimumDate={new Date(`${startDate}T00:00:00`)}
        />
        <TextField
          label="Reason"
          value={reason}
          onChangeText={setReason}
          placeholder="Briefly describe the reason for leave…"
          multiline
          maxLength={500}
        />
        <Button
          title="Submit leave request"
          loading={applyMutation.isPending}
          disabled={applyMutation.isPending}
          onPress={() => void submitLeave()}
        />
      </Card>

      <Card>
        <SectionHeader title="My leave requests" subtitle="Select any request to inspect" />
        {requestsQuery.isLoading ? (
          <SkeletonBox height={52} />
        ) : requestsQuery.isError ? (
          <ErrorBanner
            message={message(requestsQuery.error)}
            onRetry={() => void requestsQuery.refetch()}
          />
        ) : requestsQuery.data?.content.length ? (
          <>
            {requestsQuery.data.content.map((item, idx) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                onPress={() => setSelected(item.id)}
                style={[
                  local.listRow,
                  idx === requestsQuery.data.content.length - 1 && local.listRowLast,
                ]}
              >
                <View style={local.listMain}>
                  <Text style={local.listTitle}>
                    {item.leaveTypeName} ({item.leaveType})
                  </Text>
                  <Text style={local.listSub}>
                    {formatCalendarDate(item.startDate)}
                    {item.endDate !== item.startDate
                      ? ` – ${formatCalendarDate(item.endDate)}`
                      : ""}{" "}
                    · {item.totalDays} day(s)
                  </Text>
                </View>
                <Badge label={item.status} tone={toneForStatus(item.status)} />
              </Pressable>
            ))}
            <Paging page={page} last={requestsQuery.data.last} onPage={setPage} />
          </>
        ) : (
          <Empty message="No leave requests yet." />
        )}
      </Card>
    </Screen>
  );
}

export function HolidaysScreen() {
  const query = useHolidays();
  return (
    <Screen
      loading={query.isLoading}
      error={query.isError ? message(query.error) : null}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
    >
      <Card>
        <SectionHeader title="Company holidays" subtitle="Observed holidays for this year" />
        {query.data?.length ? (
          query.data.map((item, idx) => {
            const parts = parseIsoDateParts(item.date.slice(0, 10));
            const monthLabel = parts ? SHORT_MONTHS[parts.month - 1] : "";
            const dayLabel = parts ? String(parts.day).padStart(2, "0") : "—";
            return (
              <View
                key={item.id}
                style={[local.holidayRow, idx === query.data.length - 1 && local.listRowLast]}
              >
                <View style={local.dateBlock}>
                  <Text style={local.dateBlockMonth}>{monthLabel}</Text>
                  <Text style={local.dateBlockDay}>{dayLabel}</Text>
                </View>
                <View style={local.listMain}>
                  <Text style={local.listTitle}>{item.name}</Text>
                  <Text style={local.listSub}>
                    {formatWeekdayName(item.date)}
                    {item.description ? ` · ${item.description}` : ""}
                  </Text>
                </View>
              </View>
            );
          })
        ) : (
          <Empty message="No holidays are published." />
        )}
      </Card>
    </Screen>
  );
}

export function PayrollScreen({
  selected,
  setSelected,
}: {
  selected: string | null;
  setSelected: (id: string | null) => void;
}) {
  const [page, setPage] = useState(0);
  const listQuery = useMyPayrollList(page, 15, !selected);
  const detailQuery = useMyPayrollDetail(selected);

  if (selected) {
    const payslip = detailQuery.data ?? null;
    const identity = payslip ? payslipIdentity(payslip) : null;
    return (
      <Screen
        leading={<Button title="Back to payroll" secondary onPress={() => setSelected(null)} />}
        loading={detailQuery.isLoading}
        error={detailQuery.isError ? message(detailQuery.error) : null}
        refreshing={detailQuery.isRefetching}
        onRefresh={() => void detailQuery.refetch()}
      >
        {payslip && (
          <Card>
            <View style={local.topRow}>
              <Heading>
                Payslip · {payslip.payrollMonth}/{payslip.payrollYear}
              </Heading>
              <Badge label={payslip.status} tone={toneForStatus(payslip.status)} />
            </View>
            <View style={local.netPayBox}>
              <Text style={local.netPayLabel}>Net salary</Text>
              <Text style={local.netPayValue}>{money(payslip.netSalary)}</Text>
            </View>
            <Line label="Employee" value={identity?.employee} />
            <Line label="Department" value={identity?.department} />
            <Line label="Monthly fixed salary" value={identity?.monthlyFixedSalary} />
            <Line label="Scheduled days" value={payslip.scheduledWorkingDays} />
            <Line label="Attended days" value={payslip.attendedDays} />
            <Line label="Paid leave days" value={payslip.paidLeaveDays} />
            <Line label="Unpaid leave days" value={payslip.unpaidLeaveDays} />
            <Line label="Salary deduction" value={money(payslip.salaryDeduction)} last />

            <View style={local.divider} />
            <Text style={local.subSectionTitle}>Earnings</Text>
            {payslip.earnings?.map((item, idx) => (
              <Line
                key={`${item.type}-${idx}`}
                label={item.description || item.type}
                value={money(item.amount)}
              />
            ))}
            <Line label="Total earnings" value={money(payslip.totalEarnings)} last />

            <View style={local.divider} />
            <Text style={local.subSectionTitle}>Deductions</Text>
            {payslip.deductions?.map((item, idx) => (
              <Line
                key={`${item.type}-${idx}`}
                label={item.description || item.type}
                value={money(item.amount)}
              />
            ))}
            <Line label="Total deductions" value={money(payslip.totalDeductions)} last={!payslip.paidAt} />
            {payslip.paidAt ? <Line label="Paid on" value={dateTime(payslip.paidAt)} last /> : null}
          </Card>
        )}
      </Screen>
    );
  }

  return (
    <Screen
      loading={listQuery.isLoading}
      error={listQuery.isError ? message(listQuery.error) : null}
      refreshing={listQuery.isRefetching}
      onRefresh={() => void listQuery.refetch()}
    >
      <Card>
        <SectionHeader title="My payroll" subtitle="Select a period to view payslip" />
        {listQuery.data?.items.length ? (
          <>
            {listQuery.data.items.map((item, idx) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                onPress={() => setSelected(item.id)}
                style={[
                  local.listRow,
                  idx === listQuery.data.items.length - 1 && local.listRowLast,
                ]}
              >
                <View style={local.listMain}>
                  <Text style={local.listTitle}>
                    {item.payrollMonth}/{item.payrollYear}
                  </Text>
                  <Text style={local.payrollAmount}>{money(item.netSalary)}</Text>
                </View>
                <Badge label={item.status} tone={toneForStatus(item.status)} />
              </Pressable>
            ))}
            <Paging page={page} last={!listQuery.data.hasNext} onPage={setPage} />
          </>
        ) : (
          <Empty message="No payroll records yet." />
        )}
      </Card>
    </Screen>
  );
}

export function NotificationsScreen() {
  const [page, setPage] = useState(0);
  const listQuery = useNotifications(page, 20);
  const unreadQuery = useUnreadCount();
  const markOne = useMarkNotificationReadMutation();
  const markAll = useMarkAllNotificationsReadMutation();

  const busy = markOne.isPending || markAll.isPending;
  const unread = unreadQuery.data?.unreadCount ?? 0;

  return (
    <Screen
      loading={listQuery.isLoading}
      error={listQuery.isError ? message(listQuery.error) : null}
      refreshing={listQuery.isRefetching || unreadQuery.isRefetching}
      onRefresh={() => {
        void listQuery.refetch();
        void unreadQuery.refetch();
      }}
    >
      <Card>
        <SectionHeader
          title="Notifications"
          subtitle={`${unread} unread`}
          actionLabel={unread > 0 ? "Mark all read" : undefined}
          onAction={
            unread > 0 && !busy
              ? () => {
                  void markAll.mutateAsync().catch((err) => Alert.alert("Notifications", message(err)));
                }
              : undefined
          }
        />
        {listQuery.data?.content.length ? (
          <>
            {listQuery.data.content.map((item, idx) => (
              <View
                key={item.id}
                style={[
                  local.notifRow,
                  !item.isRead && local.notifRowUnread,
                  idx === listQuery.data.content.length - 1 && local.listRowLast,
                ]}
              >
                <View style={local.topRow}>
                  <View style={local.notifTitleRow}>
                    {!item.isRead && <View style={local.dot} />}
                    <Text
                      style={[
                        local.notifTitle,
                        item.isRead ? local.notifTitleRead : local.notifTitleUnread,
                      ]}
                    >
                      {item.title}
                    </Text>
                  </View>
                  <Text style={local.notifTime}>{formatDateTimeShort(item.createdAt)}</Text>
                </View>
                <Text style={local.listSub}>{item.message}</Text>
                {!item.isRead && (
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => {
                      void markOne
                        .mutateAsync(item.id)
                        .catch((err) => Alert.alert("Notifications", message(err)));
                    }}
                    style={local.markReadBtn}
                  >
                    <Text style={local.markReadText}>Mark as read</Text>
                  </Pressable>
                )}
              </View>
            ))}
            <Paging page={page} last={listQuery.data.last} onPage={setPage} />
          </>
        ) : (
          <Empty message="No notifications yet." />
        )}
      </Card>
    </Screen>
  );
}

export function ProfileScreen() {
  const query = useMyProfile();
  const item = query.data;
  const initials = item
    ? `${item.firstName?.[0] ?? ""}${item.lastName?.[0] ?? ""}`.toUpperCase()
    : "PF";

  return (
    <Screen
      loading={query.isLoading}
      error={query.isError ? message(query.error) : null}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
    >
      {item && (
        <>
          <Card>
            <View style={local.profileTop}>
              <View style={local.profileAvatar}>
                <Text style={local.profileAvatarText}>{initials}</Text>
              </View>
              <View style={local.listMain}>
                <Text style={local.profileName}>
                  {item.firstName} {item.lastName}
                </Text>
                <Text style={local.listSub}>
                  {item.designation || "Employee"} · {item.employeeCode}
                </Text>
                <View style={local.profileBadgeWrap}>
                  <Badge
                    label={item.employmentStatus}
                    tone={toneForStatus(item.employmentStatus)}
                  />
                </View>
              </View>
            </View>
          </Card>

          <Card>
            <SectionHeader title="Employment details" />
            <Line label="Work email" value={item.email} />
            <Line label="Phone" value={item.phone || "—"} />
            <Line label="Employment type" value={item.employmentType} />
            <Line label="Joining date" value={shortDate(item.joiningDate)} />
            <Line label="Work location" value={item.workLocation || "—"} />
            <Line label="Date of birth" value={shortDate(item.dateOfBirth)} />
            <Line label="Gender" value={item.gender || "—"} last />
          </Card>

          {item.address && (
            <Card>
              <SectionHeader title="Address" />
              <Line
                label="Street"
                value={[item.address.addressLine1, item.address.addressLine2]
                  .filter(Boolean)
                  .join(", ")}
              />
              <Line label="City" value={item.address.city} />
              <Line label="State" value={item.address.state} />
              <Line label="Postal code" value={item.address.postalCode} />
              <Line label="Country" value={item.address.country} last />
            </Card>
          )}

          {item.emergencyContact && (
            <Card>
              <SectionHeader title="Emergency contact" />
              <Line label="Name" value={item.emergencyContact.name} />
              <Line label="Relationship" value={item.emergencyContact.relationship} />
              <Line label="Phone" value={item.emergencyContact.phone} last />
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}

const local = StyleSheet.create({
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },
  pagingRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: spacing.sm,
  },
  balanceGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  balanceTile: {
    width: "48%",
    flexGrow: 1,
    backgroundColor: palette.surfaceAlt,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 2,
  },
  balanceTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
  },
  balanceCode: {
    fontSize: 12,
    fontWeight: "600",
    color: palette.primaryDark,
  },
  balanceValue: {
    fontSize: 18,
    fontWeight: "600",
    color: palette.ink,
    fontVariant: ["tabular-nums"],
  },
  balanceName: {
    fontSize: 12.5,
    fontWeight: "500",
    color: palette.inkSecondary,
  },
  balanceMeta: {
    fontSize: 11.5,
    color: palette.muted,
    fontVariant: ["tabular-nums"],
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.border,
    marginVertical: 2,
  },
  subSectionTitle: {
    fontSize: 13.5,
    fontWeight: "600",
    color: palette.ink,
  },
  listRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    gap: 10,
  },
  listRowLast: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  listMain: {
    flex: 1,
    gap: 2,
  },
  listTitle: {
    fontSize: 13.5,
    fontWeight: "600",
    color: palette.ink,
  },
  listSub: {
    fontSize: 12.5,
    color: palette.muted,
    lineHeight: 18,
  },
  holidayRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    gap: 12,
  },
  dateBlock: {
    width: 44,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: palette.surfaceAlt,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    alignItems: "center",
    justifyContent: "center",
  },
  dateBlockMonth: {
    fontSize: 9.5,
    fontWeight: "600",
    color: palette.muted,
    letterSpacing: 0.4,
  },
  dateBlockDay: {
    fontSize: 15,
    fontWeight: "700",
    color: palette.ink,
    fontVariant: ["tabular-nums"],
  },
  payrollAmount: {
    fontSize: 15,
    fontWeight: "600",
    color: palette.ink,
    fontVariant: ["tabular-nums"],
  },
  netPayBox: {
    backgroundColor: palette.surfaceAlt,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    borderRadius: radius.md,
    paddingVertical: 12,
    paddingHorizontal: spacing.md,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  netPayLabel: {
    fontSize: 13,
    fontWeight: "500",
    color: palette.muted,
  },
  netPayValue: {
    fontSize: 21,
    fontWeight: "700",
    color: palette.ink,
    fontVariant: ["tabular-nums"],
  },
  notifRow: {
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    gap: 4,
  },
  notifRowUnread: {
    borderLeftWidth: 2.5,
    borderLeftColor: palette.primary,
    paddingLeft: 10,
  },
  notifTitleRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  notifTitle: {
    fontSize: 13.5,
    flex: 1,
  },
  notifTitleUnread: {
    fontWeight: "600",
    color: palette.ink,
  },
  notifTitleRead: {
    fontWeight: "500",
    color: palette.inkSecondary,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: palette.primary,
  },
  notifTime: {
    fontSize: 11.5,
    color: palette.subtle,
    fontVariant: ["tabular-nums"],
  },
  markReadBtn: {
    alignSelf: "flex-start",
    paddingTop: 2,
  },
  markReadText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: palette.primary,
  },
  profileTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  profileAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: palette.primarySoft,
    borderWidth: 1,
    borderColor: palette.primaryBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  profileAvatarText: {
    fontSize: 17,
    fontWeight: "600",
    color: palette.primaryDark,
  },
  profileName: {
    fontSize: 17.5,
    fontWeight: "600",
    color: palette.ink,
  },
  profileBadgeWrap: {
    marginTop: 4,
  },
});
