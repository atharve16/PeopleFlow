import { StyleSheet, Text, View } from "react-native";
import { palette } from "./theme";

type IconProps = { size?: number; color?: string };

export function ClockIcon({ size = 18, color = palette.primary }: IconProps) {
  const border = Math.max(1.5, size * 0.1);
  return (
    <View
      style={[
        iconStyles.circle,
        { width: size, height: size, borderRadius: size / 2, borderWidth: border, borderColor: color },
      ]}
    >
      <View
        style={{
          position: "absolute",
          width: border,
          height: size * 0.28,
          backgroundColor: color,
          top: size * 0.18,
          borderRadius: border,
        }}
      />
      <View
        style={{
          position: "absolute",
          width: size * 0.24,
          height: border,
          backgroundColor: color,
          left: size * 0.44,
          top: size * 0.44,
          borderRadius: border,
        }}
      />
    </View>
  );
}

export function PinIcon({ size = 16, color = palette.primary }: IconProps) {
  const s = size * 0.72;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          width: s,
          height: s,
          borderRadius: s / 2,
          borderBottomRightRadius: 2,
          transform: [{ rotate: "45deg" }],
          borderWidth: Math.max(1.5, size * 0.11),
          borderColor: color,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <View
          style={{
            width: s * 0.34,
            height: s * 0.34,
            borderRadius: s,
            backgroundColor: color,
          }}
        />
      </View>
    </View>
  );
}

export function CalendarIcon({ size = 18, color = palette.primary }: IconProps) {
  const b = Math.max(1.5, size * 0.09);
  return (
    <View
      style={{
        width: size,
        height: size * 0.92,
        borderWidth: b,
        borderColor: color,
        borderRadius: size * 0.2,
        overflow: "hidden",
      }}
    >
      <View style={{ height: size * 0.28, backgroundColor: color }} />
      <View style={{ flex: 1, flexDirection: "row", justifyContent: "space-around", alignItems: "center", paddingHorizontal: 2 }}>
        <View style={{ width: b * 1.3, height: b * 1.3, borderRadius: 2, backgroundColor: color }} />
        <View style={{ width: b * 1.3, height: b * 1.3, borderRadius: 2, backgroundColor: color }} />
      </View>
    </View>
  );
}

export function CheckIcon({ size = 16, color = palette.success }: IconProps) {
  return (
    <Text style={{ color, fontSize: size * 0.88, fontWeight: "800", lineHeight: size }}>
      ✓
    </Text>
  );
}

export function AlertIcon({ size = 18, color = palette.danger }: IconProps) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: Math.max(1.5, size * 0.1),
        borderColor: color,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ color, fontSize: size * 0.65, fontWeight: "800", lineHeight: size * 0.78 }}>!</Text>
    </View>
  );
}

export function ChevronIcon({
  direction,
  size = 16,
  color = palette.ink,
}: IconProps & { direction: "left" | "right" | "down" | "up" }) {
  const rotation =
    direction === "left"
      ? "135deg"
      : direction === "right"
        ? "-45deg"
        : direction === "down"
          ? "45deg"
          : "-135deg";
  const box = size * 0.48;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          width: box,
          height: box,
          borderRightWidth: 2,
          borderBottomWidth: 2,
          borderColor: color,
          transform: [{ rotate: rotation }],
        }}
      />
    </View>
  );
}

export function TabGlyph({ name, active }: { name: string; active: boolean }) {
  const color = active ? palette.primary : palette.muted;
  switch (name) {
    case "Home":
      return (
        <View style={{ width: 18, height: 18, alignItems: "center", justifyContent: "center" }}>
          <View style={{ width: 10, height: 10, borderTopWidth: 2, borderLeftWidth: 2, borderColor: color, transform: [{ rotate: "45deg" }], marginBottom: -4 }} />
          <View style={{ width: 12, height: 8, borderLeftWidth: 2, borderRightWidth: 2, borderBottomWidth: 2, borderColor: color, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 }} />
        </View>
      );
    case "Attendance":
      return <CalendarIcon size={17} color={color} />;
    case "Leave":
      return (
        <View style={{ width: 17, height: 17, borderRadius: 4, borderWidth: 1.8, borderColor: color, alignItems: "center", justifyContent: "center" }}>
          <View style={{ width: 8, height: 2, backgroundColor: color, borderRadius: 1 }} />
          <View style={{ width: 5, height: 2, backgroundColor: color, borderRadius: 1, marginTop: 2.5, alignSelf: "flex-start", marginLeft: 3 }} />
        </View>
      );
    case "Holidays":
      return (
        <View style={{ width: 17, height: 17, borderRadius: 9, borderWidth: 1.8, borderColor: color, alignItems: "center", justifyContent: "center" }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />
        </View>
      );
    case "Payroll":
      return (
        <View style={{ width: 18, height: 14, borderRadius: 3, borderWidth: 1.8, borderColor: color, justifyContent: "center", paddingHorizontal: 2 }}>
          <View style={{ width: 5, height: 3, borderRadius: 1.5, backgroundColor: color, alignSelf: "flex-end" }} />
        </View>
      );
    case "Notifications":
      return (
        <View style={{ width: 17, height: 17, alignItems: "center", justifyContent: "center" }}>
          <View style={{ width: 11, height: 10, borderTopLeftRadius: 6, borderTopRightRadius: 6, borderWidth: 1.8, borderColor: color }} />
          <View style={{ width: 14, height: 2, backgroundColor: color, borderRadius: 1 }} />
        </View>
      );
    default:
      return (
        <View style={{ width: 17, height: 17, alignItems: "center", justifyContent: "center", gap: 1.5 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, borderWidth: 1.8, borderColor: color }} />
          <View style={{ width: 12, height: 6, borderTopLeftRadius: 6, borderTopRightRadius: 6, borderWidth: 1.8, borderBottomWidth: 0, borderColor: color }} />
        </View>
      );
  }
}

const iconStyles = StyleSheet.create({
  circle: {
    alignItems: "center",
    justifyContent: "center",
  },
});
