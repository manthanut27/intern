import type { TextStyle, ViewStyle } from 'react-native';

export const colors = {
  primary: '#059669',
  primaryDark: '#047857',
  primaryLight: '#e6f6ef',
  secondary: '#0d9488',
  tideCyan: '#2dd4bf',

  background: '#f1f7f4',
  surface: '#ffffff',
  surfaceMuted: '#f6fbf8',
  surfaceGlass: 'rgba(255, 255, 255, 0.85)',

  textPrimary: '#0f241d',
  textSecondary: '#4b6358',
  textMuted: '#4b6358',

  border: 'rgba(6, 78, 59, 0.1)',
  borderStrong: 'rgba(6, 78, 59, 0.18)',

  success: '#059669',
  successBg: '#ecfdf5',
  info: '#0f766e',
  infoBg: '#e6f7f5',
  warning: '#d97706',
  warningBg: '#fffbeb',
  error: '#e11d48',
  errorBg: '#fff1f2',
  neutral: '#334155',
  neutralBg: '#f1f5f9',

  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(15, 23, 42, 0.5)',
  disabled: '#E2E8F0',
  disabledText: '#94A3B8',
} as const;

export interface RoleTheme {
  canvas: string;
  accent: string;
  accentSoft: string;
  headerBg: string;
  headerBorder: string;
  eCardBg?: string;
}

export const ROLE_THEMES: Record<string, RoleTheme> = {
  HOSPITAL_DESK: {
    canvas: '#f1f8f5',
    accent: '#059669',
    accentSoft: '#e6f6ef',
    headerBg: '#09503d',
    headerBorder: '#34d399',
  },
  MEDICAL_OFFICER: {
    canvas: '#f0f8f7',
    accent: '#0d9488',
    accentSoft: '#e3f6f4',
    headerBg: '#0b5250',
    headerBorder: '#34d399',
  },
  CLAIMS_MANAGER: {
    canvas: '#eff7f2',
    accent: '#047857',
    accentSoft: '#e1f5eb',
    headerBg: '#074732',
    headerBorder: '#34d399',
  },
  MEMBER: {
    canvas: '#f2faf6',
    accent: '#10b981',
    accentSoft: '#e6faef',
    headerBg: '#0b694f',
    headerBorder: '#34d399',
    eCardBg: '#0f1f24',
  },
  ADMIN: {
    canvas: '#f3f7f2',
    accent: '#15803d',
    accentSoft: '#e8f5e9',
    headerBg: '#134a29',
    headerBorder: '#34d399',
  },
};

export const fontWeights = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const satisfies Record<string, TextStyle['fontWeight']>;

export const typography: Record<
  'display' | 'h1' | 'h2' | 'h3' | 'body' | 'bodySmall' | 'caption' | 'label',
  TextStyle
> = {
  display: {
    fontSize: 28,
    lineHeight: 36,
    fontWeight: fontWeights.bold,
    letterSpacing: -0.5,
    color: colors.textPrimary,
  },
  h1: {
    fontSize: 24,
    lineHeight: 32,
    fontWeight: fontWeights.bold,
    letterSpacing: -0.3,
    color: colors.textPrimary,
  },
  h2: {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: fontWeights.semibold,
    letterSpacing: -0.2,
    color: colors.textPrimary,
  },
  h3: {
    fontSize: 17,
    lineHeight: 24,
    fontWeight: fontWeights.semibold,
    color: colors.textPrimary,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: fontWeights.regular,
    color: colors.textPrimary,
  },
  bodySmall: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: fontWeights.regular,
    color: colors.textSecondary,
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: fontWeights.medium,
    color: colors.textMuted,
  },
  label: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: fontWeights.semibold,
    color: colors.textPrimary,
  },
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radii = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 20,
  full: 9999,
} as const;

export const shadows: Record<'none' | 'sm' | 'md' | 'lg', ViewStyle> = {
  none: {
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  sm: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  md: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 6,
    elevation: 3,
  },
  lg: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
  },
};

export const layout = {
  buttonHeight: 48,
  inputHeight: 48,
  minTouchTarget: 48,
  headerHeight: 56,
  tabBarHeight: 64,
} as const;

export const theme = {
  colors,
  fontWeights,
  typography,
  spacing,
  radii,
  shadows,
  layout,
} as const;

export type Theme = typeof theme;
export default theme;
