import { StyleSheet, Text, View } from "react-native";
import { palette } from "./theme";

type IconProps = { size?: number; color?: string };

export function ClockIcon({ size = 16, color = palette.primary }: IconProps) {
  const border = Math.max(1.4, size * 0.09);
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
          height: size * 0.27,
          backgroundColor: color,
          top: size * 0.19,
          borderRadius: border,
        }}
      />
      <View
        style={{
          position: "absolute",
          width: size * 0.23,
          height: border,
          backgroundColor: color,
          left: size * 0.45,
          top: size * 0.45,
          borderRadius: border,
        }}
      />
    </View>
  );
}

export function PinIcon({ size = 15, color = palette.primary }: IconProps) {
  const s = size * 0.68;
  const stroke = Math.max(1.4, size * 0.095);
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          width: s,
          height: s,
          borderRadius: s / 2,
          borderBottomRightRadius: 1.5,
          transform: [{ rotate: "45deg" }],
          borderWidth: stroke,
          borderColor: color,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <View
          style={{
            width: s * 0.3,
            height: s * 0.3,
            borderRadius: s,
            backgroundColor: color,
          }}
        />
      </View>
    </View>
  );
}

export function CalendarIcon({ size = 16, color = palette.primary }: IconProps) {
  const b = Math.max(1.4, size * 0.085);
  return (
    <View
      style={{
        width: size,
        height: size * 0.9,
        borderWidth: b,
        borderColor: color,
        borderRadius: size * 0.18,
        overflow: "hidden",
      }}
    >
      <View style={{ height: size * 0.24, backgroundColor: color }} />
      <View
        style={{
          flex: 1,
          flexDirection: "row",
          justifyContent: "space-around",
          alignItems: "center",
          paddingHorizontal: 2,
        }}
      >
        <View style={{ width: b * 1.15, height: b * 1.15, borderRadius: 1, backgroundColor: color }} />
        <View style={{ width: b * 1.15, height: b * 1.15, borderRadius: 1, backgroundColor: color }} />
      </View>
    </View>
  );
}

export function CheckIcon({ size = 15, color = palette.success }: IconProps) {
  return (
    <Text style={{ color, fontSize: size * 0.9, fontWeight: "700", lineHeight: size }}>
      ✓
    </Text>
  );
}

export function AlertIcon({ size = 16, color = palette.danger }: IconProps) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: Math.max(1.4, size * 0.09),
        borderColor: color,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ color, fontSize: size * 0.62, fontWeight: "700", lineHeight: size * 0.76 }}>!</Text>
    </View>
  );
}

export function ChevronIcon({
  direction,
  size = 15,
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
  const box = size * 0.44;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          width: box,
          height: box,
          borderRightWidth: 1.6,
          borderBottomWidth: 1.6,
          borderColor: color,
          transform: [{ rotate: rotation }],
        }}
      />
    </View>
  );
}

export function TabGlyph({ name, active }: { name: string; active: boolean }) {
  const color = active ? palette.primary : palette.muted;
  const stroke = 1.6;
  switch (name) {
    case "Home":
      return (
        <View style={{ width: 17, height: 17, alignItems: "center", justifyContent: "center" }}>
          <View
            style={{
              width: 9,
              height: 9,
              borderTopWidth: stroke,
              borderLeftWidth: stroke,
              borderColor: color,
              transform: [{ rotate: "45deg" }],
              marginBottom: -4,
            }}
          />
          <View
            style={{
              width: 11,
              height: 7.5,
              borderLeftWidth: stroke,
              borderRightWidth: stroke,
              borderBottomWidth: stroke,
              borderColor: color,
              borderBottomLeftRadius: 1.5,
              borderBottomRightRadius: 1.5,
            }}
          />
        </View>
      );
    case "Attendance":
      return <CalendarIcon size={16} color={color} />;
    case "Leave":
      return (
        <View
          style={{
            width: 15.5,
            height: 15.5,
            borderRadius: 3.5,
            borderWidth: stroke,
            borderColor: color,
            alignItems: "center",
            justifyContent: "center",
            gap: 2.5,
          }}
        >
          <View style={{ width: 7.5, height: 1.5, backgroundColor: color, borderRadius: 1 }} />
          <View
            style={{
              width: 5,
              height: 1.5,
              backgroundColor: color,
              borderRadius: 1,
              alignSelf: "flex-start",
              marginLeft: 2.5,
            }}
          />
        </View>
      );
    case "Holidays":
      return (
        <View
          style={{
            width: 15.5,
            height: 15.5,
            borderRadius: 8,
            borderWidth: stroke,
            borderColor: color,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <View style={{ width: 4.5, height: 4.5, borderRadius: 2.5, backgroundColor: color }} />
        </View>
      );
    case "Payroll":
      return (
        <View
          style={{
            width: 16.5,
            height: 13,
            borderRadius: 2.5,
            borderWidth: stroke,
            borderColor: color,
            justifyContent: "center",
            paddingHorizontal: 2,
          }}
        >
          <View
            style={{
              width: 4,
              height: 2.5,
              borderRadius: 1,
              backgroundColor: color,
              alignSelf: "flex-end",
            }}
          />
        </View>
      );
    case "Notifications":
      return (
        <View style={{ width: 16, height: 16, alignItems: "center", justifyContent: "center" }}>
          <View
            style={{
              width: 10,
              height: 9.5,
              borderTopLeftRadius: 5,
              borderTopRightRadius: 5,
              borderWidth: stroke,
              borderColor: color,
            }}
          />
          <View style={{ width: 13, height: 1.6, backgroundColor: color, borderRadius: 1 }} />
        </View>
      );
    default:
      return (
        <View style={{ width: 16, height: 16, alignItems: "center", justifyContent: "center", gap: 1.5 }}>
          <View
            style={{
              width: 5.5,
              height: 5.5,
              borderRadius: 3,
              borderWidth: stroke,
              borderColor: color,
            }}
          />
          <View
            style={{
              width: 11,
              height: 5.5,
              borderTopLeftRadius: 5.5,
              borderTopRightRadius: 5.5,
              borderWidth: stroke,
              borderBottomWidth: 0,
              borderColor: color,
            }}
          />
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
