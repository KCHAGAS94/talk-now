export const colors = {
  bg: '#0B0F17',
  surface: '#141A26',
  surfaceAlt: '#1C2433',
  border: '#263044',
  text: '#F2F5FA',
  textMuted: '#9AA6BC',
  textFaint: '#647089',
  primary: '#4F8CFF',
  primaryDim: '#1E3A6E',
  accent: '#B388FF',
  success: '#34D399',
  successDim: '#0F3D2E',
  danger: '#F87171',
  dangerDim: '#4A1D1D',
  warning: '#FBBF24',
  warningDim: '#4A3A0F',
};

export const radius = { sm: 8, md: 12, lg: 18, pill: 999 };
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };

export const inputStyle = {
  backgroundColor: colors.surface,
  color: colors.text,
  borderRadius: radius.md,
  borderWidth: 1,
  borderColor: colors.border,
  paddingHorizontal: spacing.md,
  paddingVertical: 12,
  fontSize: 16,
} as const;
