import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, AppState, BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { QueryClientProvider, focusManager } from "@tanstack/react-query";
import {
  currentUser,
  logout,
  refresh,
  requestOtp,
  setSessionExpiredHandler,
  verifyOtp,
  type EmployeeUser,
} from "./src/api";
import { TabGlyph } from "./src/icons";
import { backTarget, type EmployeeTab } from "./src/navigation";
import { queryClient } from "./src/query/query-client";
import { attendanceKeys } from "./src/query/keys";
import { useUnreadCount } from "./src/query/hooks";
import { AttendanceScreen } from "./src/screens/AttendanceScreen";
import { HomeScreen } from "./src/screens/HomeScreen";
import {
  HolidaysScreen,
  LeaveScreen,
  NotificationsScreen,
  PayrollScreen,
  ProfileScreen,
} from "./src/screens/SecondaryScreens";
import { palette, radius, spacing } from "./src/theme";
import { Button, Caption, Card, TextField, styles } from "./src/ui";

const TABS: EmployeeTab[] = [
  "Home",
  "Attendance",
  "Leave",
  "Holidays",
  "Payroll",
  "Notifications",
  "Profile",
];

const message = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong. Try again.";

export default function App() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <EmployeeRoot />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

function EmployeeRoot() {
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
  const [tab, setTab] = useState<EmployeeTab>("Home");
  const [leaveId, setLeaveId] = useState<string | null>(null);
  const [payrollId, setPayrollId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setSeconds(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let previous = AppState.currentState;
    focusManager.setFocused(previous === "active");
    const subscription = AppState.addEventListener("change", (next) => {
      focusManager.setFocused(next === "active");
      if (previous !== "active" && next === "active" && user) {
        void queryClient.invalidateQueries({ queryKey: attendanceKeys.myStatus() });
      }
      previous = next;
    });
    return () => subscription.remove();
  }, [user]);

  useEffect(() => {
    let alive = true;
    setSessionExpiredHandler(() => {
      if (alive) {
        queryClient.clear();
        setUser(null);
        setTab("Home");
        setError("Your session expired. Sign in again.");
      }
    });
    void (async () => {
      try {
        if (await refresh()) {
          const restored = await currentUser();
          if (alive) setUser(restored);
        }
      } catch (cause) {
        if (alive) setRestoreError(message(cause));
      } finally {
        if (alive) setRestoring(false);
      }
    })();
    return () => {
      alive = false;
      setSessionExpiredHandler(null);
    };
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!user) return false;
      const target = backTarget(tab, { attendanceDate: null, leaveId, payrollId });
      if (target === "leave") setLeaveId(null);
      else if (target === "payroll") setPayrollId(null);
      else if (target === "home") setTab("Home");
      else return false;
      return true;
    });
    return () => sub.remove();
  }, [user, tab, leaveId, payrollId]);

  const run = useCallback(async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }, []);

  const sendOtp = async () => {
    const result = await requestOtp(email.trim().toLowerCase());
    setOtpSent(true);
    setOtp("");
    setExpiresAt(Date.now() + result.expiresInSeconds * 1000);
    setCooldownUntil(Date.now() + 60_000);
  };

  if (restoring) {
    return (
      <SafeAreaView style={local.center}>
        <ActivityIndicator color={palette.primary} size="large" />
        <Caption>Restoring your session…</Caption>
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.root}>
        <StatusBar style="dark" />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={local.auth}>
          <View style={local.authHeader}>
            <View style={local.logoBadge}>
              <Text style={local.logoText}>PF</Text>
            </View>
            <Text style={local.brand}>PeopleFlow</Text>
            <Caption>Employee self-service</Caption>
          </View>
          <Card>
            <TextField
              label="Work email"
              value={email}
              onChangeText={(value) => {
                setEmail(value);
                setOtpSent(false);
              }}
              keyboardType="email-address"
              placeholder="you@company.com"
            />
            {otpSent && (
              <>
                <TextField
                  label="Six digit code"
                  value={otp}
                  onChangeText={setOtp}
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder="000000"
                />
                <Caption>
                  {expiresAt > seconds
                    ? `Code expires in ${Math.ceil((expiresAt - seconds) / 60_000)} minute(s).`
                    : "Code expired. Request another code."}
                </Caption>
              </>
            )}
            {(error || restoreError) && (
              <Text accessibilityRole="alert" style={local.error}>
                {error || restoreError}
              </Text>
            )}
            {otpSent ? (
              <>
                <Button
                  title={busy ? "Signing in…" : "Verify code"}
                  loading={busy}
                  disabled={busy || !/^\d{6}$/.test(otp) || expiresAt <= seconds}
                  onPress={() =>
                    void run(async () => {
                      const signedIn = await verifyOtp(email.trim().toLowerCase(), otp);
                      queryClient.clear();
                      setUser(signedIn);
                      setOtp("");
                      setRestoreError(null);
                    })
                  }
                />
                <Button
                  title={
                    cooldownUntil > seconds
                      ? `Resend in ${Math.ceil((cooldownUntil - seconds) / 1000)}s`
                      : "Send another code"
                  }
                  secondary
                  disabled={busy || cooldownUntil > seconds}
                  onPress={() => void run(sendOtp)}
                />
              </>
            ) : (
              <Button
                title={busy ? "Sending…" : "Email me a code"}
                loading={busy}
                disabled={busy || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())}
                onPress={() => void run(sendOtp)}
              />
            )}
            {restoreError && (
              <Button
                title="Retry session restoration"
                secondary
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    if (await refresh()) {
                      setUser(await currentUser());
                      setRestoreError(null);
                    } else {
                      throw new Error("No active session. Request a code to sign in.");
                    }
                  })
                }
              />
            )}
          </Card>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <AuthenticatedShell
      user={user}
      tab={tab}
      busy={busy}
      leaveId={leaveId}
      payrollId={payrollId}
      setLeaveId={setLeaveId}
      setPayrollId={setPayrollId}
      onSelectTab={(next) => {
        setLeaveId(null);
        setPayrollId(null);
        setTab(next);
      }}
      onSignOut={() =>
        void run(async () => {
          const revoked = await logout();
          queryClient.clear();
          setUser(null);
          setOtpSent(false);
          setTab("Home");
          if (!revoked) {
            setError("Signed out on this device. Server sign out could not be confirmed while offline.");
          }
        })
      }
    />
  );
}

