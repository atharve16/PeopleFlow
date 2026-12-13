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
              <Text style={local.todayJumpText}>Current month</Text>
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
            <ChevronIcon direction="left" size={16} color={palette.ink} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next month"
            onPress={onNextMonth}
            style={({ pressed }) => [local.navBtn, pressed && local.pressed]}
          >
            <ChevronIcon direction="right" size={16} color={palette.ink} />
          </Pressable>
        </View>
      </View>

      {/* Month Summary Strip */}
      {!loading && !errorMessage && (
        <View style={local.summaryStrip}>
          <SummaryPill count={summary.present} label="Present" tone="P" />
          <SummaryPill count={summary.absent} label="Absent" tone="A" />
          <SummaryPill count={summary.leaves} label="Leave" tone="L" />
          <SummaryPill count={summary.holidays} label="Holiday" tone="H" />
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
                <SkeletonBox key={colIdx} height={48} width="12.5%" borderRadius={radius.sm} />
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
                    cell.isToday && local.todayTile,
                    isFutureUnmarked && local.futureTile,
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
                      {cell.hasMissedCheckout && (
                        <View style={local.missedAlertDot} />
                      )}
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
      <Text style={local.tapHint}>Tap any P, A, H, or L day to view attendance details.</Text>
    </Card>
  );
}

function SummaryPill({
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
    <View style={[local.summaryPill, { backgroundColor: st.bg, borderColor: st.border }]}>
      <Text style={[local.summaryCount, { color: st.text }]}>{count}</Text>
      <Text style={[local.summaryLabel, { color: st.text }]}>{label}</Text>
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
    fontSize: 18,
    fontWeight: "800",
    color: palette.ink,
    letterSpacing: -0.3,
  },
  todayJump: {
    backgroundColor: palette.primarySoft,
    borderWidth: 1,
    borderColor: palette.primaryBorder,
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  todayJumpText: {
    fontSize: 11,
    fontWeight: "700",
    color: palette.primaryDark,
  },
  navRow: {
    flexDirection: "row",
    gap: 8,
  },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.sm + 2,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: {
    opacity: 0.75,
  },
  summaryStrip: {
    flexDirection: "row",
    gap: 6,
  },
  summaryPill: {
    flex: 1,
    borderWidth: 1,
    borderRadius: radius.sm + 2,
    paddingVertical: 7,
    paddingHorizontal: 4,
    alignItems: "center",
    gap: 1,
  },
  summaryCount: {
    fontSize: 15,
    fontWeight: "800",
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: "700",
  },
  warningBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    backgroundColor: palette.warningSoft,
    borderWidth: 1,
    borderColor: palette.warningBorder,
    borderRadius: radius.sm + 2,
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
    fontWeight: "700",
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
    fontWeight: "700",
    color: palette.muted,
    textTransform: "uppercase",
    letterSpacing: 0.3,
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
    padding: 2.5,
  },
  dayTile: {
    minHeight: 52,
    borderRadius: radius.sm + 2,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.surface,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 5,
    gap: 2,
  },
  todayTile: {
    borderWidth: 2,
    borderColor: palette.primary,
  },
  futureTile: {
    backgroundColor: palette.surfaceAlt,
    borderColor: "#EDF2F7",
  },
  dayNumber: {
    fontSize: 12,
    fontWeight: "700",
    color: palette.ink,
  },
  sundayNumber: {
    color: palette.muted,
  },
  futureNumber: {
    color: palette.subtle,
    fontWeight: "600",
  },
  todayNumber: {
    color: palette.primary,
    fontWeight: "800",
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  statusCode: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
  sundayCode: {
    fontSize: 13,
    fontWeight: "700",
  },
  emptyCode: {
    fontSize: 12,
    lineHeight: 15,
  },
  missedAlertDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: palette.warning,
  },
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 10,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderColor: palette.border,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  legendChip: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  legendCode: {
    fontSize: 11,
    fontWeight: "800",
  },
  legendLabel: {
    fontSize: 12,
    color: palette.inkSecondary,
    fontWeight: "600",
  },
  tapHint: {
    fontSize: 12,
    color: palette.muted,
  },
});
