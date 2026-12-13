// Modern bright & colorful palette: crisp pure-white cards on a soft cool-gray canvas,
// vibrant SLIIT royal blue primary, energetic coral-orange CTA, and distinct colorful category accents.
export const colors = {
  bg: '#F2F5FA', // mixed white + soft cool gray canvas
  surface: '#FFFFFF', // crisp pure white cards & headers
  surfaceAlt: '#EEF2F7', // soft cool gray for inputs & subtle wells
  border: '#DCE3EE', // clean light slate border

  primary: '#1D4ED8', // rich royal blue
  primaryDeep: '#1E3A8A', // deep cobalt for hero gradients
  primarySoft: '#2563EB', // bright cobalt blue
  primaryTint: '#EFF6FF', // soft ice-blue tint
  primaryBorder: '#BFDBFE', // soft blue outline for secondary buttons

  accent: '#0284C7', // vibrant ocean sky blue
  accentTint: '#E0F2FE', // airy sky tint
  orange: '#F97316', // energetic SLIIT warm orange CTA
  orangeDeep: '#EA580C', // deeper orange gradient stop

  text: '#0F172A', // deep slate charcoal
  textDim: '#64748B', // crisp cool slate gray
  onPrimary: '#FFFFFF', // white text on colored buttons & hero cards
  onPrimarySoft: '#DBEAFE', // soft pale blue secondary text on blue hero cards

  success: '#059669', // fresh emerald green
  successTint: '#ECFDF5',
  warn: '#D97706', // rich warm amber
  warnTint: '#FFFBEB',
  warnBorder: '#FCD34D',
  danger: '#DC2626', // clean modern crimson
  dangerTint: '#FEF2F2',
  holiday: '#7C3AED', // vibrant royal violet (Poya / public holidays)
  holidayTint: '#F5F3FF',
  holidayBorder: '#C4B5FD',
  sick: '#E11D48', // vibrant rose
  exam: '#EA580C', // warm burnt orange
  other: '#475569', // neutral slate
  mutedBar: '#CBD5E1', // soft gray for unlogged bars/segments
};

export const radius = { sm: 8, md: 14, lg: 20, pill: 999 };
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export const shadow = {
  card: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  cta: {
    shadowColor: '#EA580C',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 5,
  },
};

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
  exam: colors.exam,
  other: colors.other,
};
