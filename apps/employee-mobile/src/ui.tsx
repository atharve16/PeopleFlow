import { useState, type ReactNode } from "react";
import DateTimePicker from "@react-native-community/datetimepicker";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { palette, radius, shadows, spacing, toneColors, type BadgeTone } from "./theme";
import { isoDate, isoTime } from "./validation";

// Backward-compatible color export for any existing consumers
export const colors = {
  ink: palette.ink,
  muted: palette.muted,
  primary: palette.primary,
  soft: palette.primarySoft,
  border: palette.border,
  canvas: palette.canvas,
  danger: palette.danger,
  success: palette.success,
  white: palette.white,
};

export function Button({
  title,
  onPress,
  disabled,
  secondary,
  danger,
  success,
  ghost,
  compact,
  loading,
  style,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
  danger?: boolean;
  success?: boolean;
  ghost?: boolean;
  compact?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const isDisabled = !!disabled || !!loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: !!loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        secondary && styles.secondaryButton,
        danger && styles.dangerButton,
        success && styles.successButton,
        ghost && styles.ghostButton,
        pressed && !isDisabled && styles.pressed,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      {loading && (
        <ActivityIndicator
          size="small"
          color={secondary || ghost ? palette.primary : palette.white}
          style={{ marginRight: 6 }}
        />
      )}
      <Text
        style={[
          styles.buttonText,
          compact && styles.buttonTextCompact,
          (secondary || ghost) && styles.secondaryText,
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

export function Card({
  children,
  style,
  elevated,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  elevated?: boolean;
}) {
  return (
    <View style={[styles.card, elevated ? shadows.elevated : shadows.card, style]}>
      {children}
    </View>
  );
}

export function Badge({
  label,
  tone = "neutral",
  dot,
}: {
  label: string;
  tone?: BadgeTone;
  dot?: boolean;
}) {
  const c = toneColors[tone];
  return (
    <View style={[styles.badge, { backgroundColor: c.bg, borderColor: c.border }]}>
      {dot && <View style={[styles.badgeDot, { backgroundColor: c.text }]} />}
      <Text style={[styles.badgeText, { color: c.text }]}>{label}</Text>
    </View>
  );
}

export function Heading({ children }: { children: ReactNode }) {
  return <Text style={styles.heading}>{children}</Text>;
}

export function Caption({ children }: { children: ReactNode }) {
  return <Text style={styles.caption}>{children}</Text>;
}

export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.sectionHeaderText}>
        <Text style={styles.heading}>{title}</Text>
        {subtitle ? <Text style={styles.caption}>{subtitle}</Text> : null}
      </View>
      {actionLabel && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} hitSlop={8}>
          <Text style={styles.actionLink}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Line({
  label,
  value,
  last,
}: {
  label: string;
  value: ReactNode;
  last?: boolean;
}) {
  return (
    <View style={[styles.line, last && styles.lineLast]}>
      <Text style={styles.lineLabel}>{label}</Text>
      <Text style={styles.lineValue}>{value ?? "—"}</Text>
    </View>
  );
}

export function Empty({ message, hint }: { message: string; hint?: string }) {
  return (
    <View style={styles.emptyBox}>
      <Text style={styles.empty}>{message}</Text>
      {hint ? <Text style={styles.emptyHint}>{hint}</Text> : null}
    </View>
  );
}

export function ErrorBanner({
  message,
  onRetry,
  retryLabel = "Try again",
}: {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <View style={styles.errorBanner} accessibilityRole="alert">
      <Text style={styles.errorBannerText}>{message}</Text>
      {onRetry ? (
        <Button title={retryLabel} secondary compact onPress={onRetry} />
      ) : null}
    </View>
  );
}

export function SkeletonBox({
  height = 16,
  width = "100%",
  borderRadius = radius.sm,
}: {
  height?: number;
  width?: number | `${number}%`;
  borderRadius?: number;
}) {
  return <View style={[styles.skeleton, { height, width, borderRadius }]} />;
}

export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  multiline,
  maxLength,
  secureTextEntry,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  keyboardType?: "email-address" | "number-pad" | "default";
  multiline?: boolean;
  maxLength?: number;
  secureTextEntry?: boolean;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        style={[styles.input, multiline && styles.multiline]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={palette.subtle}
        keyboardType={keyboardType ?? "default"}
        autoCapitalize={keyboardType === "email-address" ? "none" : "sentences"}
        autoCorrect={keyboardType !== "email-address"}
        multiline={multiline}
        maxLength={maxLength}
        secureTextEntry={secureTextEntry}
      />
    </View>
  );
}

export function DateField({
  label,
  value,
  onChange,
  minimumDate,
  maximumDate,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  minimumDate?: Date;
  maximumDate?: Date;
}) {
  const [visible, setVisible] = useState(false);
  const selected = value ? new Date(`${value}T12:00:00`) : new Date();
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || "not selected"}`}
        onPress={() => setVisible(true)}
        style={styles.input}
      >
        <Text style={value ? styles.value : styles.placeholder}>{value || "Select date"}</Text>
      </Pressable>
      {visible && (
        <DateTimePicker
          value={Number.isNaN(selected.getTime()) ? new Date() : selected}
          mode="date"
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          onChange={(event, date) => {
            setVisible(false);
            if (event.type === "set" && date) onChange(isoDate(date));
          }}
        />
      )}
    </View>
  );
}

export function TimeField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  const selected = new Date();
  if (/^\d{2}:\d{2}$/.test(value)) {
    const [hours, minutes] = value.split(":").map(Number);
    selected.setHours(hours, minutes, 0, 0);
  }
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || "not selected"}`}
        onPress={() => setVisible(true)}
        style={styles.input}
      >
        <Text style={value ? styles.value : styles.placeholder}>{value || "Select time"}</Text>
      </Pressable>
      {visible && (
        <DateTimePicker
          value={selected}
          mode="time"
          is24Hour
          onChange={(event, date) => {
            setVisible(false);
            if (event.type === "set" && date) onChange(isoTime(date));
          }}
        />
      )}
    </View>
  );
}