function AuthenticatedShell({
  user,
  tab,
  busy,
  leaveId,
  payrollId,
  setLeaveId,
  setPayrollId,
  onSelectTab,
  onSignOut,
}: {
  user: EmployeeUser;
  tab: EmployeeTab;
  busy: boolean;
  leaveId: string | null;
  payrollId: string | null;
  setLeaveId: (id: string | null) => void;
  setPayrollId: (id: string | null) => void;
  onSelectTab: (tab: EmployeeTab) => void;
  onSignOut: () => void;
}) {
  const unreadQuery = useUnreadCount(tab === "Notifications");
  const unreadCount = unreadQuery.data?.unreadCount ?? 0;

  return (
    <SafeAreaView style={styles.root} edges={["top", "left", "right", "bottom"]}>
      <StatusBar style="dark" />
      <View style={local.header}>
        <View style={local.headerLeft}>
          <View style={local.headerLogo}>
            <Text style={local.headerLogoText}>PF</Text>
          </View>
          <View style={local.headerTitleCol}>
            <Text style={local.brandSmall}>PeopleFlow</Text>
            <Text style={local.headerEmail} numberOfLines={1}>
              {user.email}
            </Text>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={onSignOut}
          hitSlop={8}
          style={({ pressed }) => [local.signOutBtn, pressed && { opacity: 0.65 }]}
        >
          <Text style={local.signOutText}>{busy ? "Signing out…" : "Sign out"}</Text>
        </Pressable>
      </View>

      <View style={local.content}>
        {tab === "Home" ? (
          <HomeScreen open={onSelectTab} />
        ) : tab === "Attendance" ? (
          <AttendanceScreen />
        ) : tab === "Leave" ? (
          <LeaveScreen selected={leaveId} setSelected={setLeaveId} />
        ) : tab === "Holidays" ? (
          <HolidaysScreen />
        ) : tab === "Payroll" ? (
          <PayrollScreen selected={payrollId} setSelected={setPayrollId} />
        ) : tab === "Notifications" ? (
          <NotificationsScreen />
        ) : (
          <ProfileScreen />
        )}
      </View>

      <View style={local.tabBarWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={local.tabItems}
        >
          {TABS.map((item) => {
            const active = item === tab;
            const showDot = item === "Notifications" && unreadCount > 0;
            return (
              <Pressable
                key={item}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => onSelectTab(item)}
                style={[local.tab, active && local.activeTab]}
              >
                <View style={local.glyphWrap}>
                  <TabGlyph name={item} active={active} />
                  {showDot && <View style={local.notifDot} />}
                </View>
                <Text style={[local.tabText, active && local.activeTabText]}>{item}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const local = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
    backgroundColor: palette.canvas,
  },
  auth: {
    flexGrow: 1,
    justifyContent: "center",
    padding: spacing.xxl,
    gap: spacing.xl,
  },
  authHeader: {
    alignItems: "center",
    gap: 4,
  },
  logoBadge: {
    width: 46,
    height: 46,
    borderRadius: 11,
    backgroundColor: palette.primary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  logoText: {
    color: palette.white,
    fontSize: 18,
    fontWeight: "700",
  },
  brand: {
    color: palette.ink,
    fontSize: 25,
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  header: {
    backgroundColor: palette.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    gap: 12,
  },
  headerLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  headerLogo: {
    width: 30,
    height: 30,
    borderRadius: radius.sm + 1,
    backgroundColor: palette.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  headerLogoText: {
    color: palette.white,
    fontSize: 12,
    fontWeight: "700",
  },
  headerTitleCol: {
    flex: 1,
  },
  brandSmall: {
    color: palette.ink,
    fontSize: 15.5,
    fontWeight: "600",
    letterSpacing: -0.2,
  },
  headerEmail: {
    color: palette.muted,
    fontSize: 11.5,
  },
  signOutBtn: {
    paddingVertical: 5,
    paddingHorizontal: 8,
  },
  signOutText: {
    color: palette.muted,
    fontWeight: "600",
    fontSize: 12.5,
  },
  content: {
    flex: 1,
  },
  tabBarWrap: {
    backgroundColor: palette.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
  },
  tabItems: {
    paddingHorizontal: 6,
    paddingVertical: 5,
    gap: 2,
  },
  tab: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: radius.md,
    gap: 3,
    minWidth: 66,
  },
  activeTab: {
    backgroundColor: palette.primarySoft,
  },
  glyphWrap: {
    position: "relative",
  },
  notifDot: {
    position: "absolute",
    top: -2,
    right: -4,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: palette.danger,
  },
  tabText: {
    color: palette.muted,
    fontSize: 10.5,
    fontWeight: "500",
  },
  activeTabText: {
    color: palette.primaryDark,
    fontWeight: "600",
  },
  error: {
    color: palette.danger,
    fontSize: 13,
    lineHeight: 19,
  },
});
