import { Pressable, StyleSheet, Text, View } from "react-native";
import type { CalendarDayCell, CalendarGridCell, CalendarStatus, MonthSummary } from "../attendance-calendar";
import { formatMonthTitle } from "../attendance-time";
import { ChevronIcon } from "../icons";
import { palette, radius, spacing } from "../theme";
import { Card, ErrorBanner, SkeletonBox } from "../ui";

const WEEKDAY_HEADERS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

type StatusStyle = {
  bg: string;
  border: string;
  text: string;
  dot?: string;
};

const STATUS_STYLES: Record<CalendarStatus, StatusStyle> = {
  P: {
    bg: palette.successSoft,
    border: palette.successBorder,
    text: palette.successText,
    dot: palette.success,
  },
  A: {
    bg: palette.dangerSoft,
    border: palette.dangerBorder,
    text: palette.dangerText,
    dot: palette.danger,
  },
  H: {
    bg: palette.infoSoft,
    border: palette.infoBorder,
    text: palette.infoText,
    dot: palette.info,
  },
  L: {
    bg: palette.leaveSoft,
    border: palette.leaveBorder,
    text: palette.leaveText,
    dot: palette.leave,
  },
  "-": {
    bg: palette.sundayBg,
    border: "transparent",
    text: palette.sundayText,
  },
  NONE: {
    bg: "transparent",
    border: "transparent",
    text: palette.subtle,
  },
};

const LEGEND_ITEMS: { code: CalendarStatus; label: string }[] = [
  { code: "P", label: "Present" },
  { code: "A", label: "Absent" },
  { code: "H", label: "Holiday" },
  { code: "L", label: "Leave" },
  { code: "-", label: "Sunday" },
];

type Props = {
  year: number;
  monthIndex0: number;
  isCurrentMonth: boolean;
  cells: CalendarGridCell[];
  summary: MonthSummary;
  loading: boolean;
  errorMessage: string | null;
  partialWarning: string | null;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onResetCurrentMonth: () => void;
  onRetry: () => void;
  onSelectDay: (cell: CalendarDayCell) => void;
};

