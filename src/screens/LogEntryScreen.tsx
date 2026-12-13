import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useApp } from '../AppContext';
import { addImageRow, deleteLog, getLogByDate, removeImageRow, upsertLog } from '../db/repo';
import { composeEntry, polishText, AiError } from '../ai/aiClient';
import { isAiConfigured } from '../ai/settings';
import { Button, Card, Chip, Field, SectionTitle } from '../components/ui';
import { DateField } from '../components/DateField';
import { MAX_IMAGES_PER_DAY } from '../pdf/formHtml';
import { colors, dayTypeColor, font, radius, spacing } from '../theme';
import { DAY_TYPE_LABEL, DAY_TYPE_PRESET, type DayType } from '../types';
import { formatShort, todayISO } from '../utils/dates';
import { deleteImageFile, pickProofImage } from '../utils/images';
import { basicCleanup, composeFromAnswers, confidentialityWarnings } from '../utils/text';

interface Img {
  id?: number;
  uri: string;
}

const DAY_TYPES: DayType[] = ['work', 'holiday', 'leave', 'sick', 'exam', 'other'];

export default function LogEntryScreen({ route }: any) {
  const nav = useNavigation<any>();
  const { profile, ai } = useApp();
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

  const newUris = useRef<string[]>([]);
  const saved = useRef(false);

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
      setImages(log?.images.map((i) => ({ id: i.id, uri: i.uri })) ?? []);
      setRemoved([]);
      setAiQuestions([]);
    })();
    return () => {
      cancelled = true;
    };
  }, [date]);

  // Delete photos that were picked but never saved
  useEffect(
    () => () => {
      if (!saved.current) newUris.current.forEach((u) => deleteImageFile(u));
    },
    [],
  );

  const aiGuard = useCallback(
    (text: string): Promise<boolean> =>
      new Promise((resolve) => {
        if (!isAiConfigured(ai)) {
          Alert.alert('AI helper is off', 'Add your free Gemini API key in Settings to enable grammar and spelling help.', [
            { text: 'Later', style: 'cancel', onPress: () => resolve(false) },
            { text: 'Open Settings', onPress: () => { nav.navigate('Settings'); resolve(false); } },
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
        newUris.current.push(uri);
        setImages((cur) => [...cur, { uri }]);
      } catch (e: any) {
        Alert.alert('Photo', e?.message ?? 'Could not add the photo.');
      }
    };
    Alert.alert('Add proof photo', 'Photos are cropped to the same size for the PDF.', [
      { text: 'Camera', onPress: () => choose('camera') },
      { text: 'Gallery', onPress: () => choose('gallery') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const removePhoto = (img: Img) => {
    setImages((cur) => cur.filter((i) => i.uri !== img.uri));
    if (img.id) setRemoved((r) => [...r, img]);
    else {
      newUris.current = newUris.current.filter((u) => u !== img.uri);
      deleteImageFile(img.uri);
    }
  };

  const save = async () => {
    const text =
      finalText.trim() ||
      (dayType === 'work' ? composeFromAnswers({ qWork, qProblems, qLearned }) : DAY_TYPE_PRESET[dayType] ?? '');
    if (dayType === 'work' && !text) {
      Alert.alert('Empty log', 'Write what you did today (even rough notes) before saving.');
      return;
    }
    setBusy('save');
    try {
      const logId = await upsertLog({ date, dayType, qWork, qProblems, qLearned, finalText: text });
      for (const r of removed) {
        if (r.id) await removeImageRow(r.id);
        await deleteImageFile(r.uri);
      }
      let pos = 0;
      for (const img of images) {
        if (!img.id) await addImageRow(logId, img.uri, pos);
        pos++;
      }
      saved.current = true;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      nav.goBack();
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
          saved.current = true;
          nav.goBack();
        },
      },
    ]);
  };

  const isWork = dayType === 'work';

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <DateField
          label="Date"
          value={date}
          onChange={setDate}
          minimumDate={profile?.startDate}
          maximumDate={todayISO()}
        />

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
                icon={<Ionicons name="sparkles" size={18} color={colors.text} />}
                loading={busy === 'compose'}
                onPress={runCompose}
              />
              <Button style={{ flex: 1 }} variant="ghost" title="Quick tidy (offline)" onPress={offlineTidy} />
            </View>
          </>
        ) : (
          <Card style={{ marginBottom: spacing.lg }}>
            <Text style={font.body}>
              This day will appear in the form as: <Text style={{ fontWeight: '700' }}>{DAY_TYPE_PRESET[dayType] ?? 'Your note below'}</Text>
            </Text>
            <Text style={[font.small, { marginTop: 4 }]}>Add a note below to replace it (e.g. the name of the holiday).</Text>
          </Card>
        )}

        <Field
          label={isWork ? 'Final text for the form (editable)' : 'Note for the form (optional)'}
          multiline
          style={{ minHeight: 140 }}
          value={finalText}
          onChangeText={setFinalText}
          placeholder={isWork ? 'The proof-read diary entry appears here. You can edit it freely.' : DAY_TYPE_PRESET[dayType] ?? ''}
        />
        {isWork && (
          <Button
            variant="ghost"
            title="Proof-read my text with AI"
            icon={<Ionicons name="checkmark-done" size={18} color={colors.primarySoft} />}
            loading={busy === 'polish'}
            disabled={!finalText.trim()}
            onPress={runPolish}
            style={{ marginBottom: spacing.lg }}
          />
        )}

        {aiQuestions.length > 0 && (
          <Card style={{ borderColor: colors.warn, marginBottom: spacing.lg }}>
            <Text style={[font.h2, { color: colors.warn, marginBottom: 6 }]}>The AI needs more detail</Text>
            {aiQuestions.map((q, i) => (
              <Text key={i} style={[font.body, { marginBottom: 4 }]}>• {q}</Text>
            ))}
            <Text style={font.small}>Add the answers to your notes above and run the AI again.</Text>
          </Card>
        )}

        <SectionTitle right={<Text style={font.small}>{images.length}/{MAX_IMAGES_PER_DAY}</Text>}>Proof photos</SectionTitle>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.xl }}>
          {images.map((img) => (
            <View key={img.uri} style={{ width: '31%', aspectRatio: 4 / 3, borderRadius: radius.md, overflow: 'hidden' }}>
              <Image source={{ uri: img.uri }} style={{ width: '100%', height: '100%' }} />
              <Pressable
                onPress={() => removePhoto(img)}
                style={{ position: 'absolute', top: 4, right: 4, backgroundColor: '#000a', borderRadius: 12, padding: 2 }}
              >
                <Ionicons name="close" size={18} color="#fff" />
              </Pressable>
            </View>
          ))}
          {images.length < MAX_IMAGES_PER_DAY && (
            <Pressable
              onPress={addPhoto}
              style={{
                width: '31%',
                aspectRatio: 4 / 3,
                borderRadius: radius.md,
                borderWidth: 1,
                borderStyle: 'dashed',
                borderColor: colors.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="camera-outline" size={26} color={colors.accent} />
              <Text style={font.small}>Add</Text>
            </Pressable>
          )}
        </View>

        <Button title="Save log" loading={busy === 'save'} onPress={save} />
        {exists && <Button variant="danger" title="Delete this log" onPress={remove} style={{ marginTop: spacing.md }} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
