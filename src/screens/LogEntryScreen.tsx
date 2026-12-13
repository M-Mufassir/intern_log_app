import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useApp } from '../AppContext';
import { deleteLog, getLogByDate, syncLogImages, upsertLog } from '../db/repo';
import { composeEntry, polishText, AiError } from '../ai/aiClient';
import { isAiConfigured } from '../ai/settings';
import { Button, Card, Chip, Field, SectionTitle } from '../components/ui';
import { DateField } from '../components/DateField';
import { MAX_IMAGES_PER_DAY } from '../pdf/formHtml';
import { colors, dayTypeColor, font, radius, spacing } from '../theme';
import { DAY_TYPE_LABEL, DAY_TYPE_PRESET, type DayType } from '../types';
import { formatShort, todayISO } from '../utils/dates';
import { formatHolidayDiaryText, getSriLankanHoliday } from '../utils/holidays';
import { deleteImageFile, pickProofImage, recoverPendingProofImage } from '../utils/images';
import { basicCleanup, composeFromAnswers, confidentialityWarnings } from '../utils/text';

interface Img {
  id?: number;
  uri: string;
  caption: string;
}

const DAY_TYPES: DayType[] = ['work', 'holiday', 'leave', 'sick', 'exam', 'other'];

export default function LogEntryScreen({ route }: any) {
  const nav = useNavigation<any>();
  const { profile, ai, resyncReminders } = useApp();

  const initialQueue: string[] = Array.isArray(route.params?.catchUpDates) ? route.params.catchUpDates : [];
  const [catchUpQueue, setCatchUpQueue] = useState<string[]>(initialQueue);
  const [date, setDate] = useState<string>(route.params?.date ?? todayISO());
  const [dayType, setDayType] = useState<DayType>('work');
  const [qWork, setQWork] = useState('');
  const [qProblems, setQProblems] = useState('');
  const [qLearned, setQLearned] = useState('');
  const [finalText, setFinalText] = useState('');
  const [images, setImages] = useState<Img[]>([]);
  const [removed, setRemoved] = useState<Img[]>([]);
  const [exists, setExists] = useState(false);
  const [busy, setBusy] = useState<null | 'compose' | 'polish' | 'save'>(null);
  const [aiQuestions, setAiQuestions] = useState<string[]>([]);
  const [previewUri, setPreviewUri] = useState<string | null>(null);

  // Track newly picked (unsaved) photo files for the CURRENT date so switching dates or backing out never leaks files
  const unsavedUrisRef = useRef<string[]>([]);

  const cleanupUnsavedFiles = useCallback(() => {
    const stale = unsavedUrisRef.current;
    unsavedUrisRef.current = [];
    stale.forEach((u) => deleteImageFile(u));
  }, []);

  // Load the log of the selected date (or reset the form)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const log = await getLogByDate(date);
      if (cancelled) return;
      setExists(!!log);
      setDayType(log?.dayType ?? 'work');
      setQWork(log?.qWork ?? '');
      setQProblems(log?.qProblems ?? '');
      setQLearned(log?.qLearned ?? '');
      setFinalText(log?.finalText ?? '');
      setImages(log?.images.map((i) => ({ id: i.id, uri: i.uri, caption: i.caption ?? '' })) ?? []);
      setRemoved([]);
      setAiQuestions([]);
    })();
    return () => {
      cancelled = true;
    };
  }, [date]);

  // Recover an Android camera result if the OS destroyed MainActivity during capture
  useEffect(() => {
    let mounted = true;
    recoverPendingProofImage().then((uri) => {
      if (!mounted || !uri) return;
      unsavedUrisRef.current.push(uri);
      setImages((cur) => (cur.length < MAX_IMAGES_PER_DAY ? [...cur, { uri, caption: '' }] : cur));
    });
    return () => {
      mounted = false;
      cleanupUnsavedFiles();
    };
  }, [cleanupUnsavedFiles]);

  const handleDateChange = (nextDate: string) => {
    if (nextDate === date) return;
    cleanupUnsavedFiles();
    setDate(nextDate);
  };

  const holiday = useMemo(() => getSriLankanHoliday(date), [date]);
  const showHolidayBanner = Boolean(
    holiday && (!exists || (dayType === 'holiday' && !finalText.toLowerCase().includes(holiday.name.toLowerCase().slice(0, 8)))),
  );

  const advanceOrExit = (completedDate: string) => {
    const remaining = catchUpQueue.filter((d) => d !== completedDate);
    if (remaining.length > 0) {
      setCatchUpQueue(remaining);
      setDate(remaining[0]);
    } else {
      nav.goBack();
    }
  };

  const oneTapLogHoliday = async () => {
    if (!holiday) return;
    setBusy('save');
    try {
      const text = formatHolidayDiaryText(holiday);
      await upsertLog({ date, dayType: 'holiday', qWork: '', qProblems: '', qLearned: '', finalText: text });
      cleanupUnsavedFiles();
      resyncReminders().catch(() => {});
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      advanceOrExit(date);
    } finally {
      setBusy(null);
    }
  };

  const fillHolidayPreset = () => {
    if (!holiday) return;
    setDayType('holiday');
    setFinalText(formatHolidayDiaryText(holiday));
  };

  const aiGuard = useCallback(
    (text: string): Promise<boolean> =>
      new Promise((resolve) => {
        if (!isAiConfigured(ai)) {
          Alert.alert('AI helper is off', 'Add your free Gemini API key in Settings to enable grammar and spelling help.', [
            { text: 'Later', style: 'cancel', onPress: () => resolve(false) },
            {
              text: 'Open Settings',
              onPress: () => {
                nav.navigate('Settings');
                resolve(false);
              },
            },
          ]);
          return;
        }
        const warn = confidentialityWarnings(text);
        if (warn.length) {
          Alert.alert(
            'Check before sending',
            `Your text seems to contain ${warn.join(', ')}. The free AI service is a cloud service - remove confidential details first?`,
            [
              { text: 'Edit text', style: 'cancel', onPress: () => resolve(false) },
              { text: 'Send anyway', style: 'destructive', onPress: () => resolve(true) },
            ],
          );
          return;
        }
        resolve(true);
      }),
    [ai, nav],
  );

  const runCompose = async () => {
    if (!qWork.trim() && !qProblems.trim() && !qLearned.trim()) {
      Alert.alert('Nothing to write yet', 'Answer at least the first question, even in rough notes.');
      return;
    }
    if (!(await aiGuard([qWork, qProblems, qLearned].join('\n')))) return;
    setBusy('compose');
    try {
      const res = await composeEntry(ai, { date, qWork, qProblems, qLearned });
      setFinalText(res.text);
      setAiQuestions(res.questions);
    } catch (e) {
      Alert.alert('AI helper', e instanceof AiError ? e.message : 'Something went wrong.');
    } finally {
      setBusy(null);
    }
  };

  const runPolish = async () => {
    if (!finalText.trim()) return;
    if (!(await aiGuard(finalText))) return;
    setBusy('polish');
    try {
      const res = await polishText(ai, finalText);
      setFinalText(res.text);
      setAiQuestions(res.questions);
    } catch (e) {
      Alert.alert('AI helper', e instanceof AiError ? e.message : 'Something went wrong.');
    } finally {
      setBusy(null);
    }
  };

  const offlineTidy = () => {
    const base = finalText.trim() ? basicCleanup(finalText) : composeFromAnswers({ qWork, qProblems, qLearned });
    setFinalText(base);
  };

  const addPhoto = () => {
    if (images.length >= MAX_IMAGES_PER_DAY) {
      Alert.alert('Photo limit', `You can attach up to ${MAX_IMAGES_PER_DAY} proof photos per day.`);
      return;
    }
    const choose = async (src: 'camera' | 'gallery') => {
      try {
        const uri = await pickProofImage(src);
        if (!uri) return;
        unsavedUrisRef.current.push(uri);
        setImages((cur) => [...cur, { uri, caption: '' }]);
      } catch (e: any) {
        Alert.alert('Photo', e?.message ?? 'Could not add the photo.');
      }
    };
    Alert.alert('Add proof photo', 'Photos are centre-cropped to 4:3 for the PDF.', [
      { text: 'Camera', onPress: () => choose('camera') },
      { text: 'Gallery', onPress: () => choose('gallery') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const removePhoto = (img: Img) => {
    setImages((cur) => cur.filter((i) => i.uri !== img.uri));
    if (img.id) {
      setRemoved((r) => [...r, img]);
    } else {
      unsavedUrisRef.current = unsavedUrisRef.current.filter((u) => u !== img.uri);
      deleteImageFile(img.uri);
    }
  };

  const movePhoto = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    setImages((cur) => {
      if (target < 0 || target >= cur.length) return cur;
      const next = [...cur];
      const tmp = next[index];
      next[index] = next[target];
      next[target] = tmp;
      return next;
    });
  };

  const updateCaption = (uri: string, caption: string) => {
    setImages((cur) => cur.map((i) => (i.uri === uri ? { ...i, caption } : i)));
  };

  const save = async () => {
    const text =
      finalText.trim() ||
      (dayType === 'work' ? composeFromAnswers({ qWork, qProblems, qLearned }) : DAY_TYPE_PRESET[dayType] ?? '');
    if ((dayType === 'work' || dayType === 'other') && !text) {
      Alert.alert(
        'Empty log',
        dayType === 'work'
          ? 'Write what you did today (even rough notes) before saving.'
          : 'Add a short note describing this day before saving.',
      );
      return;
    }
    setBusy('save');
    try {
      const logId = await upsertLog({ date, dayType, qWork, qProblems, qLearned, finalText: text });
      const removedIds = removed.map((r) => r.id).filter((id): id is number => typeof id === 'number');
      await syncLogImages(logId, images, removedIds);
      await Promise.all(removed.map((r) => deleteImageFile(r.uri)));
      // Keep newly saved photos on disk by clearing the unsaved tracker
      unsavedUrisRef.current = [];
      resyncReminders().catch(() => {});
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      advanceOrExit(date);
    } finally {
      setBusy(null);
    }
  };

  const remove = () => {
    Alert.alert('Delete this log?', `${formatShort(date)} and its photos will be removed from this phone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const uris = await deleteLog(date);
          await Promise.all(uris.map(deleteImageFile));
          cleanupUnsavedFiles();
          resyncReminders().catch(() => {});
          nav.goBack();
        },
      },
    ]);
  };

  const isWork = dayType === 'work';
  const today = todayISO();
  const minDate = profile?.startDate;
  const maxDate = minDate && today < minDate ? undefined : today;
  const catchUpIndex = catchUpQueue.indexOf(date);

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {/* Catch-up queue progress bar */}
        {catchUpQueue.length > 0 && catchUpIndex >= 0 && (
          <Card style={{ backgroundColor: colors.accentTint, borderColor: colors.accent, marginBottom: spacing.md, padding: spacing.md }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View>
                <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 13 }}>
                  Catch-up · Day {catchUpIndex + 1} of {catchUpQueue.length}
                </Text>
                <Text style={font.small}>Saving automatically jumps to the next unlogged day.</Text>
              </View>
              {catchUpQueue.length > 1 && (
                <Pressable onPress={() => advanceOrExit(date)} hitSlop={8}>
                  <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>Skip →</Text>
                </Pressable>
              )}
            </View>
          </Card>
        )}

        <DateField label="Date" value={date} onChange={handleDateChange} minimumDate={minDate} maximumDate={maxDate} />

        {/* Sri Lankan Holiday preset auto-suggestion */}
        {showHolidayBanner && holiday && (
          <Card style={{ borderColor: colors.holidayBorder, backgroundColor: colors.holidayTint, marginBottom: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <Ionicons name={holiday.isPoya ? 'moon-outline' : 'calendar'} size={16} color={colors.holiday} />
              <Text style={{ color: colors.holiday, fontWeight: '800', fontSize: 13 }}>
                Sri Lankan {holiday.isPoya ? 'Poya' : 'Public'} Holiday{holiday.approximate ? ' (approx.)' : ''}
              </Text>
            </View>
            <Text style={[font.body, { fontWeight: '700', marginBottom: spacing.sm }]}>{holiday.name}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button
                style={{ flex: 1 }}
                title="Log & save"
                loading={busy === 'save'}
                onPress={oneTapLogHoliday}
              />
              <Button style={{ flex: 1 }} variant="ghost" title="Fill note only" onPress={fillHolidayPreset} />
            </View>
          </Card>
        )}

        <Text style={{ color: colors.textDim, fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginBottom: 8, textTransform: 'uppercase' }}>
          Type of day
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: spacing.sm }}>
          {DAY_TYPES.map((t) => (
            <Chip key={t} label={DAY_TYPE_LABEL[t]} color={dayTypeColor[t]} active={dayType === t} onPress={() => setDayType(t)} />
          ))}
        </View>

        {isWork ? (
          <>
            <Field
              label="1. What did you work on today?"
              hint="Rough notes are fine - the AI helper fixes the grammar."
              multiline
              value={qWork}
              onChangeText={setQWork}
              placeholder="e.g. went to site, fixed router, configured ip phones..."
            />
            <Field
              label="2. Problems you met & how you solved them"
              multiline
              value={qProblems}
              onChangeText={setQProblems}
              placeholder="e.g. vendor wiring was broken, they fixed it, then I configured..."
            />
            <Field
              label="3. What did you learn? Tools / people involved"
              multiline
              value={qLearned}
              onChangeText={setQLearned}
              placeholder="e.g. learned RF planning basics, used Google Earth Pro..."
            />

            <View style={{ flexDirection: 'row', gap: 10, marginBottom: spacing.lg }}>
              <Button
                style={{ flex: 1 }}
                title="Write with AI"
                icon={<Ionicons name="sparkles" size={18} color={colors.onPrimary} />}
                loading={busy === 'compose'}
                onPress={runCompose}
              />
              <Button style={{ flex: 1 }} variant="ghost" title="Quick tidy (offline)" onPress={offlineTidy} />
            </View>
          </>
        ) : (
          <Card style={{ marginBottom: spacing.lg }}>
            <Text style={font.body}>
              This day will appear in the form as:{' '}
              <Text style={{ fontWeight: '700' }}>
                {finalText.trim() || DAY_TYPE_PRESET[dayType] || 'Your note below'}
              </Text>
            </Text>
            <Text style={[font.small, { marginTop: 4 }]}>
              {dayType === 'other'
                ? 'Write a short note below explaining this day.'
                : 'Add a note below to replace the default (e.g. the name of the holiday).'}
            </Text>
          </Card>
        )}

        <Field
          label={isWork ? 'Final text for the form (editable)' : dayType === 'other' ? 'Note for the form (required)' : 'Note for the form (optional)'}
          multiline
          style={{ minHeight: 140 }}
          value={finalText}
          onChangeText={setFinalText}
          placeholder={isWork ? 'The proof-read diary entry appears here. You can edit it freely.' : DAY_TYPE_PRESET[dayType] ?? 'Describe this day...'}
        />
        {isWork && (
          <Button
            variant="ghost"
            title="Proof-read my text with AI"
            icon={<Ionicons name="checkmark-done" size={18} color={colors.primary} />}
            loading={busy === 'polish'}
            disabled={!finalText.trim()}
            onPress={runPolish}
            style={{ marginBottom: spacing.lg }}
          />
        )}

        {aiQuestions.length > 0 && (
          <Card style={{ backgroundColor: colors.warnTint, borderColor: colors.warnBorder, marginBottom: spacing.lg }}>
            <Text style={[font.h2, { color: colors.warn, marginBottom: 6 }]}>The AI needs more detail</Text>
            {aiQuestions.map((q, i) => (
              <Text key={i} style={[font.body, { marginBottom: 4 }]}>• {q}</Text>
            ))}
            <Text style={font.small}>Add the answers to your notes above and run the AI again.</Text>
          </Card>
        )}

        <SectionTitle right={<Text style={font.small}>{images.length}/{MAX_IMAGES_PER_DAY}</Text>}>
          Proof photos (captions &amp; order)
        </SectionTitle>

        {images.map((img, idx) => (
          <Card key={img.uri} style={{ padding: spacing.sm, marginBottom: spacing.sm }}>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Pressable onPress={() => setPreviewUri(img.uri)}>
                <Image
                  source={{ uri: img.uri }}
                  style={{ width: 92, height: 69, borderRadius: radius.sm, backgroundColor: colors.surfaceAlt }}
                />
                <View style={{ position: 'absolute', bottom: 4, left: 4, backgroundColor: '#000a', borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 }}>
                  <Text style={{ color: '#fff', fontSize: 10, fontWeight: '700' }}>#{idx + 1}</Text>
                </View>
              </Pressable>

              <View style={{ flex: 1 }}>
                <TextInput
                  value={img.caption}
                  onChangeText={(t) => updateCaption(img.uri, t)}
                  placeholder="Optional caption (printed under photo)"
                  placeholderTextColor={colors.textDim}
                  maxLength={120}
                  style={{
                    backgroundColor: colors.surfaceAlt,
                    borderColor: colors.border,
                    borderWidth: 1,
                    borderRadius: radius.sm,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    color: colors.text,
                    fontSize: 13,
                  }}
                />
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <Pressable
                      onPress={() => movePhoto(idx, -1)}
                      disabled={idx === 0}
                      style={{
                        opacity: idx === 0 ? 0.35 : 1,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: radius.sm,
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 3,
                      }}
                    >
                      <Ionicons name="arrow-up" size={14} color={colors.accent} />
                      <Text style={{ color: colors.textDim, fontSize: 11 }}>Up</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => movePhoto(idx, 1)}
                      disabled={idx === images.length - 1}
                      style={{
                        opacity: idx === images.length - 1 ? 0.35 : 1,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: radius.sm,
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 3,
                      }}
                    >
                      <Ionicons name="arrow-down" size={14} color={colors.accent} />
                      <Text style={{ color: colors.textDim, fontSize: 11 }}>Down</Text>
                    </Pressable>
                  </View>

                  <Pressable onPress={() => removePhoto(img)} hitSlop={8} style={{ padding: 4 }}>
                    <Ionicons name="trash-outline" size={18} color={colors.danger} />
                  </Pressable>
                </View>
              </View>
            </View>
          </Card>
        ))}

        {images.length < MAX_IMAGES_PER_DAY && (
          <Pressable
            onPress={addPhoto}
            style={{
              backgroundColor: colors.primaryTint,
              borderRadius: radius.md,
              borderWidth: 1.5,
              borderStyle: 'dashed',
              borderColor: colors.primaryBorder,
              paddingVertical: 16,
              alignItems: 'center',
              justifyContent: 'center',
              flexDirection: 'row',
              gap: 8,
              marginBottom: spacing.xl,
            }}
          >
            <Ionicons name="camera-outline" size={22} color={colors.primary} />
            <Text style={[font.body, { color: colors.primary, fontWeight: '700' }]}>Add proof photo ({images.length}/{MAX_IMAGES_PER_DAY})</Text>
          </Pressable>
        )}
        {images.length >= MAX_IMAGES_PER_DAY && <View style={{ height: spacing.md }} />}

        <Button title={catchUpQueue.length > 1 ? 'Save & next day →' : 'Save log'} loading={busy === 'save'} onPress={save} />
        {exists && <Button variant="danger" title="Delete this log" onPress={remove} style={{ marginTop: spacing.md }} />}
      </ScrollView>

      {/* Fullscreen photo preview modal */}
      <Modal visible={Boolean(previewUri)} transparent animationType="fade" onRequestClose={() => setPreviewUri(null)}>
        <Pressable
          onPress={() => setPreviewUri(null)}
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.9)', justifyContent: 'center', alignItems: 'center', padding: spacing.lg }}
        >
          {previewUri && (
            <Image source={{ uri: previewUri }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: radius.md }} resizeMode="contain" />
          )}
          <Text style={[font.small, { color: colors.onPrimary, marginTop: spacing.md }]}>Tap anywhere to close</Text>
        </Pressable>
      </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