export function AttendanceCalendar({
  year,
  monthIndex0,
  isCurrentMonth,
  cells,
  summary,
  loading,
  errorMessage,
  partialWarning,
  onPrevMonth,
  onNextMonth,
  onResetCurrentMonth,
  onRetry,
  onSelectDay,
}: Props) {
  return (
    <Card>
      {/* Header & Month Navigation */}
      <View style={local.header}>
        <View style={local.titleWrap}>
          <Text style={local.title}>{formatMonthTitle(year, monthIndex0)}</Text>
          {!isCurrentMonth && (
            <Pressable
              accessibilityRole="button"
              onPress={onResetCurrentMonth}
              style={local.todayJump}
            >
              <Text style={local.todayJumpText}>Today</Text>
            </Pressable>
          )}
        </View>
        <View style={local.navRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            onPress={onPrevMonth}
            style={({ pressed }) => [local.navBtn, pressed && local.pressed]}
          >
            <ChevronIcon direction="left" size={15} color={palette.ink} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next month"
            onPress={onNextMonth}
            style={({ pressed }) => [local.navBtn, pressed && local.pressed]}
          >
            <ChevronIcon direction="right" size={15} color={palette.ink} />
          </Pressable>
        </View>
      </View>

      {/* Month Summary Bar */}
      {!loading && !errorMessage && (
        <View style={local.summaryBar}>
          <SummaryItem count={summary.present} label="Present" tone="P" />
          <View style={local.summaryDivider} />
          <SummaryItem count={summary.absent} label="Absent" tone="A" />
          <View style={local.summaryDivider} />
          <SummaryItem count={summary.leaves} label="Leave" tone="L" />
          <View style={local.summaryDivider} />
          <SummaryItem count={summary.holidays} label="Holiday" tone="H" />
        </View>
      )}

      {errorMessage ? (
        <ErrorBanner message={errorMessage} onRetry={onRetry} />
      ) : null}

      {partialWarning && !errorMessage ? (
        <View style={local.warningBox}>
          <Text style={local.warningText}>{partialWarning}</Text>
          <Pressable accessibilityRole="button" onPress={onRetry}>
            <Text style={local.warningRetry}>Retry</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Weekday Column Headers */}
      <View style={local.weekHeader}>
        {WEEKDAY_HEADERS.map((day, idx) => (
          <View key={day} style={local.weekHeaderCell}>
            <Text style={[local.weekHeaderText, idx === 0 && local.sundayHeaderText]}>
              {day}
            </Text>
          </View>
        ))}
      </View>

      {/* Calendar Grid */}
      {loading ? (
        <View style={local.skeletonGrid}>
          {Array.from({ length: 5 }).map((_, rowIdx) => (
            <View key={rowIdx} style={local.skeletonRow}>
              {Array.from({ length: 7 }).map((__, colIdx) => (
                <SkeletonBox key={colIdx} height={44} width="12.5%" borderRadius={radius.sm} />
              ))}
            </View>
          ))}
        </View>
      ) : (
        <View style={local.grid}>
          {cells.map((cell) => {
            if (cell.kind === "EMPTY") {
              return <View key={cell.key} style={local.cellSlot} />;
            }

            const statusStyle = STATUS_STYLES[cell.status];
            const showStatusPill = cell.status !== "NONE";
            const isFutureUnmarked = cell.isFuture && cell.status === "NONE";

            return (
              <View key={cell.date} style={local.cellSlot}>
                <Pressable
                  accessibilityRole={cell.clickable ? "button" : "text"}
                  accessibilityLabel={`${cell.date}${
                    cell.status !== "NONE" ? `, status ${cell.status}` : ""
                  }`}
                  disabled={!cell.clickable}
                  onPress={cell.clickable ? () => onSelectDay(cell) : undefined}
                  style={({ pressed }) => [
                    local.dayTile,
                    showStatusPill && {
                      backgroundColor: statusStyle.bg,
                      borderColor: statusStyle.border,
                    },
                    !showStatusPill && local.unmarkedTile,
                    cell.isToday && local.todayTile,
                    pressed && cell.clickable && local.pressed,
                  ]}
                >
                  <Text
                    style={[
                      local.dayNumber,
                      cell.isSunday && local.sundayNumber,
                      isFutureUnmarked && local.futureNumber,
                      cell.isToday && local.todayNumber,
                    ]}
                  >
                    {cell.dayNumber}
                  </Text>

                  {showStatusPill ? (
                    <View style={local.statusRow}>
                      <Text
                        style={[
                          local.statusCode,
                          { color: statusStyle.text },
                          cell.status === "-" && local.sundayCode,
                        ]}
                      >
                        {cell.status}
                      </Text>
                      {cell.hasMissedCheckout && <View style={local.missedAlertDot} />}
                    </View>
                  ) : (
                    <Text style={local.emptyCode}> </Text>
                  )}
                </Pressable>
              </View>
            );
          })}
        </View>
      )}

      {/* Legend */}
      <View style={local.legend}>
        {LEGEND_ITEMS.map((item) => {
          const st = STATUS_STYLES[item.code];
          return (
            <View key={item.code} style={local.legendItem}>
              <View
                style={[
                  local.legendChip,
                  { backgroundColor: st.bg, borderColor: st.border },
                  item.code === "-" && { borderColor: palette.border },
                ]}
              >
                <Text style={[local.legendCode, { color: st.text }]}>{item.code}</Text>
              </View>
              <Text style={local.legendLabel}>{item.label}</Text>
            </View>
          );
        })}
      </View>
      <Text style={local.tapHint}>Select any P, A, H, or L day to view details.</Text>
    </Card>
  );
}

function SummaryItem({
  count,
  label,
  tone,
}: {
  count: number;
  label: string;
  tone: CalendarStatus;
}) {
  const st = STATUS_STYLES[tone];
  return (
    <View style={local.summaryItem}>
      <View style={local.summaryCountRow}>
        {st.dot ? <View style={[local.summaryDot, { backgroundColor: st.dot }]} /> : null}
        <Text style={local.summaryCount}>{count}</Text>
      </View>
      <Text style={local.summaryLabel}>{label}</Text>
    </View>
  );
}

const local = StyleSheet.create({
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  titleWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  title: {
    fontSize: 16.5,
    fontWeight: "600",
    color: palette.ink,
    letterSpacing: -0.2,
  },
  todayJump: {
    backgroundColor: palette.primarySoft,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.primaryBorder,
    borderRadius: radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  todayJumpText: {
    fontSize: 11.5,
    fontWeight: "600",
    color: palette.primaryDark,
  },
  navRow: {
    flexDirection: "row",
    gap: 6,
  },
  navBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: {
    opacity: 0.72,
  },
  summaryBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: palette.surfaceAlt,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    borderRadius: radius.md,
    paddingVertical: 9,
  },
  summaryItem: {
    flex: 1,
    alignItems: "center",
    gap: 1,
  },
  summaryCountRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  summaryDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  summaryCount: {
    fontSize: 14,
    fontWeight: "600",
    color: palette.ink,
    fontVariant: ["tabular-nums"],
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: "500",
    color: palette.muted,
  },
  summaryDivider: {
    width: StyleSheet.hairlineWidth,
    height: 22,
    backgroundColor: palette.borderStrong,
  },
  warningBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    backgroundColor: palette.warningSoft,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.warningBorder,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  warningText: {
    flex: 1,
    fontSize: 12,
    color: palette.warningText,
    lineHeight: 17,
  },
  warningRetry: {
    fontSize: 12,
    fontWeight: "600",
    color: palette.primary,
  },
  weekHeader: {
    flexDirection: "row",
    marginTop: 2,
  },
  weekHeaderCell: {
    width: "14.285%",
    alignItems: "center",
    paddingVertical: 4,
  },
  weekHeaderText: {
    fontSize: 11,
    fontWeight: "600",
    color: palette.muted,
  },
  sundayHeaderText: {
    color: palette.danger,
  },
  skeletonGrid: {
    gap: 6,
  },
  skeletonRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  cellSlot: {
    width: "14.285%",
    padding: 2,
  },
  dayTile: {
    minHeight: 46,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    backgroundColor: palette.surface,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
    gap: 1,
  },
  unmarkedTile: {
    borderColor: "transparent",
    backgroundColor: "transparent",
  },
  todayTile: {
    borderWidth: 1.5,
    borderColor: palette.primary,
  },
  dayNumber: {
    fontSize: 12,
    fontWeight: "500",
    color: palette.ink,
    fontVariant: ["tabular-nums"],
  },
  sundayNumber: {
    color: palette.muted,
  },
  futureNumber: {
    color: palette.subtle,
    fontWeight: "400",
  },
  todayNumber: {
    color: palette.primary,
    fontWeight: "700",
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  statusCode: {
    fontSize: 11,
    fontWeight: "700",
  },
  sundayCode: {
    fontSize: 12,
    fontWeight: "600",
  },
  emptyCode: {
    fontSize: 11,
    lineHeight: 14,
  },
  missedAlertDot: {
    width: 4.5,
    height: 4.5,
    borderRadius: 2.25,
    backgroundColor: palette.warning,
  },
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  legendChip: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  legendCode: {
    fontSize: 10.5,
    fontWeight: "700",
  },
  legendLabel: {
    fontSize: 12,
    color: palette.inkSecondary,
    fontWeight: "500",
  },
  tapHint: {
    fontSize: 11.5,
    color: palette.muted,
  },
});
