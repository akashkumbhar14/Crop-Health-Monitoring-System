export const COLORS = {
  primary: '#166534', primaryLight: '#237547', primaryMid: '#176840',
  primarySoft: '#35815A', accent: '#94CD60', accentLight: '#D8F1BF',
  background: '#F5F7F5', backgroundWhite: '#FFFFFF', backgroundCard: '#FFFFFF',
  surface: '#E4F3E9', textPrimary: '#15251A', textSecondary: '#42584B',
  textMuted: '#5E7065', textWhite: '#FFFFFF', border: '#D6E1DA',
  borderLight: '#E1E9E3', error: '#B42318', errorLight: '#FEECE9',
  warning: '#955000', warningLight: '#FFF4D4', success: '#166534',
  successLight: '#E4F3E9', shadow: '#000000', overlay: 'rgba(8,24,17,0.38)',
}

export const DARK = {
  ...COLORS,
  primary: '#86EFAC', primaryLight: '#A6F0B8', primaryMid: '#8FE6AB',
  background: '#0B1410', backgroundWhite: '#14231B', backgroundCard: '#14231B',
  surface: '#203D2C', textPrimary: '#F0FDF4', textSecondary: '#CAE0D1',
  textMuted: '#A1B5A8', border: '#375442', borderLight: '#293F32',
  error: '#FFAFA8', errorLight: '#482621', warning: '#FFD482',
  warningLight: '#42331C', success: '#86EFAC', successLight: '#203D2C',
  overlay: 'rgba(0,0,0,0.62)',
}

export const SPACE = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 }
export const TYPE = {
  title: { fontSize: 24, lineHeight: 34, fontWeight: '700' },
  heading: { fontSize: 18, lineHeight: 27, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 23 },
  label: { fontSize: 14, lineHeight: 21, fontWeight: '600' },
  caption: { fontSize: 12, lineHeight: 18 },
}

export const FONTS = {
  regular: '400',
  medium: '500',
  semiBold: '600',
  bold: '700',
  extraBold: '800',
}

export const SIZES = {
  xs: 10, sm: 12, md: 14, base: 16, lg: 18, xl: 20, xxl: 24, xxxl: 28, huge: 32,
}

export const RADIUS = {
  xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, round: 50,
}

export const SHADOWS = {
  small: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 4, elevation: 2 },
  medium: { shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.12, shadowRadius: 8, elevation: 4 },
  large: { shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.16, shadowRadius: 16, elevation: 8 },
}
