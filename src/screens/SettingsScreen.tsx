import React, { useState } from 'react';
import { Alert, Image, Linking, Platform, ScrollView, Switch, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../AppContext';
import { composeEntry, AiError } from '../ai/aiClient';
import { DEFAULT_AI_SETTINGS, type AiProvider } from '../ai/settings';
import { Button, Card, Chip, Field, SectionTitle } from '../components/ui';
import { TimeField } from '../components/DateField';
import { DeveloperFooter } from '../components/DeveloperFooter';
import { colors, font, radius, spacing } from '../theme';
import {
  applyParsedBackup,
  createFullBackupZip,
  pickAndParseBackup,
  saveBackupZipToFolder,
  shareBackupZip,
} from '../utils/backup';
import { deleteImageFile, pickSignatureImage } from '../utils/images';
import { requestReminderPermissions } from '../utils/reminders';
import { formatReminderTime } from '../utils/reminderSchedule';

export default function SettingsScreen() {
  const nav = useNavigation<any>();
  const { profile, ai, updateAi, reminders, updateReminders, updateSignature, reloadFromDb } = useApp();
  const [provider, setProvider] = useState<AiProvider>(ai.provider);
  const [apiKey, setApiKey] = useState(ai.apiKey);
  const [model, setModel] = useState(ai.model);
  const [proxyUrl, setProxyUrl] = useState(ai.proxyUrl);
  const [testing, setTesting] = useState(false);
  const [scheduledCount, setScheduledCount] = useState<number | null>(null);
  const [busyBackup, setBusyBackup] = useState<null | 'export' | 'restore'>(null);

  const draft = {
    provider,
    apiKey: apiKey.trim(),
    model: model.trim() || DEFAULT_AI_SETTINGS.model,
    proxyUrl: proxyUrl.trim(),
  };

  const saveAi = async () => {
    await updateAi(draft);
    Alert.alert('Saved', 'AI settings saved on this phone.');
  };

  const test = async () => {
    setTesting(true);
    try {
      await updateAi(draft);
      const res = await composeEntry(draft, { date: '2026-01-01', qWork: 'went to office, attend meeting', qProblems: '', qLearned: '' });
      Alert.alert('AI works', res.text);
    } catch (e) {
      Alert.alert('AI test failed', e instanceof AiError ? e.message : 'Unknown error');
    } finally {
      setTesting(false);
    }
  };

  // ---------- Daily reminders ----------
  const toggleReminders = async (enabled: boolean) => {
    if (enabled) {
      const granted = await requestReminderPermissions();
      if (!granted) {
        Alert.alert(
          'Notifications blocked',
          'Allow notifications for Intern Diary in your phone settings to receive daily 5 pm reminders.',
        );
        return;
      }
    }
    const count = await updateReminders({ ...reminders, enabled });
    setScheduledCount(enabled ? count : 0);
  };

  const changeReminderTime = async (hour: number, minute: number) => {
    const count = await updateReminders({ ...reminders, hour, minute });
    if (reminders.enabled) setScheduledCount(count);
  };

  const toggleSkipHolidays = async (skipHolidays: boolean) => {
    const count = await updateReminders({ ...reminders, skipHolidays });
    if (reminders.enabled) setScheduledCount(count);
  };

  // ---------- Scanned supervisor signature (optional) ----------
  const captureSignature = () => {
    const pick = async (src: 'camera' | 'gallery') => {
      try {
        const uri = await pickSignatureImage(src);
        if (!uri) return;
        const old = profile?.signatureUri ?? '';
        await updateSignature(uri, profile?.useSignature ?? false);
        if (old && old !== uri) await deleteImageFile(old);
        Alert.alert(
          'Signature saved',
          'You can opt in to place this signature on individual weekly PDFs (or turn on default below). Confirm with your faculty first.',
        );
      } catch (e: any) {
        Alert.alert('Signature', e?.message ?? 'Could not save signature image.');
      }
    };
    Alert.alert(
      'Scanned supervisor signature',
      'Have your supervisor sign on plain white paper, then frame tightly around the signature.',
      [
        { text: 'Camera', onPress: () => pick('camera') },
        { text: 'Gallery', onPress: () => pick('gallery') },
        { text: 'Cancel', style: 'cancel' },
      ],
    );
  };

  const removeSignature = () => {
    Alert.alert('Remove saved signature?', 'The signature image will be deleted from this phone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          const old = profile?.signatureUri ?? '';
          await updateSignature('', false);
          if (old) await deleteImageFile(old);
        },
      },
    ]);
  };

  // ---------- Full ZIP backup & restore ----------
  const exportZipBackup = async () => {
    setBusyBackup('export');
    try {
      const res = await createFullBackupZip();
      const buttons: any[] = [
        { text: 'Share / Save to Drive…', onPress: () => shareBackupZip(res.uri).catch((e) => Alert.alert('Share failed', e.message)) },
      ];
      if (Platform.OS === 'android') {
        buttons.push({
          text: 'Save to folder',
          onPress: async () => {
            try {
              const saved = await saveBackupZipToFolder(res.uri, res.fileName);
              if (saved) Alert.alert('Saved', 'The full backup ZIP was saved to the folder you picked.');
            } catch (e: any) {
              Alert.alert('Save failed', e?.message ?? 'Unknown error');
            }
          },
        });
      }
      buttons.push({ text: 'Done', style: 'cancel' });
      Alert.alert('Backup ZIP ready', `${res.fileName}\nIncludes ${res.logCount} log(s) and ${res.photoCount} photo(s).`, buttons);
    } catch (e: any) {
      Alert.alert('Backup failed', e?.message ?? 'Could not create backup ZIP.');
    } finally {
      setBusyBackup(null);
    }
  };

  const restoreBackup = async () => {
    setBusyBackup('restore');
    try {
      const parsed = await pickAndParseBackup();
      if (!parsed) return;
      const who = parsed.profile ? `${parsed.profile.name} (${parsed.profile.studentId})` : 'No profile';
      const detail =
        `Found: ${who}\n` +
        `Logs: ${parsed.logs.length}\n` +
        `Photos: ${parsed.photoCount}` +
        (parsed.hasSignature ? '\nIncludes scanned signature' : '') +
        (parsed.format === 'json-v1' ? '\n(Legacy text-only JSON backup — no photos)' : '') +
        '\n\nRestoring will replace all current diary data on this phone.';

      Alert.alert('Restore this backup?', detail, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore now',
          style: 'destructive',
          onPress: async () => {
            setBusyBackup('restore');
            try {
              const out = await applyParsedBackup(parsed);
              await reloadFromDb();
              Alert.alert(
                'Restore complete',
                `Restored ${out.restoredLogs} log(s) and ${out.restoredPhotos} photo(s).`,
              );
            } catch (err: any) {
              Alert.alert('Restore failed', err?.message ?? 'Could not restore backup.');
            } finally {
              setBusyBackup(null);
            }
          },
        },
      ]);
    } catch (e: any) {
      Alert.alert('Invalid backup file', e?.message ?? 'Could not read the selected file.');
    } finally {
      setBusyBackup(null);
    }
  };

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40 }}>
        <SectionTitle>Profile</SectionTitle>
        <Card style={{ marginBottom: spacing.xl }}>
          <Text style={font.h2}>{profile?.name}</Text>
          <Text style={font.small}>
            {profile?.studentId} · {profile?.internshipTitle}
          </Text>
          <Button variant="ghost" title="Edit profile / internship dates" onPress={() => nav.navigate('EditProfile', { edit: true })} style={{ marginTop: spacing.md }} />
        </Card>

      <SectionTitle>Daily reminder</SectionTitle>
      <Card style={{ marginBottom: spacing.xl }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md }}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={font.body}>Remind me if today isn&apos;t logged</Text>
            <Text style={font.small}>
              Sends a local notification on workdays at {formatReminderTime(reminders.hour, reminders.minute)}. Cancelled automatically once you log today.
            </Text>
          </View>
          <Switch value={reminders.enabled} onValueChange={toggleReminders} trackColor={{ true: colors.primarySoft, false: colors.mutedBar }} thumbColor={colors.surface} />
        </View>

        <TimeField
          label="Reminder time"
          hour={reminders.hour}
          minute={reminders.minute}
          onChange={changeReminderTime}
          disabled={!reminders.enabled}
        />

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', opacity: reminders.enabled ? 1 : 0.5 }}>
          <Text style={[font.body, { fontSize: 14 }]}>Skip Sri Lankan public &amp; Poya holidays</Text>
          <Switch
            value={reminders.skipHolidays}
            disabled={!reminders.enabled}
            onValueChange={toggleSkipHolidays}
            trackColor={{ true: colors.primarySoft, false: colors.mutedBar }}
            thumbColor={colors.surface}
          />
        </View>

        {reminders.enabled && scheduledCount !== null && (
          <Text style={[font.small, { color: colors.accent, marginTop: spacing.sm }]}>
            {scheduledCount > 0
              ? `Next ${scheduledCount} unlogged workday reminder(s) scheduled.`
              : 'All upcoming workdays in range are already logged or outside the internship period.'}
          </Text>
        )}
      </Card>

      <SectionTitle>Supervisor signature (optional)</SectionTitle>
      <Card style={{ marginBottom: spacing.xl }}>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: spacing.sm, backgroundColor: colors.warnTint, borderWidth: 1, borderColor: colors.warnBorder, borderRadius: radius.sm, padding: spacing.sm }}>
          <Ionicons name="information-circle-outline" size={18} color={colors.warn} style={{ marginTop: 1 }} />
          <Text style={[font.small, { color: colors.warn, flex: 1 }]}>
            Optional: confirm with SLIIT Faculty of Computing whether a photographed signature is accepted. Some faculties require an original wet signature on each printout.
          </Text>
        </View>

        {profile?.signatureUri ? (
          <>
            <View
              style={{
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: radius.md,
                padding: 8,
                height: 64,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: spacing.md,
              }}
            >
              <Image source={{ uri: profile.signatureUri }} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md }}>
              <Text style={[font.body, { fontSize: 14 }]}>Enable by default on weekly PDFs</Text>
              <Switch
                value={Boolean(profile.useSignature)}
                onValueChange={(v) => updateSignature(profile.signatureUri ?? '', v)}
                trackColor={{ true: colors.primarySoft, false: colors.mutedBar }}
                thumbColor={colors.surface}
              />
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button style={{ flex: 1 }} variant="ghost" title="Replace photo" onPress={captureSignature} />
              <Button style={{ flex: 1 }} variant="danger" title="Remove" onPress={removeSignature} />
            </View>
          </>
        ) : (
          <Button
            variant="ghost"
            title="Photograph / pick supervisor signature"
            icon={<Ionicons name="create-outline" size={18} color={colors.primary} />}
            onPress={captureSignature}
          />
        )}
      </Card>

      <SectionTitle>AI helper (free)</SectionTitle>
      <Card style={{ marginBottom: spacing.xl }}>
        <Text style={[font.small, { marginBottom: spacing.md }]}>
          Uses Google Gemini&apos;s free tier with YOUR OWN key, so every intern has their own free quota. Create a key at aistudio.google.com/apikey (no credit card). The key is stored encrypted on this phone.
        </Text>
        <View style={{ flexDirection: 'row', marginBottom: spacing.sm }}>
          <Chip label="Gemini key" active={provider === 'gemini'} onPress={() => setProvider('gemini')} />
          <Chip label="Proxy URL" active={provider === 'proxy'} onPress={() => setProvider('proxy')} />
        </View>
        {provider === 'gemini' ? (
          <>
            <Field label="Gemini API key" value={apiKey} onChangeText={setApiKey} secureTextEntry autoCapitalize="none" autoCorrect={false} placeholder="AIza..." />
            <Field label="Model" value={model} onChangeText={setModel} autoCapitalize="none" hint="Default gemini-flash-latest. Change only if Google retires it." />
          </>
        ) : (
          <Field label="Proxy URL" value={proxyUrl} onChangeText={setProxyUrl} autoCapitalize="none" placeholder="https://your-worker.workers.dev" />
        )}
        <Button title="Save AI settings" onPress={saveAi} />
        <Button variant="ghost" title="Test AI" loading={testing} onPress={test} style={{ marginTop: spacing.sm }} />
        <Button variant="ghost" title="Get a free key" onPress={() => Linking.openURL('https://aistudio.google.com/apikey')} style={{ marginTop: spacing.sm }} />
        <Text style={[font.small, { marginTop: spacing.md, color: colors.warn }]}>
          Privacy: the free Gemini tier may use prompts to improve Google products. Never type customer names, IP addresses, passwords or other confidential company data into the AI helper.
        </Text>
      </Card>

      <SectionTitle>Backup &amp; restore (.zip)</SectionTitle>
      <Card>
        <Text style={[font.small, { marginBottom: spacing.md }]}>
          Exports your entire diary (profile, logs, weekly summaries, proof photos, and optional signature) into one ZIP file you can keep on Google Drive or another phone. Restore supports both full .zip backups and older .json text backups.
        </Text>
        <Button
          title="Export full backup (.zip)"
          icon={<Ionicons name="cloud-upload-outline" size={18} color={colors.onPrimary} />}
          loading={busyBackup === 'export'}
          disabled={busyBackup === 'restore'}
          onPress={exportZipBackup}
        />
        <Button
          variant="ghost"
          title="Restore from backup (.zip / .json)"
          icon={<Ionicons name="cloud-download-outline" size={18} color={colors.primary} />}
          loading={busyBackup === 'restore'}
          disabled={busyBackup === 'export'}
          onPress={restoreBackup}
          style={{ marginTop: spacing.sm }}
        />
      </Card>

      <DeveloperFooter style={{ marginTop: spacing.lg }} />
      </ScrollView>
    </SafeAreaView>
  );
}