export function Choices<T extends string>({
  label,
  options,
  value,
  onChange,
  name,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  name?: (value: T) => string;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.choices}>
        {options.map((option) => (
          <Pressable
            key={option}
            accessibilityRole="button"
            accessibilityState={{ selected: option === value }}
            onPress={() => onChange(option)}
            style={[styles.choice, option === value && styles.selectedChoice]}
          >
            <Text style={[styles.choiceText, option === value && styles.selectedChoiceText]}>
              {name?.(option) || option}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function Screen({
  children,
  leading,
  loading,
  error,
  refreshing,
  onRefresh,
}: {
  children: ReactNode;
  leading?: ReactNode;
  loading?: boolean;
  error?: string | null;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.screen}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={!!refreshing}
            onRefresh={onRefresh}
            tintColor={palette.primary}
            colors={[palette.primary]}
          />
        ) : undefined
      }
    >
      {leading}
      {loading && (
        <View style={styles.loading}>
          <ActivityIndicator color={palette.primary} size="small" />
          <Caption>Loading…</Caption>
        </View>
      )}
      {error && (
        <Card>
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
          {onRefresh && <Button title="Try again" secondary onPress={onRefresh} />}
        </Card>
      )}
      {!loading && !error && children}
    </ScrollView>
  );
}

export const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.canvas },
  screen: { padding: spacing.lg, gap: spacing.md + 2, paddingBottom: 36 },
  card: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  heading: { color: palette.ink, fontSize: 17, fontWeight: "700", letterSpacing: -0.2 },
  caption: { color: palette.muted, fontSize: 13, lineHeight: 19 },
  value: { color: palette.ink, fontSize: 15, fontWeight: "600" },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12 },
  sectionHeaderText: { flex: 1, gap: 2 },
  actionLink: { color: palette.primary, fontSize: 13, fontWeight: "700", paddingTop: 2 },
  line: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderColor: palette.border,
    gap: 12,
  },
  lineLast: { borderBottomWidth: 0, paddingBottom: 2 },
  lineLabel: { color: palette.muted, fontSize: 13, flexShrink: 0 },
  lineValue: { color: palette.ink, fontSize: 14, fontWeight: "600", flex: 1, textAlign: "right" },
  emptyBox: { alignItems: "center", paddingVertical: 18, paddingHorizontal: 12, gap: 4 },
  empty: { color: palette.inkSecondary, fontWeight: "600", fontSize: 14, textAlign: "center" },
  emptyHint: { color: palette.muted, fontSize: 13, textAlign: "center", lineHeight: 18 },
  errorBanner: {
    backgroundColor: palette.dangerSoft,
    borderWidth: 1,
    borderColor: palette.dangerBorder,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  errorBannerText: { color: palette.dangerText, fontSize: 13, lineHeight: 19, fontWeight: "500" },
  skeleton: { backgroundColor: "#E2E8F0" },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  badgeDot: { width: 6, height: 6, borderRadius: 3 },
  badgeText: { fontSize: 11, fontWeight: "700", letterSpacing: 0.2 },
  field: { gap: 6 },
  label: { color: palette.inkSecondary, fontWeight: "600", fontSize: 13 },
  input: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    borderRadius: radius.md,
    minHeight: 46,
    paddingHorizontal: 13,
    paddingVertical: 11,
    color: palette.ink,
    justifyContent: "center",
  },
  multiline: { minHeight: 90, textAlignVertical: "top" },
  placeholder: { color: palette.subtle },
  button: {
    flexDirection: "row",
    backgroundColor: palette.primary,
    borderRadius: radius.md,
    minHeight: 46,
    paddingHorizontal: 16,
    paddingVertical: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonCompact: { minHeight: 36, paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.sm + 2 },
  secondaryButton: {
    backgroundColor: palette.primarySoft,
    borderWidth: 1,
    borderColor: palette.primaryBorder,
  },
  dangerButton: { backgroundColor: palette.danger },
  successButton: { backgroundColor: palette.success },
  ghostButton: { backgroundColor: "transparent" },
  pressed: { opacity: 0.86 },
  buttonText: { color: palette.white, fontWeight: "700", fontSize: 14 },
  buttonTextCompact: { fontSize: 13 },
  secondaryText: { color: palette.primaryDark },
  disabled: { opacity: 0.48 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: {
    borderWidth: 1,
    borderColor: palette.borderStrong,
    backgroundColor: palette.surface,
    borderRadius: radius.sm + 2,
    paddingVertical: 9,
    paddingHorizontal: 13,
  },
  selectedChoice: { backgroundColor: palette.primarySoft, borderColor: palette.primary },
  choiceText: { color: palette.muted, fontWeight: "600", fontSize: 13 },
  selectedChoiceText: { color: palette.primaryDark },
  loading: { alignItems: "center", gap: 8, padding: 20 },
  error: { color: palette.danger, lineHeight: 20, fontSize: 14 },
});
