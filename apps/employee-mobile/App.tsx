import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Alert, BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import * as Location from "expo-location";
import { business, currentUser, logout, refresh, requestOtp, setSessionExpiredHandler, verifyOtp, type EmployeeUser } from "./src/api";
import { payslipIdentity } from "./src/payslip";
import { attendanceDayDetails } from "./src/attendance-detail";
import { loadSection, settledSection, visibleState, type LoadState, type SectionResult } from "./src/data-state";
import { backTarget, type EmployeeTab } from "./src/navigation";
import type { Attendance, AttendanceStatus, Balance, Correction, Holiday, Leave, Notification, Page, Payroll, PayrollPage, PeriodBalance, Profile } from "./src/models";
import { attendanceError, dateTime, gpsRequest, isoDate, LEAVE_TYPES, money, PUNCH_TYPES, shortDate, validateCorrection, validateLeave, type LeaveType, type PunchType } from "./src/validation";
import { Button, Caption, Card, Choices, DateField, Empty, Heading, Line, Screen, TextField, TimeField, colors, styles } from "./src/ui";

type Tab = EmployeeTab;
const tabs: Tab[] = ["Home", "Attendance", "Leave", "Holidays", "Payroll", "Notifications", "Profile"];
const message = (error: unknown) => error instanceof Error ? error.message : "Something went wrong. Try again.";
const today = () => isoDate(new Date());
const positiveInt = (value: number | undefined) => typeof value === "number" && Number.isFinite(value) ? value : 0;

