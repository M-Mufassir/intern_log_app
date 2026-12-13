// SLIIT-blue, "Computer Systems Engineering" look: deep navy surfaces, electric-blue primary,
// cyan "circuit" accent and the SLIIT orange for call-to-action highlights.
export const colors = {
  bg: '#070B24',
  surface: '#0F1538',
  surfaceAlt: '#171F4D',
  border: '#27316B',
  primary: '#3B4CCA', // SLIIT-like indigo blue
  primarySoft: '#5B6CFF',
  accent: '#22D3EE', // cyan circuit accent
  orange: '#FF9F1C', // SLIIT logo orange
  text: '#EEF1FF',
  textDim: '#9AA4D6',
  success: '#34D399',
  warn: '#FBBF24',
  danger: '#F87171',
  holiday: '#A78BFA',
  sick: '#FB7185',
};

export const radius = { sm: 8, md: 14, lg: 20, pill: 999 };
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export const font = {
  h1: { fontSize: 26, fontWeight: '800' as const, color: colors.text },
  h2: { fontSize: 18, fontWeight: '700' as const, color: colors.text },
  body: { fontSize: 15, color: colors.text },
  small: { fontSize: 12, color: colors.textDim },
  mono: { fontFamily: 'monospace' as const, fontSize: 12, color: colors.accent },
};

export const dayTypeColor: Record<string, string> = {
  work: colors.primarySoft,
  holiday: colors.holiday,
  leave: colors.warn,
  sick: colors.sick,
  exam: colors.orange,
  other: colors.textDim,
};
