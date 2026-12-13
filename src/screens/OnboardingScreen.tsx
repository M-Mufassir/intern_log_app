import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useApp } from '../AppContext';
import { Button, Chip, Field } from '../components/ui';
import { DateField } from '../components/DateField';
import { colors, font, spacing } from '../theme';
import { todayISO } from '../utils/dates';

/** First-launch setup. Also reused from Settings to edit the profile. */
export default function OnboardingScreen({ route }: any) {
  const editing = route?.params?.edit === true;
  const nav = useNavigation<any>();
  const { profile, updateProfile } = useApp();

  const [name, setName] = useState(profile?.name ?? '');
  const [studentId, setStudentId] = useState(profile?.studentId ?? '');
  const [title, setTitle] = useState(profile?.internshipTitle ?? '');
  const [spec, setSpec] = useState(profile?.specialisation ?? '');
  const [supervisor, setSupervisor] = useState(profile?.supervisorName ?? '');
  const [start, setStart] = useState(profile?.startDate ?? todayISO());
  const [months, setMonths] = useState(profile?.durationMonths ?? 6);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!name.trim() || !studentId.trim() || !title.trim() || !spec.trim()) {
      Alert.alert('Missing details', 'Name, Student ID, Internship title and Specialisation are required.');
      return;
    }
    setSaving(true);
    try {
      await updateProfile({
        name: name.trim(),
        studentId: studentId.trim().toUpperCase(),
        internshipTitle: title.trim(),
        specialisation: spec.trim(),
        supervisorName: supervisor.trim(),
        startDate: start,
        durationMonths: months,
      });
      if (editing) nav.goBack();
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        {!editing && (
          <LinearGradient colors={[colors.primary, colors.bg]} style={{ borderRadius: 24, padding: spacing.xl, marginBottom: spacing.xl }}>
            <Text style={{ color: colors.accent, fontFamily: 'monospace', fontSize: 12 }}>{'> init intern_diary()'}</Text>
            <Text style={[font.h1, { marginTop: 8 }]}>Welcome, intern.</Text>
            <Text style={[font.body, { color: colors.textDim, marginTop: 6 }]}>
              Tell me about your internship once. Everything stays on this phone and fills Form I-3A automatically.
            </Text>
          </LinearGradient>
        )}

        <Field label="Intern's name" value={name} onChangeText={setName} placeholder="As printed on the form" autoCapitalize="words" />
        <Field label="Student ID" value={studentId} onChangeText={setStudentId} placeholder="IT23XXXXXX" autoCapitalize="characters" />
        <Field label="Internship title" value={title} onChangeText={setTitle} placeholder="e.g. Software Engineering Intern" />
        <Field label="Specialisation" value={spec} onChangeText={setSpec} placeholder="e.g. Computer Systems Engineering" />
        <Field label="Supervisor name" value={supervisor} onChangeText={setSupervisor} placeholder="Optional - can be left blank" autoCapitalize="words" />

        <DateField label="Internship start date" value={start} onChange={setStart} />

        <Text style={{ color: colors.textDim, fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginBottom: 8, textTransform: 'uppercase' }}>
          Internship length
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: spacing.lg }}>
          {[1, 2, 3, 4, 5, 6, 8, 9, 12].map((m) => (
            <Chip key={m} label={`${m} month${m > 1 ? 's' : ''}`} active={months === m} onPress={() => setMonths(m)} />
          ))}
        </View>

        <Button title={editing ? 'Save changes' : 'Start my diary'} onPress={save} loading={saving} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
