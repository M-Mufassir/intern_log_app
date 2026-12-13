import React, { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { colors, font, radius, spacing } from '../theme';
import { formatFormDate, parseISO, toISO } from '../utils/dates';
import { formatReminderTime } from '../utils/reminderSchedule';

/** Cross-platform date picker field (Android native dialog + iOS modal inline calendar). Value is ISO "YYYY-MM-DD". */
export function DateField({
  label,
  value,
  onChange,
  minimumDate,
  maximumDate,
  allowClear,
  onClear,
  placeholder = 'Select date',
}: {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  minimumDate?: string;
  maximumDate?: string;
  allowClear?: boolean;
  onClear?: () => void;
  placeholder?: string;
}) {
  const [iosOpen, setIosOpen] = useState(false);

  // Guard against minimumDate > maximumDate (which crashes Android DatePickerDialog with IllegalArgumentException)
  const safeMin = minimumDate && (!maximumDate || minimumDate <= maximumDate) ? parseISO(minimumDate) : undefined;
  const safeMax = maximumDate && (!minimumDate || minimumDate <= maximumDate) ? parseISO(maximumDate) : undefined;
  const current = value ? parseISO(value) : new Date();

  const open = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: current,
        mode: 'date',
        minimumDate: safeMin,
        maximumDate: safeMax,
        onChange: (e, d) => {
          if (e.type === 'set' && d) onChange(toISO(d));
        },
      });
    } else {
      setIosOpen(true);
    }
  };

  return (
    <View style={{ marginBottom: spacing.md }}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        <Pressable onPress={open} style={[styles.box, { flex: 1 }]}>
          <Ionicons name="calendar-outline" size={18} color={colors.accent} />
          <Text style={[font.body, { marginLeft: 10, color: value ? colors.text : colors.textDim }]}>
            {value ? formatFormDate(value) : placeholder}
          </Text>
        </Pressable>
        {allowClear && !!value && onClear && (
          <Pressable onPress={onClear} style={styles.clearBtn} hitSlop={8}>
            <Ionicons name="close-circle" size={20} color={colors.textDim} />
          </Pressable>
        )}
      </View>

      {Platform.OS !== 'android' && (
        <Modal visible={iosOpen} transparent animationType="fade" onRequestClose={() => setIosOpen(false)}>
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <DateTimePicker
                value={current}
                mode="date"
                display="inline"
                themeVariant="light"
                minimumDate={safeMin}
                maximumDate={safeMax}
                onChange={(_e, d) => {
                  if (d) onChange(toISO(d));
                }}
              />
              <Pressable onPress={() => setIosOpen(false)} style={styles.doneBtn}>
                <Text style={styles.doneText}>Done</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

/** Cross-platform time picker field (used for daily reminder time in Settings). */
export function TimeField({
  label,
  hour,
  minute,
  onChange,
  disabled,
}: {
  label: string;
  hour: number;
  minute: number;
  onChange: (hour: number, minute: number) => void;
  disabled?: boolean;
}) {
  const [iosOpen, setIosOpen] = useState(false);
  const current = new Date();
  current.setHours(hour, minute, 0, 0);

  const open = () => {
    if (disabled) return;
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: current,
        mode: 'time',
        is24Hour: false,
        onChange: (e, d) => {
          if (e.type === 'set' && d) onChange(d.getHours(), d.getMinutes());
        },
      });
    } else {
      setIosOpen(true);
    }
  };

  return (
    <View style={{ marginBottom: spacing.md, opacity: disabled ? 0.5 : 1 }}>
      <Text style={styles.label}>{label}</Text>
      <Pressable onPress={open} disabled={disabled} style={styles.box}>
        <Ionicons name="time-outline" size={18} color={colors.accent} />
        <Text style={[font.body, { marginLeft: 10 }]}>{formatReminderTime(hour, minute)}</Text>
      </Pressable>

      {Platform.OS !== 'android' && (
        <Modal visible={iosOpen} transparent animationType="fade" onRequestClose={() => setIosOpen(false)}>
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <DateTimePicker
                value={current}
                mode="time"
                display="spinner"
                themeVariant="light"
                onChange={(_e, d) => {
                  if (d) onChange(d.getHours(), d.getMinutes());
                }}
              />
              <Pressable onPress={() => setIosOpen(false)} style={styles.doneBtn}>
                <Text style={styles.doneText}>Done</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.textDim, fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginBottom: 6, textTransform: 'uppercase' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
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
  clearBtn: {
    padding: 8,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  doneBtn: {
    marginTop: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  doneText: { color: colors.onPrimary, fontWeight: '700', fontSize: 15 },
});
