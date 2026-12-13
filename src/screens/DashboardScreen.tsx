import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { useApp } from '../AppContext';
import { AiError, summariseWeek } from '../ai/aiClient';
import { isAiConfigured } from '../ai/settings';
import { listAllLogs, listAllWeekMeta, saveWeekSummary, upsertLog } from '../db/repo';
import { exportFourWeekBundleZip, saveFileToFolder, shareZip } from '../pdf/report';
import { Button, Card, Chip, SectionTitle } from '../components/ui';
import { DeveloperFooter } from '../components/DeveloperFooter';
import LogFlowChart from '../components/LogFlowChart';
import { colors, dayTypeColor, font, radius, spacing } from '../theme';
import { DAY_TYPE_PRESET, type DailyLog, type WeekMeta } from '../types';
import {
  addDays,
  formatShort,
  fourWeekBundles,
  internshipEnd,
  isWeekend,
  missedWorkdays,
  todayISO,
  totalWeeks,
  weekNumberFor,
  weekRange,
} from '../utils/dates';
import { formatHolidayDiaryText, getSriLankanHoliday } from '../utils/holidays';
import { confidentialityWarnings, hashWeekLogs, offlineWeekSummary } from '../utils/text';

export default function DashboardScreen() {
  const nav = useNavigation<any>();
  const { profile, ai, resyncReminders } = useApp();
  const [logs, setLogs] = useState<DailyLog[]>([]);
  const [weekMetaList, setWeekMetaList] = useState<WeekMeta[]>([]);
  const [tab, setTab] = useState<'weeks' | 'bundles'>('weeks');
  const [summarisingWeek, setSummarisingWeek] = useState<number | null>(null);
  const [bundlePhotos, setBundlePhotos] = useState(true);
  const [bundleSignature, setBundleSignature] = useState(false);
  const [bundleBusy, setBundleBusy] = useState<{ setNumber: number; label: string } | null>(null);
  const today = todayISO();

  const reload = useCallback(() => {
    Promise.all([listAllLogs(), listAllWeekMeta()]).then(([l, wm]) => {
      setLogs(l);
      setWeekMetaList(wm);
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
      setBundleSignature(Boolean(profile?.useSignature && profile?.signatureUri));
    }, [reload, profile?.useSignature, profile?.signatureUri]),
  );

  const stats = useMemo(() => {
    if (!profile) return null;
    const end = internshipEnd(profile.startDate, profile.durationMonths);
    const byDate = new Map(logs.map((l) => [l.date, l]));
    const metaByWeek = new Map(weekMetaList.map((m) => [m.weekNumber, m]));
    const last = today < end ? today : end;
    let elapsed = 0;
    let logged = 0;
    for (let d = profile.startDate; d <= last; d = addDays(d, 1)) {
      if (isWeekend(d)) continue;
      elapsed++;
      if (byDate.has(d)) logged++;
    }
    // streak = consecutive logged working days ending at the latest working day up to today
    let streak = 0;
    let d = last;
    while (d >= profile.startDate && isWeekend(d)) d = addDays(d, -1);
    if (d === today && !byDate.has(d)) d = addDays(d, -1); // today not logged yet - don't break the streak
    for (; d >= profile.startDate; d = addDays(d, -1)) {
      if (isWeekend(d)) continue;
      if (byDate.has(d)) streak++;
      else break;
    }
    const weeks = totalWeeks(profile.startDate, profile.durationMonths);
    const currentWeek = Math.min(Math.max(weekNumberFor(profile.startDate, today), 1), weeks);
    const loggedSet = new Set(byDate.keys());
    const missed = missedWorkdays(profile.startDate, profile.durationMonths, today, loggedSet, false);
    const bundles = fourWeekBundles(profile.startDate, profile.durationMonths);
    return { end, byDate, metaByWeek, elapsed, logged, streak, weeks, currentWeek, missed, bundles };
  }, [profile, logs, weekMetaList, today]);

  if (!profile || !stats) return null;

  const todayLogged = stats.byDate.has(today);
  const started = today >= profile.startDate;
  const first = profile.name.split(' ')[0];
  const weekList = Array.from({ length: stats.currentWeek }, (_, i) => stats.currentWeek - i);
  const visibleBundles = stats.bundles.filter((b) => b.startWeek <= stats.currentWeek).reverse();
  const pct = stats.elapsed ? Math.round((stats.logged / stats.elapsed) * 100) : 0;

  const quickLogHoliday = async (dateISO: string) => {
    const holiday = getSriLankanHoliday(dateISO);
    if (!holiday) return;
    await upsertLog({
      date: dateISO,
      dayType: 'holiday',
      qWork: '',
      qProblems: '',
      qLearned: '',
      finalText: formatHolidayDiaryText(holiday),
    });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    reload();
    resyncReminders().catch(() => {});
  };

  const runWeekSummary = async (weekNumber: number) => {
    if (!isAiConfigured(ai)) {
      Alert.alert('AI helper is off', 'Add your free Gemini API key in Settings to generate AI weekly summaries.', [
        { text: 'Later', style: 'cancel' },
        { text: 'Open Settings', onPress: () => nav.navigate('Settings') },
      ]);
      return;
    }
    const wk = weekRange(profile.startDate, profile.durationMonths, weekNumber);
    const entries: { date: string; text: string }[] = [];
    for (let i = 0; i < 7; i++) {
      const date = addDays(wk.monday, i);
      const log = stats.byDate.get(date);
      if (!log) continue;
      const text = log.finalText.trim() || DAY_TYPE_PRESET[log.dayType] || '';
      if (text) entries.push({ date, text });
    }
    if (!entries.length) {
      Alert.alert('No entries yet', 'Log at least one day in this week first.');
      return;
    }

    const joined = entries.map((e) => e.text).join('\n');
    const warns = confidentialityWarnings(joined);
    if (warns.length) {
      const proceed = await new Promise<boolean>((resolve) =>
        Alert.alert(
          'Check before sending',
          `Week ${weekNumber} seems to contain ${warns.join(', ')}. Send to the cloud AI to summarise anyway?`,
          [
            { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
            { text: 'Send anyway', style: 'destructive', onPress: () => resolve(true) },
          ],
        ),
      );
      if (!proceed) return;
    }

    setSummarisingWeek(weekNumber);
    try {
      const summary = await summariseWeek(ai, entries);
      const hash = hashWeekLogs(entries);
      await saveWeekSummary(weekNumber, summary, hash);
      reload();
    } catch (e) {
      Alert.alert('AI summary failed', e instanceof AiError ? e.message : 'Something went wrong.');
    } finally {
      setSummarisingWeek(null);
    }
  };

  const runBundleExport = async (setNumber: number) => {
    setBundleBusy({ setNumber, label: 'Preparing…' });
    try {
      const result = await exportFourWeekBundleZip(
        profile,
        setNumber,
        { includePhotos: bundlePhotos, includeSignature: bundleSignature && Boolean(profile.signatureUri) },
        (cur, tot, wkNum) => setBundleBusy({ setNumber, label: `Building Week ${wkNum} (${cur}/${tot})…` }),
      );
      reload();
      const buttons: any[] = [
        { text: 'Share / Save…', onPress: () => shareZip(result.uri, result.fileName).catch((e) => Alert.alert('Share failed', e.message)) },
      ];
      if (Platform.OS === 'android') {
        buttons.push({
          text: 'Save to folder',
          onPress: async () => {
            try {
              const saved = await saveFileToFolder(result.uri, result.fileName, 'application/zip');
              if (saved) Alert.alert('Saved', 'The 4-week ZIP bundle was saved to the folder you picked.');
            } catch (e: any) {
              Alert.alert('Save failed', e?.message ?? 'Unknown error');
            }
          },
        });
      }
      buttons.push({ text: 'Done', style: 'cancel' });
      Alert.alert('4-Week ZIP ready', `${result.fileName}\nContains ${result.weekNumbers.length} Form I-3A PDFs.`, buttons);
    } catch (e: any) {
      Alert.alert('Bundle export failed', e?.message ?? 'Unknown error');
    } finally {
      setBundleBusy(null);
    }
  };

  const ctaDate = started ? today : profile.startDate;

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={{
            padding: spacing.lg,
            paddingTop: spacing.md,
            paddingBottom: 96,
          }}
        >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.lg }}>
          <View>
            <Text style={font.small}>{formatShort(today)}</Text>
            <Text style={font.h1}>Hi, {first}</Text>
          </View>
          <Pressable
            onPress={() => nav.navigate('Settings')}
            hitSlop={12}
            style={{
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: radius.pill,
              padding: 9,
            }}
          >
            <Ionicons name="settings-outline" size={22} color={colors.primary} />
          </Pressable>
        </View>

        <LinearGradient
          colors={[colors.primaryDeep, colors.primarySoft, colors.accent]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ borderRadius: radius.lg, padding: spacing.lg, marginBottom: spacing.lg }}
        >
          <Text style={{ color: colors.onPrimarySoft, fontFamily: 'monospace', fontSize: 12 }}>
            {'> week ' + stats.currentWeek + ' / ' + stats.weeks}
          </Text>
          <Text style={[font.h2, { color: colors.onPrimary, marginTop: 6 }]}>{profile.internshipTitle}</Text>
          <View style={{ flexDirection: 'row', marginTop: spacing.lg }}>
            <Stat label="Days logged" value={`${stats.logged}/${stats.elapsed}`} />
            <Stat label="Streak" value={`${stats.streak}d`} />
            <Stat label="Complete" value={`${pct}%`} />
          </View>
          <View style={{ height: 7, backgroundColor: 'rgba(255,255,255,0.25)', borderRadius: 4, marginTop: spacing.md }}>
            <View style={{ width: `${pct}%`, height: 7, backgroundColor: colors.onPrimary, borderRadius: 4 }} />
          </View>
        </LinearGradient>

        {/* Missed-day catch-up banner */}
        {stats.missed.length > 0 && (
          <Card style={{ borderColor: colors.warnBorder, marginBottom: spacing.lg, backgroundColor: colors.warnTint }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="alert-circle-outline" size={18} color={colors.warn} />
                  <Text style={[font.h2, { color: colors.warn, fontSize: 16 }]}>
                    You have {stats.missed.length} unlogged {stats.missed.length === 1 ? 'day' : 'days'}
                  </Text>
                </View>
                <Text style={[font.small, { marginTop: 2 }]}>
                  Jump straight in to catch up sequentially, or tap any date below.
                </Text>
              </View>
              <Pressable
                onPress={() => nav.navigate('LogEntry', { date: stats.missed[0], catchUpDates: stats.missed })}
                style={{
                  backgroundColor: colors.warn,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: radius.pill,
                }}
              >
                <Text style={{ color: colors.onPrimary, fontWeight: '800', fontSize: 12 }}>Catch up →</Text>
              </Pressable>
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.sm, gap: 6 }}>
              {stats.missed.slice(0, 6).map((d) => {
                const hol = getSriLankanHoliday(d);
                return (
                  <View key={d} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Pressable
                      onPress={() => nav.navigate('LogEntry', { date: d, catchUpDates: stats.missed })}
                      style={{
                        borderWidth: 1,
                        borderColor: hol ? colors.holidayBorder : colors.border,
                        backgroundColor: hol ? colors.holidayTint : colors.surface,
                        borderRadius: radius.pill,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                      }}
                    >
                      <Text style={{ color: hol ? colors.holiday : colors.text, fontSize: 12, fontWeight: '600' }}>
                        {formatShort(d)}
                        {hol ? ` · ${hol.isPoya ? 'Poya' : 'Holiday'}` : ''}
                      </Text>
                    </Pressable>
                    {hol && (
                      <Pressable
                        onPress={() => quickLogHoliday(d)}
                        style={{
                          backgroundColor: colors.holiday,
                          borderRadius: radius.pill,
                          paddingHorizontal: 8,
                          paddingVertical: 5,
                        }}
                      >
                        <Text style={{ color: colors.onPrimary, fontSize: 11, fontWeight: '800' }}>1-tap</Text>
                      </Pressable>
                    )}
                  </View>
                );
              })}
              {stats.missed.length > 6 && (
                <Text style={[font.small, { alignSelf: 'center', marginLeft: 4 }]}>+{stats.missed.length - 6} more</Text>
              )}
            </View>
          </Card>
        )}

        <Card style={{ marginBottom: spacing.lg }}>
          <SectionTitle>Your log flow</SectionTitle>
          <LogFlowChart
            start={profile.startDate}
            end={stats.end}
            today={today}
            logs={logs}
            onSelectDate={(d) => nav.navigate('LogEntry', { date: d })}
          />
        </Card>

        {/* View toggle: Weekly summaries vs 4-Week Submission Sets */}
        <View style={{ flexDirection: 'row', marginBottom: spacing.md }}>
          <Chip label="Weekly summaries" active={tab === 'weeks'} onPress={() => setTab('weeks')} />
          <Chip label="4-Week Sets (ZIP)" active={tab === 'bundles'} color={colors.accent} onPress={() => setTab('bundles')} />
        </View>

        {tab === 'weeks' ? (
          <>
            {weekList.map((w) => {
              const wk = weekRange(profile.startDate, profile.durationMonths, w);
              const days = wk.workdays;
              const done = days.filter((d) => stats.byDate.has(d)).length;
              const meta = stats.metaByWeek.get(w);

              // Collect all logged entries in this Mon-Sun week (including weekend logs)
              const weekEntries: { date: string; dayType: DailyLog['dayType']; text: string }[] = [];
              for (let i = 0; i < 7; i++) {
                const dt = addDays(wk.monday, i);
                const l = stats.byDate.get(dt);
                if (!l) continue;
                const txt = l.finalText.trim() || DAY_TYPE_PRESET[l.dayType] || '';
                if (txt) weekEntries.push({ date: dt, dayType: l.dayType, text: txt });
              }
              const currentHash = hashWeekLogs(weekEntries);
              const hasAiSummary = Boolean(meta?.aiSummary);
              const summaryStale = Boolean(hasAiSummary && meta?.summaryHash && meta.summaryHash !== currentHash);
              const previewText = hasAiSummary ? meta!.aiSummary : offlineWeekSummary(weekEntries);
              const isComplete = days.length > 0 && done === days.length;

              return (
                <Pressable key={w} onPress={() => nav.navigate('WeekDetail', { weekNumber: w })} style={{ marginBottom: spacing.md }}>
                  <Card>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <Text style={font.h2}>Week {w}</Text>
                          {meta?.exportedAt && (
                            <View style={{ backgroundColor: colors.successTint, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 }}>
                              <Text style={{ color: colors.success, fontSize: 10, fontWeight: '700' }}>Exported</Text>
                            </View>
                          )}
                        </View>
                        <Text style={font.small}>{wk.label}</Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={{ color: isComplete ? colors.success : days.length === 0 ? colors.textDim : colors.warn, fontWeight: '700' }}>
                          {days.length === 0 ? 'Weekend start' : `${done}/${days.length} days`}
                        </Text>
                        <Text style={font.small}>Tap to review &amp; export</Text>
                      </View>
                    </View>

                    {days.length > 0 && (
                      <View style={{ flexDirection: 'row', marginTop: spacing.md }}>
                        {days.map((d) => {
                          const log = stats.byDate.get(d);
                          const future = d > today;
                          return (
                            <View
                              key={d}
                              style={{
                                flex: 1,
                                height: 8,
                                borderRadius: 4,
                                marginRight: 6,
                                backgroundColor: log ? dayTypeColor[log.dayType] : future ? colors.surfaceAlt : colors.mutedBar,
                              }}
                            />
                          );
                        })}
                      </View>
                    )}

                    {/* Weekly AI Summary / Offline Preview */}
                    {weekEntries.length > 0 && (
                      <View style={{ marginTop: spacing.md, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Ionicons name={hasAiSummary ? 'sparkles' : 'document-text-outline'} size={13} color={hasAiSummary ? colors.accent : colors.textDim} />
                            <Text style={{ color: hasAiSummary ? colors.accent : colors.textDim, fontSize: 11, fontWeight: '700' }}>
                              {hasAiSummary ? (summaryStale ? 'AI summary (outdated)' : 'AI summary') : 'Summary preview'}
                            </Text>
                          </View>
                          <Pressable
                            onPress={(e) => {
                              e.stopPropagation();
                              runWeekSummary(w);
                            }}
                            disabled={summarisingWeek === w}
                            hitSlop={8}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 4,
                              paddingHorizontal: 8,
                              paddingVertical: 3,
                              borderRadius: radius.pill,
                              borderWidth: 1,
                              borderColor: colors.primaryBorder,
                              backgroundColor: colors.primaryTint,
                            }}
                          >
                            {summarisingWeek === w ? (
                              <ActivityIndicator size="small" color={colors.primary} />
                            ) : (
                              <>
                                <Ionicons name={hasAiSummary ? 'refresh' : 'sparkles-outline'} size={12} color={colors.primary} />
                                <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>
                                  {hasAiSummary ? 'Refresh' : 'AI summarise'}
                                </Text>
                              </>
                            )}
                          </Pressable>
                        </View>
                        <Text numberOfLines={3} style={[font.small, { color: colors.text, lineHeight: 17 }]}>
                          {previewText}
                        </Text>
                      </View>
                    )}
                  </Card>
                </Pressable>
              );
            })}
          </>
        ) : (
          <>
            <Card style={{ marginBottom: spacing.md }}>
              <Text style={[font.small, { marginBottom: spacing.sm }]}>
                Form I-3A requires uploading a duly filled set of forms every four weeks. Export a full 4-week set as one ZIP containing 4 PDFs.
              </Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: profile.signatureUri ? spacing.sm : 0 }}>
                <Text style={font.body}>Include proof photos</Text>
                <Switch value={bundlePhotos} onValueChange={setBundlePhotos} trackColor={{ true: colors.primarySoft, false: colors.mutedBar }} thumbColor={colors.surface} />
              </View>
              {Boolean(profile.signatureUri) && (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Text style={font.body}>Include scanned signature</Text>
                    <Text style={font.small}>Optional — confirm faculty policy first.</Text>
                  </View>
                  <Switch value={bundleSignature} onValueChange={setBundleSignature} trackColor={{ true: colors.primarySoft, false: colors.mutedBar }} thumbColor={colors.surface} />
                </View>
              )}
            </Card>

            {visibleBundles.map((b) => {
              const totalDays = b.workdays.length;
              const loggedDays = b.workdays.filter((d) => stats.byDate.has(d)).length;
              const isBusy = bundleBusy?.setNumber === b.setNumber;
              return (
                <Card key={b.setNumber} style={{ marginBottom: spacing.md }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View>
                      <Text style={font.h2}>
                        Set {b.setNumber} · Weeks {b.startWeek}–{b.endWeek}
                      </Text>
                      <Text style={font.small}>{b.label}</Text>
                    </View>
                    <Text style={{ color: loggedDays === totalDays && totalDays > 0 ? colors.success : colors.warn, fontWeight: '700' }}>
                      {loggedDays}/{totalDays} days
                    </Text>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 6, marginTop: spacing.sm, marginBottom: spacing.md }}>
                    {b.weekNumbers.map((wn) => {
                      const wk = weekRange(profile.startDate, profile.durationMonths, wn);
                      const dLogged = wk.workdays.filter((d) => stats.byDate.has(d)).length;
                      const full = wk.workdays.length > 0 && dLogged === wk.workdays.length;
                      return (
                        <Pressable
                          key={wn}
                          onPress={() => nav.navigate('WeekDetail', { weekNumber: wn })}
                          style={{
                            flex: 1,
                            paddingVertical: 6,
                            borderRadius: radius.sm,
                            borderWidth: 1,
                            borderColor: full ? colors.success : colors.border,
                            backgroundColor: full ? colors.successTint : colors.surfaceAlt,
                            alignItems: 'center',
                          }}
                        >
                          <Text style={{ color: full ? colors.success : colors.text, fontSize: 12, fontWeight: '700' }}>W{wn}</Text>
                          <Text style={{ color: colors.textDim, fontSize: 10 }}>
                            {dLogged}/{wk.workdays.length}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <Button
                    title={isBusy ? bundleBusy.label : `Export ${b.weekNumbers.length}-Week ZIP`}
                    icon={<Ionicons name="archive-outline" size={18} color={colors.onPrimary} />}
                    loading={isBusy}
                    disabled={bundleBusy !== null && !isBusy}
                    onPress={() => runBundleExport(b.setNumber)}
                  />
                </Card>
              );
            })}
          </>
        )}

        <DeveloperFooter />
        </ScrollView>

        <View style={{ position: 'absolute', left: spacing.lg, right: spacing.lg, bottom: spacing.md }}>
          <Button
            variant="accent"
            title={todayLogged ? "Edit today's log" : started ? 'Log today' : 'Add a log'}
            icon={<Ionicons name={todayLogged ? 'create-outline' : 'add-circle-outline'} size={20} color={colors.onPrimary} />}
            onPress={() => nav.navigate('LogEntry', { date: ctaDate })}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ color: colors.onPrimary, fontSize: 20, fontWeight: '800' }}>{value}</Text>
      <Text style={{ color: colors.onPrimarySoft, fontSize: 11 }}>{label}</Text>
    </View>
  );
}
