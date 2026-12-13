import { Platform } from "react-native";

export const palette = {
  // Core surfaces & ink
  ink: "#111827",
  inkSecondary: "#374151",
  muted: "#6B7280",
  subtle: "#9CA3AF",
  canvas: "#F6F7F9",
  surface: "#FFFFFF",
  surfaceAlt: "#F9FAFB",
  border: "#E5E7EB",
  borderStrong: "#D1D5DB",

  // Brand primary (Restrained Enterprise Indigo-Blue)
  primary: "#254EDA",
  primaryDark: "#1E3A8A",
  primarySoft: "#EEF2FF",
  primaryBorder: "#D6E0FF",

  // Semantic statuses (soft, readable, low-saturation)
  success: "#0F766E",
  successText: "#115E59",
  successSoft: "#ECFDF5",
  successBorder: "#CBEBE0",

  danger: "#BE123C",
  dangerText: "#9F1239",
  dangerSoft: "#FFF1F2",
  dangerBorder: "#FAD1D8",

  warning: "#B45309",
  warningText: "#92400E",
  warningSoft: "#FFFBEB",
  warningBorder: "#F5DFAA",

  info: "#0369A1",
  infoText: "#075985",
  infoSoft: "#F0F9FF",
  infoBorder: "#CBE8FA",

  leave: "#6D28D9",
  leaveText: "#5B21B6",
  leaveSoft: "#F5F3FF",
  leaveBorder: "#E1D9FE",

  sundayBg: "#F3F4F6",
  sundayText: "#6B7280",

  white: "#FFFFFF",
} as const;

export const radius = {
  sm: 6,
  md: 8,
  lg: 10,
  xl: 14,
  pill: 999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const shadows = {
  card: Platform.select({
    ios: {
      shadowColor: "#111827",
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.03,
      shadowRadius: 3,
    },
    android: {
      elevation: 0,
    },
    default: {},
  }),
  elevated: Platform.select({
    ios: {
      shadowColor: "#111827",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
    },
    android: {
      elevation: 1,
    },
    default: {},
  }),
};

export type BadgeTone = "primary" | "success" | "danger" | "warning" | "info" | "leave" | "neutral";

export const toneColors: Record<BadgeTone, { bg: string; text: string; border: string }> = {
  primary: { bg: palette.primarySoft, text: palette.primaryDark, border: palette.primaryBorder },
  success: { bg: palette.successSoft, text: palette.successText, border: palette.successBorder },
  danger: { bg: palette.dangerSoft, text: palette.dangerText, border: palette.dangerBorder },
  warning: { bg: palette.warningSoft, text: palette.warningText, border: palette.warningBorder },
  info: { bg: palette.infoSoft, text: palette.infoText, border: palette.infoBorder },
  leave: { bg: palette.leaveSoft, text: palette.leaveText, border: palette.leaveBorder },
  neutral: { bg: palette.surfaceAlt, text: palette.muted, border: palette.border },
};
