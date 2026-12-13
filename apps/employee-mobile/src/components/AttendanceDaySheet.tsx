import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  sessionCheckOutInfo,
  sessionDurationLabel,
  summarizeAttendanceTimes,
  type CalendarDayCell,
} from "../attendance-calendar";
import {
  formatCalendarDate,
  formatCalendarDateWithWeekday,
  formatShiftTime,
  formatTimeShort,
} from "../attendance-time";
import { palette, radius, spacing, type BadgeTone } from "../theme";
import { Badge, Button, Line } from "../ui";

type Props = {
  cell: CalendarDayCell | null;
  today: string;
  onClose: () => void;
  onRequestCorrection?: (date: string, missingPunch: "CHECK_OUT" | "BOTH") => void;
};

function statusPresentation(cell: CalendarDayCell): {
  title: string;
  tone: BadgeTone;
} {
  switch (cell.status) {
    case "P":
      return { title: "Present", tone: cell.hasMissedCheckout ? "warning" : "success" };
    case "A":
      return { title: "Absent", tone: "danger" };
    case "H":
      return { title: "Holiday", tone: "info" };
    case "L":
      return { title: "Leave", tone: "leave" };
    default:
      return { title: "No record", tone: "neutral" };
  }
}

export function AttendanceDaySheet({ cell, today, onClose, onRequestCorrection }: Props) {
  const insets = useSafeAreaInsets();
  if (!cell) return null;

  const badge = statusPresentation(cell);
  const attendance = cell.attendance;
  const holiday = cell.holiday;
  const leave = cell.leave;
  const summary = attendance ? summarizeAttendanceTimes(attendance, today) : null;

  return (
    <Modal
      visible={Boolean(cell)}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={local.backdrop}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close attendance details"
          style={local.backdropPress}
          onPress={onClose}
        />
        <View style={[local.sheet, { paddingBottom: Math.max(insets.bottom + 14, 22) }]}>
          <View style={local.handleWrap}>
            <View style={local.handle} />
          </View>

          <View style={local.sheetHeader}>
            <View style={local.sheetHeaderText}>
              <Text style={local.sheetSubtitle}>Attendance details</Text>
              <Text style={local.sheetDate}>{formatCalendarDateWithWeekday(cell.date)}</Text>
            </View>
            <Badge label={badge.title} tone={badge.tone} />
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={local.sheetBody}
          >
            {/* PRESENT (P) */}
            {cell.status === "P" && attendance && summary && (
              <>
                <View style={local.summaryCard}>
                  <Line label="Attendance date" value={formatCalendarDate(attendance.workDate)} />
                  <Line label="Attendance status" value="Present" />
                  {attendance.attendanceStatus !== "PRESENT" && (
                    <Line
                      label="Recorded classification"
                      value={attendance.attendanceStatus.replaceAll("_", " ")}
                    />
                  )}
                  <Line label="Check-in time" value={summary.firstCheckIn} />
                  <Line
                    label="Check-out time"
                    value={
                      <Text
                        style={[
                          local.inlineValue,
                          summary.hasMissedCheckout && { color: palette.danger },
                        ]}
                      >
                        {summary.lastCheckOut}
                      </Text>
                    }
                  />
                  <Line
                    label="Working hours"
                    value={summary.workedLabel}
                    last={!attendance.officeSnapshot && !attendance.shiftSnapshot}
                  />
                  {attendance.officeSnapshot?.name ? (
                    <Line
                      label="Office location"
                      value={attendance.officeSnapshot.name}
                      last={!attendance.shiftSnapshot}
                    />
                  ) : null}
                  {attendance.shiftSnapshot?.shiftName ? (
                    <Line
                      label="Shift"
                      value={`${attendance.shiftSnapshot.shiftName} (${formatShiftTime(attendance.shiftSnapshot.startTime)} – ${formatShiftTime(attendance.shiftSnapshot.endTime)})`}
                      last
                    />
                  ) : null}
                </View>

                {summary.hasMissedCheckout && (
                  <View style={local.missedBanner}>
                    <Text style={local.missedTitle}>Check-out was missed</Text>
                    <Text style={local.missedText}>
                      Your check-in time is preserved, and check-out is marked as Missed rather than using an estimated time. Submit a checkout correction request if needed.
                    </Text>
                    {onRequestCorrection && (
                      <Button
                        title="Request checkout correction"
                        danger
                        compact
                        onPress={() => {
                          onClose();
                          onRequestCorrection(cell.date, "CHECK_OUT");
                        }}
                      />
                    )}
                  </View>
                )}

                <View style={local.sessionsSection}>
                  <Text style={local.sectionTitle}>
                    Sessions ({attendance.sessions.length})
                  </Text>
                  {attendance.sessions.length > 0 ? (
                    attendance.sessions.map((session, idx) => {
                      const outInfo = sessionCheckOutInfo(session, attendance.workDate, today);
                      const dur = sessionDurationLabel(session, attendance.workDate, today);
                      return (
                        <View key={session.sessionId || idx} style={local.sessionCard}>
                          <View style={local.sessionTop}>
                            <Text style={local.sessionIndex}>Session {idx + 1}</Text>
                            <Badge
                              label={
                                outInfo.kind === "MISSED"
                                  ? "Missed check-out"
                                  : outInfo.kind === "ACTIVE"
                                    ? "Active"
                                    : "Completed"
                              }
                              tone={
                                outInfo.kind === "MISSED"
                                  ? "danger"
                                  : outInfo.kind === "ACTIVE"
                                    ? "success"
                                    : "neutral"
                              }
                            />
                          </View>
                          <Line label="Check-in" value={formatTimeShort(session.checkInAt)} />
                          <Line
                            label="Check-out"
                            value={
                              <Text
                                style={[
                                  local.inlineValue,
                                  outInfo.kind === "MISSED" && { color: palette.danger },
                                ]}
                              >
                                {outInfo.label}
                              </Text>
                            }
                          />
                          <Line label="Session duration" value={dur} last />
                        </View>
                      );
                    })
                  ) : (
                    <Text style={local.mutedNote}>No punch sessions found for this date.</Text>
                  )}
                </View>
              </>
            )}

            {/* ABSENT (A) */}
            {cell.status === "A" && (
              <>
                <View style={local.summaryCard}>
                  <Line label="Attendance date" value={formatCalendarDate(cell.date)} />
                  <Line
                    label="Attendance status"
                    value={<Text style={{ color: palette.danger, fontWeight: "600" }}>Absent</Text>}
                    last
                  />
                </View>
                <View style={local.infoCalloutDanger}>
                  <Text style={local.calloutTitleDanger}>No valid attendance recorded</Text>
                  <Text style={local.calloutBody}>
                    No valid check-in/check-out session, approved leave, or company holiday was recorded for this scheduled working date.
                  </Text>
                  {onRequestCorrection && (
                    <Button
                      title="Request attendance correction"
                      secondary
                      compact
                      onPress={() => {
                        onClose();
                        onRequestCorrection(cell.date, "BOTH");
                      }}
                    />
                  )}
                </View>
              </>
            )}

            {/* HOLIDAY (H) */}
            {cell.status === "H" && (
              <View style={local.summaryCard}>
                <Line label="Attendance date" value={formatCalendarDate(cell.date)} />
                <Line label="Attendance status" value="Holiday" />
                <Line
                  label="Holiday name"
                  value={holiday?.name || "Company holiday"}
                  last={!holiday?.description}
                />
                {holiday?.description ? (
                  <Line label="Description" value={holiday.description} last />
                ) : null}
              </View>
            )}

            {/* LEAVE (L) */}
            {cell.status === "L" && (
              <View style={local.summaryCard}>
                <Line label="Attendance date" value={formatCalendarDate(cell.date)} />
                <Line label="Attendance status" value="Leave" />
                {leave ? (
                  <>
                    <Line
                      label="Leave type"
                      value={`${leave.leaveTypeName} (${leave.leaveType})`}
                    />
                    <Line
                      label="Leave duration"
                      value={`${leave.totalDays} day(s) · ${formatCalendarDate(leave.startDate)} – ${formatCalendarDate(leave.endDate)}`}
                    />
                    <Line label="Approval status" value={leave.status} last={!leave.reason} />
                    {leave.reason ? <Line label="Reason" value={leave.reason} last /> : null}
                  </>
                ) : (
                  <Line label="Leave details" value="Approved leave" last />
                )}
              </View>
            )}
          </ScrollView>

          <Button title="Close" secondary onPress={onClose} style={local.closeBtn} />
        </View>
      </View>
    </Modal>
  );
}

