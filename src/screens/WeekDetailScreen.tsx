import React, { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../AppContext';
import { getWeekMeta, listLogsBetween, saveWeekComments } from '../db/repo';
import { exportWeekPdf, previewWeek, savePdfToFolder, sharePdf, weekFileName } from '../pdf/report';
import { Button, Card, Field, SectionTitle } from '../components/ui';
import { colors, dayTypeColor, font, spacing } from '../theme';
import { DAY_TYPE_LABEL, type DailyLogWithImages } from '../types';
import { addDays, formatShort, todayISO, weekRange } from '../utils/dates';

export default function WeekDetailScreen({ route }: any) {
  const weekNumber: number = route.params.weekNumber;
  const nav = useNavigation<any>();
  const { profile } = useApp();
  const [logs, setLogs] = useState<DailyLogWithImages[]>([]);
  const [comments, setComments] = useState('');
  const [exportedAt, setExportedAt] = useState<string | null>(null);
  const [includePhotos, setIncludePhotos] = useState(true);
  const [busy, setBusy] = useState<null | 'preview' | 'export'>(null);

  const wk = profile ? weekRange(profile.startDate, profile.durationMonths, weekNumber) : null;

  useFocusEffect(
    useCallback(() => {
      if (!wk) return;
      listLogsBetween(wk.monday, addDays(wk.monday, 6)).then(setLogs);
      getWeekMeta(weekNumber).then((m) => {
        setComments(m.supervisorComments);
        setExportedAt(m.exportedAt);
      });
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [weekNumber, profile?.startDate]),
  );

  if (!profile || !wk) return null;
  const opts = { includePhotos, supervisorComments: comments };
  const days = [...new Set([...wk.workdays, ...logs.map((l) => l.date)])].sort();
  const missing = wk.workdays.filter((d) => d <= todayISO() && !logs.some((l) => l.date === d));

  const preview = async () => {
    setBusy('preview');
    try {
      await saveWeekComments(weekNumber, comments);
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
      await saveWeekComments(weekNumber, comments);
      const uri = await exportWeekPdf(profile, weekNumber, opts);
      setExportedAt(new Date().toISOString());
      Alert.alert('PDF ready', weekFileName(profile, weekNumber), [
        { text: 'Share / Save…', onPress: () => sharePdf(uri).catch((e) => Alert.alert('Share failed', e.message)) },
        {
          text: 'Save to folder',
          onPress: async () => {
            try {
              const target = await savePdfToFolder(uri, weekFileName(profile, weekNumber));
              if (target) Alert.alert('Saved', 'The PDF was saved to the folder you picked.');
            } catch (e: any) {
              Alert.alert('Save failed', e?.message ?? 'Unknown error');
            }
          },
        },
        { text: 'Done', style: 'cancel' },
      ]);
    } catch (e: any) {
      Alert.alert('Export failed', e?.message ?? 'Unknown error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 60 }}>
      <Text style={font.h1}>Week {weekNumber}</Text>
      <Text style={[font.small, { marginBottom: spacing.lg }]}>{wk.label}</Text>

      {missing.length > 0 && (
        <Card style={{ borderColor: colors.warn, marginBottom: spacing.lg }}>
          <Text style={[font.body, { color: colors.warn, fontWeight: '700' }]}>{missing.length} day(s) not logged yet</Text>
          <Text style={font.small}>Tap a day below to add it before exporting.</Text>
        </Card>
      )}

      <SectionTitle>Days in this form</SectionTitle>
      {days.map((d) => {
        const log = logs.find((l) => l.date === d);
        return (
          <Pressable key={d} onPress={() => nav.navigate('LogEntry', { date: d })} style={{ marginBottom: spacing.sm }}>
            <Card style={{ padding: spacing.md }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={font.h2}>{formatShort(d)}</Text>
                <Text style={{ color: log ? dayTypeColor[log.dayType] : colors.textDim, fontWeight: '700' }}>
                  {log ? DAY_TYPE_LABEL[log.dayType] : 'Not logged'}
                </Text>
              </View>
              <Text numberOfLines={2} style={[font.small, { marginTop: 4 }]}>
                {log?.finalText || 'Tap to add this day'}
              </Text>
              {log && log.images.length > 0 && (
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6 }}>
                  <Ionicons name="images-outline" size={14} color={colors.accent} />
                  <Text style={[font.small, { marginLeft: 4 }]}>{log.images.length} photo(s)</Text>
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
          <Switch value={includePhotos} onValueChange={setIncludePhotos} trackColor={{ true: colors.primarySoft, false: colors.border }} />
        </View>
      </Card>
      <Field
        label="Supervisor comments (usually leave blank)"
        hint="Printed in the 'Supervisor comments for the week' box. Leave empty if your supervisor writes by hand."
        multiline
        value={comments}
        onChangeText={setComments}
      />

      <Button
        variant="ghost"
        title="Preview / Print"
        icon={<Ionicons name="eye-outline" size={18} color={colors.primarySoft} />}
        loading={busy === 'preview'}
        onPress={preview}
        style={{ marginBottom: spacing.md }}
      />
      <Button
        title="Export PDF"
        icon={<Ionicons name="download-outline" size={18} color={colors.text} />}
        loading={busy === 'export'}
        onPress={doExport}
      />
      {exportedAt && <Text style={[font.small, { marginTop: spacing.sm, textAlign: 'center' }]}>Last exported {new Date(exportedAt).toLocaleString()}</Text>}
    </ScrollView>
  );
}
