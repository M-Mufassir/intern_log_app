import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../AppContext';
import { Button, Card, Chip, Field } from '../components/ui';
import { DateField } from '../components/DateField';
import { DeveloperFooter } from '../components/DeveloperFooter';
import { colors, font, spacing } from '../theme';
import { todayISO } from '../utils/dates';

/** First-launch setup (route "Onboarding"). Also reused from Settings as route "EditProfile". */
export default function OnboardingScreen({ route }: any) {
  const editing = route?.params?.edit === true || route?.name === 'EditProfile';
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

  const scheduleChanged = Boolean(
    editing && profile && (start !== profile.startDate || months !== profile.durationMonths),
  );

  const commitSave = async () => {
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
      if (editing && nav.canGoBack()) {
        nav.goBack();
      }
      // On first launch (!editing), AppContext sets profile -> App.tsx automatically switches to Dashboard root stack.
    } catch (e: any) {
      Alert.alert('Could not save profile', e?.message ?? 'Please check your details and try again.');
    } finally {
      setSaving(false);
    }
  };

  const save = async () => {
    if (!name.trim() || !studentId.trim() || !title.trim() || !spec.trim()) {
      Alert.alert('Missing details', 'Name, Student ID, Internship title and Specialisation are required.');
      return;
    }
    if (scheduleChanged) {
      Alert.alert(
        'Shift internship weeks?',
        'Changing the start date or length shifts which days belong to Week 1, Week 2, etc.\n\nYour daily logs and photos are stored by calendar date and will NOT be lost, but saved weekly comments, AI summaries, and export dates may line up with different weeks.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Update dates', style: 'destructive', onPress: commitSave },
        ],
      );
      return;
    }
    await commitSave();
  };

  return (
    <SafeAreaView
      edges={editing ? ['bottom', 'left', 'right'] : ['top', 'bottom', 'left', 'right']}
      style={{ flex: 1, backgroundColor: colors.bg }}
    >
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 36 }} keyboardShouldPersistTaps="handled">
          {!editing && (
            <LinearGradient
              colors={[colors.primaryDeep, colors.primarySoft, colors.accent]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{ borderRadius: 24, padding: spacing.xl, marginBottom: spacing.xl }}
            >
              <Text style={{ color: colors.onPrimarySoft, fontFamily: 'monospace', fontSize: 12 }}>{'> init intern_diary()'}</Text>
              <Text style={[font.h1, { color: colors.onPrimary, marginTop: 8 }]}>Welcome, intern.</Text>
              <Text style={[font.body, { color: colors.onPrimarySoft, marginTop: 6 }]}>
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
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: spacing.md }}>
            {[1, 2, 3, 4, 5, 6, 8, 9, 12].map((m) => (
              <Chip key={m} label={`${m} month${m > 1 ? 's' : ''}`} active={months === m} onPress={() => setMonths(m)} />
            ))}
          </View>

          {scheduleChanged && (
            <Card style={{ backgroundColor: colors.warnTint, borderColor: colors.warnBorder, marginBottom: spacing.lg }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <Ionicons name="warning-outline" size={18} color={colors.warn} />
                <Text style={[font.body, { color: colors.warn, fontWeight: '700' }]}>Week numbering will shift</Text>
              </View>
              <Text style={font.small}>
                Your existing daily logs stay attached to their calendar dates, but which week each day belongs to (and any saved weekly comments or AI summaries) will shift.
              </Text>
            </Card>
          )}

          <Button title={editing ? 'Save changes' : 'Start my diary'} onPress={save} loading={saving} />

          {!editing && <DeveloperFooter style={{ marginTop: spacing.lg }} />}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