const local = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(17, 24, 39, 0.44)",
    justifyContent: "flex-end",
  },
  backdropPress: {
    flex: 1,
  },
  sheet: {
    backgroundColor: palette.surface,
    borderTopLeftRadius: radius.xl + 2,
    borderTopRightRadius: radius.xl + 2,
    paddingHorizontal: spacing.lg + 2,
    paddingTop: 10,
    maxHeight: "85%",
    gap: spacing.md,
  },
  handleWrap: {
    alignItems: "center",
    paddingBottom: 2,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: palette.borderStrong,
  },
  sheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
    paddingBottom: spacing.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
  },
  sheetHeaderText: {
    flex: 1,
    gap: 1,
  },
  sheetSubtitle: {
    fontSize: 12,
    fontWeight: "500",
    color: palette.muted,
  },
  sheetDate: {
    fontSize: 16.5,
    fontWeight: "600",
    color: palette.ink,
  },
  sheetBody: {
    gap: spacing.md,
    paddingBottom: 6,
  },
  summaryCard: {
    backgroundColor: palette.surfaceAlt,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md + 2,
    paddingVertical: 2,
  },
  inlineValue: {
    fontSize: 13.5,
    fontWeight: "600",
    color: palette.ink,
    fontVariant: ["tabular-nums"],
  },
  missedBanner: {
    backgroundColor: palette.warningSoft,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.warningBorder,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 8,
  },
  missedTitle: {
    fontSize: 13.5,
    fontWeight: "600",
    color: palette.warningText,
  },
  missedText: {
    fontSize: 12.5,
    color: palette.warningText,
    lineHeight: 18,
  },
  infoCalloutDanger: {
    backgroundColor: palette.dangerSoft,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.dangerBorder,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 8,
  },
  calloutTitleDanger: {
    fontSize: 13.5,
    fontWeight: "600",
    color: palette.dangerText,
  },
  calloutBody: {
    fontSize: 12.5,
    color: palette.inkSecondary,
    lineHeight: 18,
  },
  sessionsSection: {
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: 13.5,
    fontWeight: "600",
    color: palette.ink,
  },
  sessionCard: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md + 2,
    paddingTop: spacing.md,
    paddingBottom: 2,
  },
  sessionTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  sessionIndex: {
    fontSize: 13,
    fontWeight: "600",
    color: palette.ink,
  },
  mutedNote: {
    fontSize: 13,
    color: palette.muted,
  },
  closeBtn: {
    marginTop: 2,
  },
});
