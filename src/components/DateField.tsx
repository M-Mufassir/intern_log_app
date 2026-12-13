import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { colors, font, radius, spacing } from '../theme';
import { formatFormDate, parseISO, toISO } from '../utils/dates';

/** Android date picker field. Value is an ISO string (YYYY-MM-DD). */
export function DateField({
  label,
  value,
  onChange,
  minimumDate,
  maximumDate,
}: {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  minimumDate?: string;
  maximumDate?: string;
}) {
  const open = () =>
    DateTimePickerAndroid.open({
      value: parseISO(value),
      mode: 'date',
      minimumDate: minimumDate ? parseISO(minimumDate) : undefined,
      maximumDate: maximumDate ? parseISO(maximumDate) : undefined,
      onChange: (e, d) => {
        if (e.type === 'set' && d) onChange(toISO(d));
      },
    });
  return (
    <View style={{ marginBottom: spacing.md }}>
      <Text style={styles.label}>{label}</Text>
      <Pressable onPress={open} style={styles.box}>
        <Ionicons name="calendar-outline" size={18} color={colors.accent} />
        <Text style={[font.body, { marginLeft: 10 }]}>{formatFormDate(value)}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.textDim, fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginBottom: 6, textTransform: 'uppercase' },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceAlt,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
});
