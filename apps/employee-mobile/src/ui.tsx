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
import { correctionPickerValue } from "./correction-time";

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
  const selected = correctionPickerValue(value);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        style={styles.input}
        value={value}
        onChangeText={onChange}
        placeholder="HH:mm"
        placeholderTextColor={palette.subtle}
        keyboardType="numbers-and-punctuation"
        maxLength={5}
      />
      {selected && <Pressable accessibilityRole="button" accessibilityLabel={`Adjust ${label}`} onPress={() => setVisible(true)}>
        <Text style={styles.value}>Adjust with time picker</Text>
      </Pressable>}
      {visible && selected && (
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
  screen: { padding: spacing.lg, gap: spacing.md, paddingBottom: 32 },
  card: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  heading: { color: palette.ink, fontSize: 16, fontWeight: "600", letterSpacing: -0.15 },
  caption: { color: palette.muted, fontSize: 12.5, lineHeight: 18 },
  value: { color: palette.ink, fontSize: 14.5, fontWeight: "500" },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12 },
  sectionHeaderText: { flex: 1, gap: 1 },
  actionLink: { color: palette.primary, fontSize: 13, fontWeight: "600", paddingTop: 1 },
  line: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    gap: 12,
  },
  lineLast: { borderBottomWidth: 0, paddingBottom: 2 },
  lineLabel: { color: palette.muted, fontSize: 13, flexShrink: 0 },
  lineValue: {
    color: palette.ink,
    fontSize: 13.5,
    fontWeight: "500",
    flex: 1,
    textAlign: "right",
    fontVariant: ["tabular-nums"],
  },
  emptyBox: { alignItems: "center", paddingVertical: 16, paddingHorizontal: 12, gap: 3 },
  empty: { color: palette.inkSecondary, fontWeight: "500", fontSize: 13.5, textAlign: "center" },
  emptyHint: { color: palette.muted, fontSize: 12.5, textAlign: "center", lineHeight: 17 },
  errorBanner: {
    backgroundColor: palette.dangerSoft,
    borderWidth: 1,
    borderColor: palette.dangerBorder,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  errorBannerText: { color: palette.dangerText, fontSize: 13, lineHeight: 18, fontWeight: "500" },
  skeleton: { backgroundColor: "#E5E7EB" },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  badgeDot: { width: 5.5, height: 5.5, borderRadius: 3 },
  badgeText: { fontSize: 11, fontWeight: "600", letterSpacing: 0.1 },
  field: { gap: 5 },
  label: { color: palette.inkSecondary, fontWeight: "500", fontSize: 13 },
  input: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    borderRadius: radius.md,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: palette.ink,
    justifyContent: "center",
  },
  multiline: { minHeight: 84, textAlignVertical: "top" },
  placeholder: { color: palette.subtle },
  button: {
    flexDirection: "row",
    backgroundColor: palette.primary,
    borderRadius: radius.md,
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonCompact: { minHeight: 34, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.sm },
  secondaryButton: {
    backgroundColor: palette.surfaceAlt,
    borderWidth: 1,
    borderColor: palette.borderStrong,
  },
  dangerButton: { backgroundColor: palette.danger },
  successButton: { backgroundColor: palette.success },
  ghostButton: { backgroundColor: "transparent" },
  pressed: { opacity: 0.88 },
  buttonText: { color: palette.white, fontWeight: "600", fontSize: 14 },
  buttonTextCompact: { fontSize: 12.5 },
  secondaryText: { color: palette.ink },
  disabled: { opacity: 0.45 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: {
    borderWidth: 1,
    borderColor: palette.borderStrong,
    backgroundColor: palette.surface,
    borderRadius: radius.sm,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  selectedChoice: { backgroundColor: palette.primarySoft, borderColor: palette.primary },
  choiceText: { color: palette.muted, fontWeight: "500", fontSize: 13 },
  selectedChoiceText: { color: palette.primaryDark, fontWeight: "600" },
  loading: { alignItems: "center", gap: 8, padding: 20 },
  error: { color: palette.danger, lineHeight: 20, fontSize: 13.5 },
});
