import React, { useState } from 'react';
import { Alert, Linking, ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useApp } from '../AppContext';
import { composeEntry, AiError } from '../ai/aiClient';
import { DEFAULT_AI_SETTINGS, type AiProvider } from '../ai/settings';
import { listAllLogs } from '../db/repo';
import { Button, Card, Chip, Field, SectionTitle } from '../components/ui';
import { colors, font, spacing } from '../theme';

export default function SettingsScreen() {
  const nav = useNavigation<any>();
  const { profile, ai, updateAi } = useApp();
  const [provider, setProvider] = useState<AiProvider>(ai.provider);
  const [apiKey, setApiKey] = useState(ai.apiKey);
  const [model, setModel] = useState(ai.model);
  const [proxyUrl, setProxyUrl] = useState(ai.proxyUrl);
  const [testing, setTesting] = useState(false);

  const draft = { provider, apiKey: apiKey.trim(), model: model.trim() || DEFAULT_AI_SETTINGS.model, proxyUrl: proxyUrl.trim() };

  const saveAi = async () => {
    await updateAi(draft);
    Alert.alert('Saved', 'AI settings saved on this phone.');
  };

  const test = async () => {
    setTesting(true);
    try {
      await updateAi(draft);
      const res = await composeEntry(draft, { date: '2026-01-01', qWork: 'went to office, attend meeting', qProblems: '', qLearned: '' });
      Alert.alert('AI works ✅', res.text);
    } catch (e) {
      Alert.alert('AI test failed', e instanceof AiError ? e.message : 'Unknown error');
    } finally {
      setTesting(false);
    }
  };

  const backup = async () => {
    const logs = await listAllLogs();
    const payload = JSON.stringify({ exportedAt: new Date().toISOString(), profile, logs }, null, 2);
    const path = `${FileSystem.cacheDirectory}intern-diary-backup.json`;
    await FileSystem.writeAsStringAsync(path, payload);
    if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(path, { mimeType: 'application/json', dialogTitle: 'Save diary backup' });
  };

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 60 }}>
      <SectionTitle>Profile</SectionTitle>
      <Card style={{ marginBottom: spacing.xl }}>
        <Text style={font.h2}>{profile?.name}</Text>
        <Text style={font.small}>{profile?.studentId} · {profile?.internshipTitle}</Text>
        <Button variant="ghost" title="Edit profile / internship dates" onPress={() => nav.navigate('Onboarding', { edit: true })} style={{ marginTop: spacing.md }} />
      </Card>

      <SectionTitle>AI helper (free)</SectionTitle>
      <Card style={{ marginBottom: spacing.xl }}>
        <Text style={[font.small, { marginBottom: spacing.md }]}>
          Uses Google Gemini's free tier with YOUR OWN key, so every intern has their own free quota. Create a key at aistudio.google.com/apikey (no credit card). The key is stored encrypted on this phone.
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

      <SectionTitle>Backup</SectionTitle>
      <Card>
        <Text style={[font.small, { marginBottom: spacing.md }]}>
          Saves your profile and log text as a JSON file you can keep on Drive. Photos stay on the phone - export weekly PDFs to keep them safe too.
        </Text>
        <Button variant="ghost" title="Export text backup" onPress={backup} />
      </Card>
    </ScrollView>
  );
}