export default function App() {
  const [user, setUser] = useState<EmployeeUser | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [expiresAt, setExpiresAt] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("Home");
  const [reload, setReload] = useState(0);
  const [attendanceDate, setAttendanceDate] = useState<string | null>(null);
  const [leaveId, setLeaveId] = useState<string | null>(null);
  const [payrollId, setPayrollId] = useState<string | null>(null);
  useEffect(() => { const timer = setInterval(() => setSeconds(Date.now()), 1000); return () => clearInterval(timer); }, []);
  useEffect(() => {
    let alive = true;
    setSessionExpiredHandler(() => { if (alive) { setUser(null); setTab("Home"); setError("Your session expired. Sign in again."); } });
    void (async () => {
      try { if (await refresh()) { const restored = await currentUser(); if (alive) setUser(restored); } }
      catch (cause) { if (alive) setRestoreError(message(cause)); }
      finally { if (alive) setRestoring(false); }
    })();
    return () => { alive = false; setSessionExpiredHandler(null); };
  }, []);
  useEffect(() => { const sub = BackHandler.addEventListener("hardwareBackPress", () => { if (!user) return false; const target = backTarget(tab, { attendanceDate, leaveId, payrollId }); if (target === "attendance") setAttendanceDate(null); else if (target === "leave") setLeaveId(null); else if (target === "payroll") setPayrollId(null); else if (target === "home") setTab("Home"); else return false; return true; }); return () => sub.remove(); }, [user, tab, attendanceDate, leaveId, payrollId]);
  const run = useCallback(async (action: () => Promise<unknown>) => { setBusy(true); setError(null); try { await action(); } catch (cause) { setError(message(cause)); } finally { setBusy(false); } }, []);
  const sendOtp = async () => {
    const result = await requestOtp(email.trim().toLowerCase());
    setOtpSent(true); setOtp(""); setExpiresAt(Date.now() + result.expiresInSeconds * 1000); setCooldownUntil(Date.now() + 60_000);
  };
  if (restoring) return <SafeAreaView style={styles.root}><StatusBar style="dark" /><View style={[local.center, { flex: 1 }]}><Text style={local.brand}>PeopleFlow</Text><ActivityIndicator color={colors.primary} size="large" /><Caption>Preparing your workspace…</Caption></View></SafeAreaView>;
  if (!user) return <SafeAreaView style={styles.root}><StatusBar style="dark" /><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={local.auth}><Text style={local.brand}>PeopleFlow</Text><Caption>Employee sign in</Caption><Card><TextField label="Work email" value={email} onChangeText={(value) => { setEmail(value); setOtpSent(false); }} keyboardType="email-address" placeholder="you@company.com" />{otpSent && <><TextField label="Six digit code" value={otp} onChangeText={setOtp} keyboardType="number-pad" maxLength={6} /><Caption>{expiresAt > seconds ? `Code expires in ${Math.ceil((expiresAt - seconds) / 60_000)} minute(s).` : "Code expired. Request another code."}</Caption></>}{(error || restoreError) && <Text accessibilityRole="alert" style={local.error}>{error || restoreError}</Text>}{otpSent ? <><Button title={busy ? "Signing in…" : "Verify code"} disabled={busy || !/^\d{6}$/.test(otp) || expiresAt <= seconds} onPress={() => void run(async () => { const signedIn = await verifyOtp(email.trim().toLowerCase(), otp); setUser(signedIn); setOtp(""); setRestoreError(null); })} /><Button title={cooldownUntil > seconds ? `Resend in ${Math.ceil((cooldownUntil - seconds) / 1000)}s` : "Send another code"} secondary disabled={busy || cooldownUntil > seconds} onPress={() => void run(sendOtp)} /></> : <Button title={busy ? "Sending…" : "Email me a code"} disabled={busy || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())} onPress={() => void run(sendOtp)} />}{restoreError && <Button title="Retry session restoration" secondary disabled={busy} onPress={() => void run(async () => { if (await refresh()) { setUser(await currentUser()); setRestoreError(null); } else throw new Error("No active session. Request a code to sign in."); })} />}</Card></ScrollView></SafeAreaView>;
  const open = (next: Tab) => { setAttendanceDate(null); setLeaveId(null); setPayrollId(null); setTab(next); setReload((value) => value + 1); };
  return <SafeAreaView style={styles.root}><StatusBar style="dark" /><View style={local.header}><View><Text style={local.brandSmall}>PeopleFlow</Text><Caption>{user.email}</Caption></View><Pressable accessibilityRole="button" onPress={() => void run(async () => { const revoked = await logout(); setUser(null); setOtpSent(false); setTab("Home"); if (!revoked) setError("Signed out on this device. Server sign out could not be confirmed while offline."); })}><Text style={local.link}>{busy ? "Signing out…" : "Sign out"}</Text></Pressable></View><View style={local.content}>{tab === "Home" ? <Home reload={reload} open={open} /> : tab === "Attendance" ? <AttendanceScreen reload={reload} selectedDate={attendanceDate} onSelectDate={setAttendanceDate} /> : tab === "Leave" ? <LeaveScreen reload={reload} selected={leaveId} setSelected={setLeaveId} /> : tab === "Holidays" ? <HolidaysScreen reload={reload} /> : tab === "Payroll" ? <PayrollScreen reload={reload} selected={payrollId} setSelected={setPayrollId} /> : tab === "Notifications" ? <NotificationsScreen reload={reload} /> : <ProfileScreen reload={reload} />}</View><ScrollView horizontal showsHorizontalScrollIndicator={false} style={local.tabs} contentContainerStyle={local.tabItems}>{tabs.map((item) => <Pressable accessibilityRole="tab" accessibilityState={{ selected: item === tab }} key={item} onPress={() => open(item)} style={[local.tab, item === tab && local.activeTab]}><Text style={[local.tabText, item === tab && local.activeTabText]}>{item}</Text></Pressable>)}</ScrollView></SafeAreaView>;
}

