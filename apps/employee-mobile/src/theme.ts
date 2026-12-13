import { Platform } from "react-native";

export const palette = {
  // Core surfaces & ink
  ink: "#0F172A",
  inkSecondary: "#334155",
  muted: "#64748B",
  subtle: "#94A3B8",
  canvas: "#F4F6FA",
  surface: "#FFFFFF",
  surfaceAlt: "#F8FAFC",
  border: "#E2E8F0",
  borderStrong: "#CBD5E1",

  // Brand primary (Deep Indigo-Cobalt)
  primary: "#1D4ED8",
  primaryDark: "#1E3A8A",
  primarySoft: "#EFF6FF",
  primaryBorder: "#BFDBFE",

  // Semantic statuses
  success: "#047857",
  successText: "#065F46",
  successSoft: "#ECFDF5",
  successBorder: "#A7F3D0",

  danger: "#BE123C",
  dangerText: "#9F1239",
  dangerSoft: "#FFF1F2",
  dangerBorder: "#FECDD3",

  warning: "#B45309",
  warningText: "#92400E",
  warningSoft: "#FFFBEB",
  warningBorder: "#FDE68A",

  info: "#0369A1",
  infoText: "#075985",
  infoSoft: "#F0F9FF",
  infoBorder: "#BAE6FD",

  leave: "#6D28D9",
  leaveText: "#5B21B6",
  leaveSoft: "#F5F3FF",
  leaveBorder: "#DDD6FE",

  sundayBg: "#F1F5F9",
  sundayText: "#64748B",

  white: "#FFFFFF",
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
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
      shadowColor: "#0F172A",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
    },
    android: {
      elevation: 2,
    },
    default: {},
  }),
  elevated: Platform.select({
    ios: {
      shadowColor: "#0F172A",
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.08,
      shadowRadius: 16,
    },
    android: {
      elevation: 4,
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
