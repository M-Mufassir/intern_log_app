import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Image, Platform, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useApp } from '../AppContext';
import { AiError, summariseWeek } from '../ai/aiClient';
import { isAiConfigured } from '../ai/settings';
import {
  getWeekMeta,
  listLogsBetween,
  saveWeekComments,
  saveWeekSignatureDate,
  saveWeekSummary,
  upsertLog,
} from '../db/repo';
import { exportWeekPdf, previewWeek, savePdfToFolder, sharePdf, weekFileName } from '../pdf/report';
import { Button, Card, Field, SectionTitle } from '../components/ui';
import { DateField } from '../components/DateField';
import { colors, dayTypeColor, font, radius, spacing } from '../theme';
import { DAY_TYPE_LABEL, DAY_TYPE_PRESET, type DailyLogWithImages } from '../types';
import { addDays, formatFormDate, formatShort, todayISO, weekRange } from '../utils/dates';
import { formatHolidayDiaryText, getSriLankanHoliday } from '../utils/holidays';
import { confidentialityWarnings, hashWeekLogs, offlineWeekSummary } from '../utils/text';

export default function WeekDetailScreen({ route }: any) {
  const weekNumber: number = route.params.weekNumber;
  const nav = useNavigation<any>();
  const { profile, ai, resyncReminders } = useApp();
  const [logs, setLogs] = useState<DailyLogWithImages[]>([]);
  const [comments, setComments] = useState('');
  const [exportedAt, setExportedAt] = useState<string | null>(null);
  const [aiSummary, setAiSummary] = useState('');
  const [summaryHash, setSummaryHash] = useState('');
  const [includePhotos, setIncludePhotos] = useState(true);
  const [includeSignature, setIncludeSignature] = useState(Boolean(profile?.useSignature && profile?.signatureUri));
  const [signatureDate, setSignatureDate] = useState('');
  const [busy, setBusy] = useState<null | 'preview' | 'export' | 'summary'>(null);

  useEffect(() => {
    if (!profile?.signatureUri) setIncludeSignature(false);
  }, [profile?.signatureUri]);

  const wk = useMemo(
    () => (profile ? weekRange(profile.startDate, profile.durationMonths, weekNumber) : null),
    [profile, weekNumber],
  );

  const loadWeek = useCallback(() => {
    if (!wk) return;
    listLogsBetween(wk.monday, addDays(wk.monday, 6)).then(setLogs);
    getWeekMeta(weekNumber).then((m) => {
      setComments(m.supervisorComments);
      setExportedAt(m.exportedAt);
      setAiSummary(m.aiSummary);
      setSummaryHash(m.summaryHash);
      setSignatureDate(m.signatureDate);
    });
  }, [wk, weekNumber]);

  useFocusEffect(
    useCallback(() => {
      loadWeek();
    }, [loadWeek]),
  );

  if (!profile || !wk) return null;

  const opts = {
    includePhotos,
    supervisorComments: comments,
    includeSignature: includeSignature && Boolean(profile.signatureUri),
    signatureDate: signatureDate ? formatFormDate(signatureDate) : '',
  };
  const days = [...new Set([...wk.workdays, ...logs.map((l) => l.date)])].sort();
  const missing = wk.workdays.filter((d) => d <= todayISO() && !logs.some((l) => l.date === d));

  const summaryEntries = logs
    .map((l) => ({ date: l.date, dayType: l.dayType, text: l.finalText.trim() || DAY_TYPE_PRESET[l.dayType] || '' }))
    .filter((e) => Boolean(e.text));
  const currentHash = hashWeekLogs(summaryEntries);
  const summaryStale = Boolean(aiSummary && summaryHash && summaryHash !== currentHash);
  const displaySummary = aiSummary || offlineWeekSummary(summaryEntries);

  const quickLogHoliday = async (dateISO: string) => {
    const hol = getSriLankanHoliday(dateISO);
    if (!hol) return;
    await upsertLog({
      date: dateISO,
      dayType: 'holiday',
      qWork: '',
      qProblems: '',
      qLearned: '',
      finalText: formatHolidayDiaryText(hol),
    });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    loadWeek();
    resyncReminders().catch(() => {});
  };

  const generateSummary = async () => {
    if (!isAiConfigured(ai)) {
      Alert.alert('AI helper is off', 'Add your free Gemini API key in Settings to generate AI weekly summaries.', [
        { text: 'Later', style: 'cancel' },
        { text: 'Open Settings', onPress: () => nav.navigate('Settings') },
      ]);
      return;
    }
    if (!summaryEntries.length) {
      Alert.alert('No entries yet', 'Log at least one day this week first.');
      return;
    }
    const warns = confidentialityWarnings(summaryEntries.map((e) => e.text).join('\n'));
    if (warns.length) {
      const ok = await new Promise<boolean>((resolve) =>
        Alert.alert(
          'Check before sending',
          `This week's entries seem to contain ${warns.join(', ')}. Send to the cloud AI anyway?`,
          [
            { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
            { text: 'Send anyway', style: 'destructive', onPress: () => resolve(true) },
          ],
        ),
      );
      if (!ok) return;
    }
    setBusy('summary');
    try {
      const text = await summariseWeek(ai, summaryEntries);
      await saveWeekSummary(weekNumber, text, currentHash);
      setAiSummary(text);
      setSummaryHash(currentHash);
    } catch (e) {
      Alert.alert('AI summary failed', e instanceof AiError ? e.message : 'Something went wrong.');
    } finally {
      setBusy(null);
    }
  };

  const persistMeta = async () => {
    await saveWeekComments(weekNumber, comments);
    await saveWeekSignatureDate(weekNumber, signatureDate);
  };

  const toggleSignature = (val: boolean) => {
    if (val && !profile.signatureUri) {
      Alert.alert(
        'No scanned signature saved',
        'Photograph or pick your supervisor’s signature in Settings first. Remember to confirm with your faculty whether scanned signatures are accepted.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open Settings', onPress: () => nav.navigate('Settings') },
        ],
      );
      return;
    }
    setIncludeSignature(val);
    if (val && !signatureDate) {
      const defaultDate = wk.friday <= todayISO() ? wk.friday : todayISO();
      setSignatureDate(defaultDate);
    }
  };

  const preview = async () => {
    setBusy('preview');
    try {
      await persistMeta();
      await previewWeek(profile, weekNumber, opts);
    } catch (e: any) {
      Alert.alert('Preview failed', e?.message ?? 'Unknown error');
    } finally {
      setBusy(null);
    }
  };

  const doExport = async () => {
    setBusy('export');
    try {
      await persistMeta();
      const uri = await exportWeekPdf(profile, weekNumber, opts);
      setExportedAt(new Date().toISOString());
      const buttons: any[] = [
        { text: 'Share / Save…', onPress: () => sharePdf(uri).catch((e) => Alert.alert('Share failed', e.message)) },
      ];
      if (Platform.OS === 'android') {
        buttons.push({
          text: 'Save to folder',
          onPress: async () => {
            try {
              const target = await savePdfToFolder(uri, weekFileName(profile, weekNumber));
              if (target) Alert.alert('Saved', 'The PDF was saved to the folder you picked.');
            } catch (e: any) {
              Alert.alert('Save failed', e?.message ?? 'Unknown error');
            }
          },
        });
      }
      buttons.push({ text: 'Done', style: 'cancel' });
      Alert.alert('PDF ready', weekFileName(profile, weekNumber), buttons);
    } catch (e: any) {
      Alert.alert('Export failed', e?.message ?? 'Unknown error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40 }}>
      <Text style={font.h1}>Week {weekNumber}</Text>
      <Text style={[font.small, { marginBottom: spacing.lg }]}>{wk.label}</Text>

      {missing.length > 0 && (
        <Card style={{ backgroundColor: colors.warnTint, borderColor: colors.warnBorder, marginBottom: spacing.lg }}>
          <Text style={[font.body, { color: colors.warn, fontWeight: '700' }]}>{missing.length} day(s) not logged yet</Text>
          <Text style={font.small}>Tap a day below to add it before exporting.</Text>
        </Card>
      )}

      {/* Week AI summary */}
      {summaryEntries.length > 0 && (
        <Card style={{ marginBottom: spacing.lg }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name={aiSummary ? 'sparkles' : 'document-text-outline'} size={16} color={colors.primary} />
              <Text style={[font.h2, { fontSize: 15 }]}>
                {aiSummary ? (summaryStale ? 'Week AI summary (outdated)' : 'Week AI summary') : 'Week summary preview'}
              </Text>
            </View>
          </View>
          <Text style={[font.body, { color: colors.text, fontSize: 14, lineHeight: 20, marginBottom: spacing.sm }]}>
            {displaySummary}
          </Text>
          <Button
            variant="ghost"
            title={aiSummary ? 'Refresh AI summary' : 'Generate AI summary'}
            icon={<Ionicons name="sparkles-outline" size={16} color={colors.primary} />}
            loading={busy === 'summary'}
            onPress={generateSummary}
          />
        </Card>
      )}

      <SectionTitle>Days in this form</SectionTitle>
      {days.map((d) => {
        const log = logs.find((l) => l.date === d);
        const hol = !log ? getSriLankanHoliday(d) : null;
        return (
          <Pressable key={d} onPress={() => nav.navigate('LogEntry', { date: d })} style={{ marginBottom: spacing.sm }}>
            <Card style={{ padding: spacing.md }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={font.h2}>{formatShort(d)}</Text>
                <Text style={{ color: log ? dayTypeColor[log.dayType] : colors.textDim, fontWeight: '700' }}>
                  {log ? DAY_TYPE_LABEL[log.dayType] : 'Not logged'}
                </Text>
              </View>
              <Text numberOfLines={2} style={[font.small, { marginTop: 4 }]}>
                {log ? (log.finalText.trim() || DAY_TYPE_PRESET[log.dayType] || '(No text)') : 'Tap to add this day'}
              </Text>
              {hol && (
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border }}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={{ color: colors.holiday, fontSize: 12, fontWeight: '700' }}>
                      {hol.isPoya ? 'Poya: ' : 'Holiday: '}
                      {hol.name}
                    </Text>
                  </View>
                  <Pressable
                    onPress={(e) => {
                      e.stopPropagation();
                      quickLogHoliday(d);
                    }}
                    style={{
                      backgroundColor: colors.holiday,
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: radius.pill,
                    }}
                  >
                    <Text style={{ color: colors.onPrimary, fontSize: 11, fontWeight: '800' }}>Log holiday</Text>
                  </Pressable>
                </View>
              )}
              {log && log.images.length > 0 && (
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6 }}>
                  <Ionicons name="images-outline" size={14} color={colors.accent} />
                  <Text style={[font.small, { marginLeft: 4 }]}>
                    {log.images.length} photo(s)
                    {log.images.some((i) => i.caption.trim()) ? ' · with captions' : ''}
                  </Text>
                </View>
              )}
            </Card>
          </Pressable>
        );
      })}

      <View style={{ height: spacing.lg }} />
      <SectionTitle>Export options</SectionTitle>
      <Card style={{ marginBottom: spacing.lg }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={font.body}>Include proof photos</Text>
          <Switch value={includePhotos} onValueChange={setIncludePhotos} trackColor={{ true: colors.primarySoft, false: colors.mutedBar }} thumbColor={colors.surface} />
        </View>

        <View style={{ height: 1, backgroundColor: colors.border, marginVertical: spacing.md }} />

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={font.body}>Place scanned signature in PDF</Text>
            <Text style={font.small}>Optional — confirm with your faculty first; leave OFF if original ink signature is required.</Text>
          </View>
          <Switch value={includeSignature} onValueChange={toggleSignature} trackColor={{ true: colors.primarySoft, false: colors.mutedBar }} thumbColor={colors.surface} />
        </View>

        {includeSignature && Boolean(profile.signatureUri) && (
          <View style={{ marginTop: spacing.md }}>
            <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, padding: 6, height: 54, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm }}>
              <Image source={{ uri: profile.signatureUri }} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
            </View>
            <DateField
              label="Signature date (optional)"
              value={signatureDate}
              onChange={(d) => {
                setSignatureDate(d);
                saveWeekSignatureDate(weekNumber, d).catch(() => {});
              }}
              allowClear
              onClear={() => {
                setSignatureDate('');
                saveWeekSignatureDate(weekNumber, '').catch(() => {});
              }}
              placeholder="Leave blank"
            />
          </View>
        )}
      </Card>

      <Field
        label="Supervisor comments (usually leave blank)"
        hint="Printed in the 'Supervisor comments for the week' box. Leave empty if your supervisor writes by hand."
        multiline
        value={comments}
        onChangeText={setComments}
        onBlur={() => saveWeekComments(weekNumber, comments).catch(() => {})}
      />

      <Button
        variant="ghost"
        title="Preview / Print"
        icon={<Ionicons name="eye-outline" size={18} color={colors.primary} />}
        loading={busy === 'preview'}
        onPress={preview}
        style={{ marginBottom: spacing.md }}
      />
      <Button
        title="Export PDF"
        icon={<Ionicons name="download-outline" size={18} color={colors.onPrimary} />}
        loading={busy === 'export'}
        onPress={doExport}
      />
      {exportedAt && <Text style={[font.small, { marginTop: spacing.sm, textAlign: 'center' }]}>Last exported {new Date(exportedAt).toLocaleString()}</Text>}
      </ScrollView>
    </SafeAreaView>
  );
}