function useData<T>(load: () => Promise<T>, dependencies: unknown[]) {
  const [key, setKey] = useState(0);
  const scope = JSON.stringify([...dependencies, key]);
  const [state, setState] = useState<LoadState<T>>({ scope: "", data: null, error: null, pending: true });
  useEffect(() => { let alive = true; setState({ scope, data: null, error: null, pending: true }); void load().then((value) => { if (alive) setState({ scope, data: value, error: null, pending: false }); }).catch((cause) => { if (alive) setState({ scope, data: null, error: message(cause), pending: false }); }); return () => { alive = false; }; // Load identity is controlled by explicit dependencies.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...dependencies, key]);
  return { ...visibleState(state, scope), reload: () => setKey((value) => value + 1) };
}
function Section({ title, children, open }: { title: string; children: ReactNode; open?: () => void }) { return <Card><View style={local.sectionTitle}><Heading>{title}</Heading>{open && <Pressable accessibilityRole="button" onPress={open}><Text style={local.link}>View all</Text></Pressable>}</View>{children}</Card>; }
function Paging({ page, last, onPage }: { page: number; last: boolean; onPage: (page: number) => void }) { return <View style={local.row}>{page > 0 && <Button title="Previous" secondary onPress={() => onPage(page - 1)} />}{!last && <Button title="Next" secondary onPress={() => onPage(page + 1)} />}</View>; }
function Item({ children }: { children: ReactNode }) { return <View style={local.item}>{children}</View>; }

function DashboardValue<T>({ result, retry, children, empty }: { result: SectionResult<T>; retry: () => void; children: (value: T) => ReactNode; empty: string }) {
  if (result.error) return <><Text accessibilityRole="alert" style={local.error}>Unavailable: {result.error}</Text><Button title="Retry" secondary onPress={retry} /></>;
  if (result.data === null) return <Caption>Unavailable.</Caption>;
  return <>{children(result.data) ?? <Empty message={empty} />}</>;
}

function Home({ reload, open }: { reload: number; open: (tab: Tab) => void }) {
  // Attendance is the first thing employees need. Render it as soon as its one request
  // completes; fetch the less urgent dashboard cards independently.
  const attendance = useData(() => business<AttendanceStatus>("attendance/me/status"), [reload]);
  const secondary = useData(async () => {
    const requests = await Promise.allSettled([
      business<Balance[]>("leaves/me/balance"),
      business<Page<Attendance>>("attendance/me/history?page=0&limit=3&sortBy=workDate&sortDirection=desc"),
      business<Page<Leave>>("leaves/me?page=0&limit=3"),
      business<Holiday[]>("holidays/upcoming"),
      business<{ unreadCount: number }>("notifications/unread-count"),
      business<PayrollPage>("payroll/me?page=0&limit=1"),
    ] as const);
    return {
      balances: settledSection(requests[0]), history: settledSection(requests[1]),
      leaves: settledSection(requests[2]), holidays: settledSection(requests[3]),
      unread: settledSection(requests[4]), payroll: settledSection(requests[5]),
    };
  }, [reload]);
  const data = secondary.data;
  return <Screen refreshing={attendance.pending || secondary.pending} onRefresh={() => { attendance.reload(); secondary.reload(); }}>
    <Text style={local.title}>Your workday</Text>
    <Section title="Attendance" open={() => open("Attendance")}>
      {attendance.pending && <Caption>Loading attendance status…</Caption>}
      {attendance.error && <><Text accessibilityRole="alert" style={local.error}>{attendance.error}</Text><Button title="Retry attendance" secondary onPress={attendance.reload} /></>}
      {attendance.data && <><Heading>{attendance.data.activeSession ? "Checked in" : "Checked out"}</Heading>{attendance.data.lastCheckInAt && <Line label="Last check-in" value={dateTime(attendance.data.lastCheckInAt)} />}</>}
    </Section>
    {!data && <Caption>{secondary.pending ? "Loading the rest of your dashboard…" : "Dashboard details are unavailable."}</Caption>}
    {data && <>
      <View style={local.row}>
        <Card><DashboardValue result={data.balances} retry={secondary.reload} empty="No leave balance assigned.">{(items) => <><Heading>{items.reduce((sum, item) => sum + positiveInt(item.availableDays), 0)}</Heading><Caption>Leave days available</Caption></>}</DashboardValue></Card>
        <Card><DashboardValue result={data.unread} retry={secondary.reload} empty="Unread count unavailable.">{(item) => <><Heading>{item.unreadCount}</Heading><Caption>Unread notifications</Caption></>}</DashboardValue></Card>
      </View>
      <Section title="Recent attendance" open={() => open("Attendance")}><DashboardValue result={data.history} retry={secondary.reload} empty="No attendance records yet.">{(page) => page.content.length ? page.content.map((item) => <Line key={item.id} label={item.workDate} value={item.attendanceStatus} />) : <Empty message="No attendance records yet." />}</DashboardValue></Section>
      <Section title="Recent leave" open={() => open("Leave")}><DashboardValue result={data.leaves} retry={secondary.reload} empty="No leave requests yet.">{(page) => page.content.length ? page.content.map((item) => <Line key={item.id} label={`${item.leaveTypeName} · ${item.startDate}`} value={item.status} />) : <Empty message="No leave requests yet." />}</DashboardValue></Section>
      <Section title="Upcoming holidays" open={() => open("Holidays")}><DashboardValue result={data.holidays} retry={secondary.reload} empty="No upcoming holidays.">{(items) => items.length ? items.slice(0, 3).map((item) => <Line key={item.id} label={item.date} value={item.name} />) : <Empty message="No upcoming holidays." />}</DashboardValue></Section>
      <Section title="Latest payroll" open={() => open("Payroll")}><DashboardValue result={data.payroll} retry={secondary.reload} empty="No payroll records yet.">{(page) => page.items.length ? <Line label={`${page.items[0].payrollMonth}/${page.items[0].payrollYear}`} value={money(page.items[0].netSalary)} /> : <Empty message="No payroll records yet." />}</DashboardValue></Section>
    </>}
  </Screen>;
}
function AttendanceScreen({ reload, selectedDate, onSelectDate }: { reload: number; selectedDate: string | null; onSelectDate: (date: string | null) => void }) {
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [date, setDate] = useState(today());
  const [punch, setPunch] = useState<PunchType>("CHECK_IN");
  const [inTime, setInTime] = useState("");
  const [outTime, setOutTime] = useState("");
  const [reason, setReason] = useState("");

  // Attendance status is the critical path: don't make the punch button wait for history
  // and correction requests to finish loading.
  const statusState = useData(() => business<AttendanceStatus>("attendance/me/status"), [reload]);
  const detailsState = useData(async () => {
    const [history, corrections] = await Promise.all([
      business<Page<Attendance>>(`attendance/me/history?page=${page}&limit=15&sortBy=workDate&sortDirection=desc`),
      business<Correction[]>("attendance/correction-requests/my"),
    ]);
    return { history, corrections };
  }, [reload, page]);

  const action = async (checkIn: boolean) => {
    setBusy(true);
    try {
      const services = await Location.hasServicesEnabledAsync();
      if (!services) throw new Error("Turn on device location to record attendance.");
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") throw new Error("Location permission is required for attendance. Enable precise location in Android settings and try again.");
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const result = await business<Attendance>(checkIn ? "attendance/check-in" : "attendance/check-out", "POST", gpsRequest(position.coords));
      statusState.reload();
      detailsState.reload();
      Alert.alert(checkIn ? "Checked in" : "Checked out", `Office geofence verified. ${result.officeSnapshot?.name || "Attendance recorded"}.`);
    } catch (cause) {
      Alert.alert("Attendance", attendanceError(cause));
    } finally {
      setBusy(false);
    }
  };

  const submitCorrection = async () => {
    const input = { attendanceDate: date, missingPunch: punch, requestedCheckInTime: inTime, requestedCheckOutTime: outTime, reason };
    const invalid = validateCorrection(input);
    if (invalid) { Alert.alert("Correction", invalid); return; }
    setBusy(true);
    try {
      await business("attendance/correction-requests", "POST", {
        attendanceDate: date, missingPunch: punch, reason: reason.trim(),
        ...(punch !== "CHECK_OUT" ? { requestedCheckInTime: inTime } : {}),
        ...(punch !== "CHECK_IN" ? { requestedCheckOutTime: outTime } : {}),
      });
      setReason("");
      detailsState.reload();
      Alert.alert("Correction requested", "HR can now review your request.");
    } catch (cause) {
      Alert.alert("Correction", message(cause));
    } finally {
      setBusy(false);
    }
  };

  const status = statusState.data;
  const details = detailsState.data;
  if (selectedDate) return <AttendanceDetail date={selectedDate} onBack={() => onSelectDate(null)} />;

  return <Screen refreshing={statusState.pending || detailsState.pending} onRefresh={() => { statusState.reload(); detailsState.reload(); }}>
    <Section title="Today">
      {statusState.pending && <Caption>Loading attendance status…</Caption>}
      {statusState.error && <><Text accessibilityRole="alert" style={local.error}>{statusState.error}</Text><Button title="Retry status" secondary onPress={statusState.reload} /></>}
      {status && <>
        <Heading>{status.activeSession ? "Checked in" : "Checked out"}</Heading>
        {status.lastCheckInAt && <Line label="Last check-in" value={dateTime(status.lastCheckInAt)} />}
        {status.attendance?.officeSnapshot && <Line label="Office" value={status.attendance.officeSnapshot.name} />}
        {status.attendance?.shiftSnapshot && <Line label="Shift" value={status.attendance.shiftSnapshot.shiftName} />}
        <Button title={busy ? "Getting precise location…" : status.activeSession ? "Check out" : "Check in"} disabled={busy} onPress={() => void action(!status.activeSession)} />
        <Caption>PeopleFlow checks your GPS accuracy and assigned office geofence before recording attendance.</Caption>
      </>}
    </Section>
    <Section title="Attendance history">
      {detailsState.pending && <Caption>Loading history…</Caption>}
      {detailsState.error && <><Text accessibilityRole="alert" style={local.error}>{detailsState.error}</Text><Button title="Retry history" secondary onPress={detailsState.reload} /></>}
      {details && (details.history.content.length > 0 ? details.history.content.map((item) => <Pressable accessibilityRole="button" accessibilityLabel={`View attendance for ${item.workDate}`} key={item.id} onPress={() => onSelectDate(item.workDate)}><Item><Heading>{item.workDate} · {item.attendanceStatus}</Heading><Caption>{Math.round(positiveInt(item.totalWorkedMinutes) / 6) / 10} worked hours · {item.sessions.length} session(s)</Caption>{item.shiftSnapshot && <Caption>{item.shiftSnapshot.shiftName}</Caption>}{item.sessions.map((session) => <Line key={session.sessionId} label={dateTime(session.checkInAt)} value={session.checkOutAt ? dateTime(session.checkOutAt) : "Active"} />)}</Item></Pressable>) : <Empty message="No attendance records yet." />)}
      {details && <Paging page={page} last={details.history.last} onPage={setPage} />}
    </Section>
    <Section title="Request attendance correction">
      <DateField label="Attendance date" value={date} onChange={setDate} maximumDate={new Date()} />
      <Choices label="Missing punch" options={PUNCH_TYPES} value={punch} onChange={setPunch} name={(value) => value.replaceAll("_", " ")} />
      {punch !== "CHECK_OUT" && <TimeField label="Requested check-in time" value={inTime} onChange={setInTime} />}
      {punch !== "CHECK_IN" && <TimeField label="Requested check-out time" value={outTime} onChange={setOutTime} />}
      <TextField label="Reason" value={reason} onChangeText={setReason} multiline maxLength={1000} />
      <Button title="Submit correction" disabled={busy} onPress={() => void submitCorrection()} />
    </Section>
    <Section title="Correction requests">
      {detailsState.pending && <Caption>Loading correction requests…</Caption>}
      {detailsState.error && <Text accessibilityRole="alert" style={local.error}>{detailsState.error}</Text>}
      {details?.corrections.length ? details.corrections.map((item) => <Item key={item.id}>
        <Heading>{item.attendanceDate} · {item.status}</Heading>
        <Caption>{item.missingPunch.replaceAll("_", " ")} · {item.reason}</Caption>
        {item.adminResponse && <Caption>HR response: {item.adminResponse}</Caption>}
        {item.status === "PENDING" && <Button title="Cancel request" secondary disabled={busy} onPress={() => Alert.alert("Cancel correction?", "This request will be cancelled.", [{ text: "Keep" }, { text: "Cancel", style: "destructive", onPress: () => {
          setBusy(true);
          void business(`attendance/correction-requests/${item.id}/cancel`, "POST").then(detailsState.reload).catch((cause) => Alert.alert("Correction", message(cause))).finally(() => setBusy(false));
        } }])} />}
      </Item>) : details && <Empty message="No correction requests." />}
    </Section>
  </Screen>;
}
function AttendanceDetail({ date, onBack }: { date: string; onBack: () => void }) {
  const state = useData(() => business<Attendance | null>(`attendance/me?date=${date}`), [date]);
  const detail = state.data ? attendanceDayDetails(state.data) : null;
  return <Screen leading={<Button title="Back to attendance history" secondary onPress={onBack} />} loading={state.pending} error={state.error} refreshing={state.pending} onRefresh={state.reload}>
    {!state.pending && !state.error && !detail && <Empty message={`No attendance record for ${date}.`} />}
    {detail && <Section title={`Attendance · ${detail.date}`}>
      <Line label="Status" value={detail.status} />
      <Line label="Worked" value={`${Math.floor(detail.workedMinutes / 60)}h ${detail.workedMinutes % 60}m`} />
      {detail.office && <Line label="Office" value={detail.office} />}
      {detail.shift && <Line label="Shift" value={detail.shift} />}
      <Heading>Sessions</Heading>
      {detail.sessions.length ? detail.sessions.map((session) => <Item key={session.id}>
        <Line label="Check-in" value={dateTime(session.checkInAt)} />
        <Line label="Check-out" value={session.checkOutAt ? dateTime(session.checkOutAt) : "Active"} />
        <Caption>{session.status}</Caption>
      </Item>) : <Empty message="No sessions recorded for this date." />}
    </Section>}
  </Screen>;
}

function LeaveScreen({ reload, selected, setSelected }: { reload: number; selected: string | null; setSelected: (id: string | null) => void }) {
  const [page, setPage] = useState(0); const [busy, setBusy] = useState(false); const [leaveType, setLeaveType] = useState<LeaveType>("CL"); const [startDate, setStartDate] = useState(today()); const [endDate, setEndDate] = useState(today()); const [reason, setReason] = useState("");
  const state = useData(async () => { const [balances, requests, period] = await Promise.all([business<Balance[]>("leaves/me/balance"), business<Page<Leave>>(`leaves/me?page=${page}&limit=15`), loadSection(() => business<PeriodBalance[]>(`leaves/me/period-balance?month=${today().slice(0, 7)}`))]); return { balances, requests, period }; }, [reload, page]);
  const submit = async () => { const invalid = validateLeave({ leaveType, startDate, endDate, reason }); if (invalid) { Alert.alert("Leave", invalid); return; } setBusy(true); try { await business("leaves", "POST", { leaveType, startDate, endDate, reason: reason.trim() }); setReason(""); state.reload(); Alert.alert("Leave submitted", "Your request is awaiting review."); } catch (cause) { Alert.alert("Leave", message(cause)); } finally { setBusy(false); } };
  const data = state.data; const details = data?.requests.content.find((item) => item.id === selected);
  return <Screen leading={selected ? <Button title="Back to requests" secondary onPress={() => setSelected(null)} /> : null} loading={state.pending} error={state.error} refreshing={state.pending} onRefresh={state.reload}>{details ? <Section title="Leave details"><Line label="Type" value={details.leaveTypeName} /><Line label="Dates" value={`${details.startDate} to ${details.endDate}`} /><Line label="Duration" value={`${details.totalDays} day(s)`} /><Line label="Status" value={details.status} /><Line label="Paid" value={details.paid ? "Yes" : "No"} /><Line label="Reason" value={details.reason} />{details.adminRemarks && <Line label="HR remarks" value={details.adminRemarks} />}{details.reviewedAt && <Line label="Reviewed" value={dateTime(details.reviewedAt)} />}{details.status === "PENDING" && <Button title="Cancel leave" secondary disabled={busy} onPress={() => Alert.alert("Cancel leave?", "This leave request will be cancelled.", [{ text: "Keep" }, { text: "Cancel leave", style: "destructive", onPress: () => { setBusy(true); void business(`leaves/${details.id}/cancel`, "PATCH").then(() => { setSelected(null); state.reload(); }).catch((cause) => Alert.alert("Leave", message(cause))).finally(() => setBusy(false)); } }])} />}</Section> : <><Section title="Leave balance">{data?.balances.length ? data.balances.map((item) => <Line key={item.id} label={item.leaveTypeName} value={`${item.availableDays} available · ${item.pendingDays} pending`} />) : <Empty message="No leave balance is assigned." />}{data?.period.error ? <><Text accessibilityRole="alert" style={local.error}>Monthly leave balance unavailable: {data.period.error}</Text><Button title="Retry monthly balance" secondary onPress={state.reload} /></> : data?.period.data ? <><Heading>Current month</Heading>{data.period.data.length ? data.period.data.map((item) => <Line key={item.id} label={`${item.leaveType} · ${item.period}`} value={`${item.availableDays} available · ${item.usedDays} used`} />) : <Empty message="No monthly leave balance is assigned." />}</> : null}</Section><Section title="Apply for leave"><Choices label="Leave type" options={LEAVE_TYPES} value={leaveType} onChange={setLeaveType} /><DateField label="Start date" value={startDate} onChange={(value) => { setStartDate(value); if (endDate < value) setEndDate(value); }} minimumDate={new Date()} /><DateField label="End date" value={endDate} onChange={setEndDate} minimumDate={new Date(`${startDate}T00:00:00`)} /><TextField label="Reason" value={reason} onChangeText={setReason} multiline maxLength={500} /><Button title="Submit leave request" disabled={busy} onPress={() => void submit()} /></Section><Section title="My requests">{data?.requests.content.length ? data.requests.content.map((item) => <Pressable accessibilityRole="button" key={item.id} onPress={() => setSelected(item.id)}><Item><Heading>{item.leaveTypeName} · {item.status}</Heading><Caption>{item.startDate} to {item.endDate} · {item.totalDays} day(s)</Caption><Caption>View details</Caption></Item></Pressable>) : <Empty message="No leave requests yet." />}{data?.requests && <Paging page={page} last={data.requests.last} onPage={setPage} />}</Section></>}</Screen>;
}

function HolidaysScreen({ reload }: { reload: number }) { const state = useData(() => business<Holiday[]>("holidays"), [reload]); return <Screen loading={state.pending} error={state.error} refreshing={state.pending} onRefresh={state.reload}><Section title="Company holidays">{state.data?.length ? state.data.map((item) => <Item key={item.id}><Heading>{item.name}</Heading><Caption>{shortDate(item.date)}</Caption>{item.description && <Caption>{item.description}</Caption>}</Item>) : <Empty message="No holidays are published." />}</Section></Screen>; }

function PayrollScreen({ reload, selected, setSelected }: { reload: number; selected: string | null; setSelected: (id: string | null) => void }) { const [page, setPage] = useState(0); const state = useData<Payroll | PayrollPage>(() => selected ? business<Payroll>(`payroll/me/${selected}`) : business<PayrollPage>(`payroll/me?page=${page}&limit=15`), [reload, page, selected]); const data = state.data; const payslip = data && "netSalary" in data ? data : null; const list = data && "items" in data ? data : null; const identity = payslip ? payslipIdentity(payslip) : null; return <Screen leading={selected ? <Button title="Back to payroll" secondary onPress={() => setSelected(null)} /> : null} loading={state.pending} error={state.error} refreshing={state.pending} onRefresh={state.reload}>{selected ? <Section title="Payslip">{payslip && <><Heading>{payslip.payrollMonth}/{payslip.payrollYear} · {payslip.status}</Heading><Line label="Employee" value={identity?.employee} /><Line label="Department" value={identity?.department} /><Line label="Monthly fixed salary" value={identity?.monthlyFixedSalary} /><Line label="Scheduled days" value={payslip.scheduledWorkingDays} /><Line label="Attended days" value={payslip.attendedDays} /><Line label="Paid leave days" value={payslip.paidLeaveDays} /><Line label="Unpaid leave days" value={payslip.unpaidLeaveDays} /><Line label="Salary deduction" value={money(payslip.salaryDeduction)} /><Heading>Earnings</Heading>{payslip.earnings?.map((item, index) => <Line key={`${item.type}-${index}`} label={item.description || item.type} value={money(item.amount)} />)}<Line label="Total earnings" value={money(payslip.totalEarnings)} /><Heading>Deductions</Heading>{payslip.deductions?.map((item, index) => <Line key={`${item.type}-${index}`} label={item.description || item.type} value={money(item.amount)} />)}<Line label="Total deductions" value={money(payslip.totalDeductions)} /><Line label="Net salary" value={money(payslip.netSalary)} />{payslip.paidAt && <Line label="Paid on" value={dateTime(payslip.paidAt)} />}</>}</Section> : <Section title="My payroll">{list?.items.length ? list.items.map((item) => <Pressable accessibilityRole="button" key={item.id} onPress={() => setSelected(item.id)}><Item><Heading>{item.payrollMonth}/{item.payrollYear} · {money(item.netSalary)}</Heading><Caption>{item.status} · View payslip</Caption></Item></Pressable>) : <Empty message="No payroll records yet." />}{list && <Paging page={page} last={!list.hasNext} onPage={setPage} />}</Section>}</Screen>; }

function NotificationsScreen({ reload }: { reload: number }) { const [page, setPage] = useState(0); const [busy, setBusy] = useState(false); const state = useData(async () => { const [items, count] = await Promise.all([business<Page<Notification>>(`notifications?page=${page}&limit=20`), business<{ unreadCount: number }>("notifications/unread-count")]); return { items, count }; }, [reload, page]); const mark = async (path: string) => { setBusy(true); try { await business(path, "PATCH"); state.reload(); } catch (cause) { Alert.alert("Notifications", message(cause)); } finally { setBusy(false); } }; return <Screen loading={state.pending} error={state.error} refreshing={state.pending} onRefresh={state.reload}><Section title={`Notifications · ${state.data?.count.unreadCount ?? 0} unread`}>{!!state.data?.count.unreadCount && <Button title="Mark all as read" secondary disabled={busy} onPress={() => void mark("notifications/read-all")} />}{state.data?.items.content.length ? state.data.items.content.map((item) => <Item key={item.id}><Heading>{item.isRead ? item.title : `● ${item.title}`}</Heading><Caption>{item.message}</Caption><Caption>{dateTime(item.createdAt)}</Caption>{!item.isRead && <Button title="Mark as read" secondary disabled={busy} onPress={() => void mark(`notifications/${item.id}/read`)} />}</Item>) : <Empty message="No notifications yet." />}{state.data?.items && <Paging page={page} last={state.data.items.last} onPage={setPage} />}</Section></Screen>; }

function ProfileScreen({ reload }: { reload: number }) { const state = useData(() => business<Profile>("employees/me"), [reload]); const item = state.data; return <Screen loading={state.pending} error={state.error} refreshing={state.pending} onRefresh={state.reload}><Section title="My profile">{item && <><Heading>{item.firstName} {item.lastName}</Heading><Line label="Employee code" value={item.employeeCode} /><Line label="Work email" value={item.email} /><Line label="Phone" value={item.phone || "—"} /><Line label="Designation" value={item.designation || "—"} /><Line label="Employment type" value={item.employmentType} /><Line label="Status" value={item.employmentStatus} /><Line label="Joining date" value={shortDate(item.joiningDate)} /><Line label="Work location" value={item.workLocation || "—"} /><Line label="Date of birth" value={shortDate(item.dateOfBirth)} /><Line label="Gender" value={item.gender || "—"} /></>}</Section>{item?.address && <Section title="Address"><Line label="Address" value={[item.address.addressLine1, item.address.addressLine2].filter(Boolean).join(", ")} /><Line label="City" value={item.address.city} /><Line label="State" value={item.address.state} /><Line label="Postal code" value={item.address.postalCode} /><Line label="Country" value={item.address.country} /></Section>}{item?.emergencyContact && <Section title="Emergency contact"><Line label="Name" value={item.emergencyContact.name} /><Line label="Relationship" value={item.emergencyContact.relationship} /><Line label="Phone" value={item.emergencyContact.phone} /></Section>}</Screen>; }

const local = StyleSheet.create({ center: { flex: 1, justifyContent: "center", alignItems: "center", gap: 12 }, auth: { flexGrow: 1, justifyContent: "center", padding: 24, gap: 16 }, brand: { color: colors.ink, fontSize: 34, fontWeight: "800" }, brandSmall: { color: colors.ink, fontSize: 21, fontWeight: "800" }, header: { backgroundColor: colors.white, padding: 16, flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderBottomWidth: 1, borderColor: colors.border }, content: { flex: 1 }, tabs: { flexGrow: 0, backgroundColor: colors.white, borderTopWidth: 1, borderColor: colors.border }, tabItems: { padding: 8, gap: 5 }, tab: { paddingVertical: 11, paddingHorizontal: 13, borderRadius: 9 }, activeTab: { backgroundColor: colors.soft }, tabText: { color: colors.muted, fontWeight: "600" }, activeTabText: { color: colors.primary }, link: { color: colors.primary, fontWeight: "700" }, error: { color: colors.danger }, title: { color: colors.ink, fontSize: 23, fontWeight: "700" }, sectionTitle: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, row: { flexDirection: "row", flexWrap: "wrap", gap: 12 }, item: { paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.border, gap: 4 } });
