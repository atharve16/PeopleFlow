import { useState, type ReactNode } from "react";
import DateTimePicker from "@react-native-community/datetimepicker";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { isoDate, isoTime } from "./validation";

export const colors = { ink: "#17233c", muted: "#65738b", primary: "#315db1", soft: "#eaf0fc", border: "#e1e7f0", canvas: "#f5f7fb", danger: "#b72b39", success: "#177653", white: "#ffffff" };

export function Button({ title, onPress, disabled, secondary, danger }: { title: string; onPress: () => void; disabled?: boolean; secondary?: boolean; danger?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress} style={[styles.button, secondary && styles.secondaryButton, danger && styles.dangerButton, disabled && styles.disabled]}><Text style={[styles.buttonText, secondary && styles.secondaryText]}>{title}</Text></Pressable>;
}

export function Card({ children }: { children: ReactNode }) { return <View style={styles.card}>{children}</View>; }
export function Heading({ children }: { children: ReactNode }) { return <Text style={styles.heading}>{children}</Text>; }
export function Caption({ children }: { children: ReactNode }) { return <Text style={styles.caption}>{children}</Text>; }
export function Line({ label, value }: { label: string; value: ReactNode }) { return <View style={styles.line}><Text style={styles.caption}>{label}</Text><Text style={styles.value}>{value ?? "—"}</Text></View>; }
export function Empty({ message }: { message: string }) { return <Text style={styles.empty}>{message}</Text>; }

export function TextField({ label, value, onChangeText, placeholder, keyboardType, multiline, maxLength, secureTextEntry }: { label: string; value: string; onChangeText: (value: string) => void; placeholder?: string; keyboardType?: "email-address" | "number-pad" | "default"; multiline?: boolean; maxLength?: number; secureTextEntry?: boolean }) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} style={[styles.input, multiline && styles.multiline]} value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor="#8995a8" keyboardType={keyboardType ?? "default"} autoCapitalize={keyboardType === "email-address" ? "none" : "sentences"} autoCorrect={keyboardType !== "email-address"} multiline={multiline} maxLength={maxLength} secureTextEntry={secureTextEntry} /></View>;
}

export function DateField({ label, value, onChange, minimumDate, maximumDate }: { label: string; value: string; onChange: (value: string) => void; minimumDate?: Date; maximumDate?: Date }) {
  const [visible, setVisible] = useState(false);
  const selected = value ? new Date(`${value}T12:00:00`) : new Date();
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value || "not selected"}`} onPress={() => setVisible(true)} style={styles.input}><Text style={value ? styles.value : styles.placeholder}>{value || "Select date"}</Text></Pressable>{visible && <DateTimePicker value={Number.isNaN(selected.getTime()) ? new Date() : selected} mode="date" minimumDate={minimumDate} maximumDate={maximumDate} onChange={(event, date) => { setVisible(false); if (event.type === "set" && date) onChange(isoDate(date)); }} />}</View>;
}

export function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const [visible, setVisible] = useState(false);
  const selected = new Date();
  if (/^\d{2}:\d{2}$/.test(value)) { const [hours, minutes] = value.split(":").map(Number); selected.setHours(hours, minutes, 0, 0); }
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value || "not selected"}`} onPress={() => setVisible(true)} style={styles.input}><Text style={value ? styles.value : styles.placeholder}>{value || "Select time"}</Text></Pressable>{visible && <DateTimePicker value={selected} mode="time" is24Hour onChange={(event, date) => { setVisible(false); if (event.type === "set" && date) onChange(isoTime(date)); }} />}</View>;
}

export function Choices<T extends string>({ label, options, value, onChange, name }: { label: string; options: readonly T[]; value: T; onChange: (value: T) => void; name?: (value: T) => string }) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><View style={styles.choices}>{options.map((option) => <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected: option === value }} onPress={() => onChange(option)} style={[styles.choice, option === value && styles.selectedChoice]}><Text style={[styles.choiceText, option === value && styles.selectedChoiceText]}>{name?.(option) || option}</Text></Pressable>)}</View></View>;
}

export function Screen({ children, leading, loading, error, refreshing, onRefresh }: { children: ReactNode; leading?: ReactNode; loading?: boolean; error?: string | null; refreshing?: boolean; onRefresh?: () => void }) {
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.screen} refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined}>{leading}{loading && <View style={styles.loading}><ActivityIndicator color={colors.primary} /><Caption>Loading…</Caption></View>}{error && <Card><Text accessibilityRole="alert" style={styles.error}>{error}</Text>{onRefresh && <Button title="Try again" secondary onPress={onRefresh} />}</Card>}{!loading && !error && children}</ScrollView>;
}

export const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  screen: { padding: 16, gap: 14, paddingBottom: 40 },
  card: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 16, gap: 10 },
  heading: { color: colors.ink, fontSize: 18, fontWeight: "700" },
  caption: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  value: { color: colors.ink, fontSize: 15, fontWeight: "600" },
  line: { paddingVertical: 7, borderBottomWidth: 1, borderColor: colors.border, gap: 3 },
  empty: { color: colors.muted, textAlign: "center", paddingVertical: 18, lineHeight: 21 },
  field: { gap: 6 },
  label: { color: "#37455c", fontWeight: "600", fontSize: 14 },
  input: { backgroundColor: colors.white, borderWidth: 1, borderColor: "#cdd6e5", borderRadius: 10, minHeight: 46, paddingHorizontal: 12, paddingVertical: 11, color: colors.ink, justifyContent: "center" },
  multiline: { minHeight: 90, textAlignVertical: "top" },
  placeholder: { color: "#8995a8" },
  button: { backgroundColor: colors.primary, borderRadius: 10, minHeight: 44, paddingHorizontal: 15, paddingVertical: 11, alignItems: "center", justifyContent: "center" },
  secondaryButton: { backgroundColor: colors.soft },
  dangerButton: { backgroundColor: colors.danger },
  buttonText: { color: colors.white, fontWeight: "700", fontSize: 14 },
  secondaryText: { color: colors.primary },
  disabled: { opacity: 0.45 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: { borderWidth: 1, borderColor: colors.border, borderRadius: 9, paddingVertical: 9, paddingHorizontal: 12 },
  selectedChoice: { backgroundColor: colors.soft, borderColor: colors.primary },
  choiceText: { color: colors.muted, fontWeight: "600" },
  selectedChoiceText: { color: colors.primary },
  loading: { alignItems: "center", gap: 8, padding: 16 },
  error: { color: colors.danger, lineHeight: 21 },
});
