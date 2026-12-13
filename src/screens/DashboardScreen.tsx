import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useApp } from '../AppContext';
import { listAllLogs } from '../db/repo';
import { Button, Card, SectionTitle } from '../components/ui';
import LogFlowChart from '../components/LogFlowChart';
import { colors, dayTypeColor, font, radius, spacing } from '../theme';
import type { DailyLog } from '../types';
import {
  addDays,
  formatShort,
  internshipEnd,
  isWeekend,
  todayISO,
  totalWeeks,
  weekNumberFor,
  weekRange,
} from '../utils/dates';

export default function DashboardScreen() {
  const nav = useNavigation<any>();
  const { profile } = useApp();
  const [logs, setLogs] = useState<DailyLog[]>([]);
  const today = todayISO();

  useFocusEffect(
    useCallback(() => {
      listAllLogs().then(setLogs);
    }, []),
  );

  const stats = useMemo(() => {
    if (!profile) return null;
    const end = internshipEnd(profile.startDate, profile.durationMonths);
    const byDate = new Map(logs.map((l) => [l.date, l]));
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
    return { end, byDate, elapsed, logged, streak, weeks, currentWeek };
  }, [profile, logs, today]);

  if (!profile || !stats) return null;
  const todayLogged = stats.byDate.has(today);
  const started = today >= profile.startDate;
  const first = profile.name.split(' ')[0];
  const weekList = Array.from({ length: stats.currentWeek }, (_, i) => stats.currentWeek - i);
  const pct = stats.elapsed ? Math.round((stats.logged / stats.elapsed) * 100) : 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.lg }}>
          <View>
            <Text style={font.small}>{formatShort(today)}</Text>
            <Text style={font.h1}>Hi, {first} 👋</Text>
          </View>
          <Pressable onPress={() => nav.navigate('Settings')} hitSlop={12}>
            <Ionicons name="settings-outline" size={24} color={colors.textDim} />
          </Pressable>
        </View>

        <LinearGradient colors={[colors.primary, '#1B2370']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: radius.lg, padding: spacing.lg, marginBottom: spacing.lg }}>
          <Text style={{ color: colors.accent, fontFamily: 'monospace', fontSize: 12 }}>
            {'> week ' + stats.currentWeek + ' / ' + stats.weeks}
          </Text>
          <Text style={[font.h2, { marginTop: 6 }]}>{profile.internshipTitle}</Text>
          <View style={{ flexDirection: 'row', marginTop: spacing.lg }}>
            <Stat label="Days logged" value={`${stats.logged}/${stats.elapsed}`} />
            <Stat label="Streak" value={`${stats.streak} 🔥`} />
            <Stat label="Complete" value={`${pct}%`} />
          </View>
          <View style={{ height: 6, backgroundColor: '#ffffff22', borderRadius: 3, marginTop: spacing.md }}>
            <View style={{ width: `${pct}%`, height: 6, backgroundColor: colors.accent, borderRadius: 3 }} />
          </View>
        </LinearGradient>

        <Card style={{ marginBottom: spacing.lg }}>
          <SectionTitle>Your log flow</SectionTitle>
          <LogFlowChart start={profile.startDate} end={stats.end} today={today} logs={logs} />
        </Card>

        <SectionTitle>Weekly summaries</SectionTitle>
        {weekList.map((w) => {
          const wk = weekRange(profile.startDate, profile.durationMonths, w);
          const days = wk.workdays;
          const done = days.filter((d) => stats.byDate.has(d)).length;
          return (
            <Pressable key={w} onPress={() => nav.navigate('WeekDetail', { weekNumber: w })} style={{ marginBottom: spacing.md }}>
              <Card>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View>
                    <Text style={font.h2}>Week {w}</Text>
                    <Text style={font.small}>{wk.label}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ color: done === days.length ? colors.success : colors.warn, fontWeight: '700' }}>
                      {done}/{days.length} days
                    </Text>
                    <Text style={font.small}>Tap to review &amp; export</Text>
                  </View>
                </View>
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
                          backgroundColor: log ? dayTypeColor[log.dayType] : 'transparent',
                          borderWidth: log ? 0 : 1,
                          borderColor: future ? colors.surfaceAlt : colors.border,
                        }}
                      />
                    );
                  })}
                </View>
              </Card>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={{ position: 'absolute', left: spacing.lg, right: spacing.lg, bottom: spacing.lg }}>
        <Button
          variant="accent"
          title={todayLogged ? "Edit today's log" : started ? 'Log today' : 'Add a log'}
          icon={<Ionicons name={todayLogged ? 'create-outline' : 'add-circle-outline'} size={20} color={colors.text} />}
          onPress={() => nav.navigate('LogEntry', { date: today })}
        />
      </View>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ color: colors.text, fontSize: 20, fontWeight: '800' }}>{value}</Text>
      <Text style={{ color: '#C8CFFF', fontSize: 11 }}>{label}</Text>
    </View>
  );
}
