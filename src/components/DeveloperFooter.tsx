import React, { useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { colors, font, radius, shadow, spacing } from '../theme';
import { Button } from './ui';

const PORTFOLIO_URL = 'https://mohamedmufassir.me';
const GITHUB_URL = 'https://github.com/M-Mufassir/intern_log_app';

const BUILD_NOTES = [
  'Offline-first Android diary tailored for SLIIT Form I-3A with local SQLite & compressed 4:3 proof photos.',
  'Includes photo captions & reordering, Sri Lankan Public & Poya holiday 1-tap presets, and smart 5 PM reminders.',
  'Optional free Gemini AI proof-reading, weekly AI summaries on dashboard cards, 4-week PDF ZIP sets, and full ZIP backup & restore.',
  'v1.0.1: Bright White + Gray + Royal Blue theme, proper system-bar safe areas, and fixed first-launch navigation.',
];

export function DeveloperFooter({ style }: { style?: object }) {
  const [open, setOpen] = useState(false);

  const version = Constants.expoConfig?.version ?? '1.0.1';
  const buildNo = Constants.expoConfig?.android?.versionCode ?? 2;

  const openUrl = (url: string) => {
    Linking.openURL(url).catch(() => {});
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.footerBtn, { opacity: pressed ? 0.7 : 1 }, style]}
        hitSlop={8}
      >
        <View style={styles.footerInner}>
          <Ionicons name="code-slash-outline" size={14} color={colors.primary} />
          <Text style={styles.footerText}>
            Developed by <Text style={styles.footerName}>Mohamed Mufassir</Text>
          </Text>
          <View style={styles.versionPill}>
            <Text style={styles.versionText}>v{version}</Text>
          </View>
        </View>
        <Text style={styles.footerHint}>Tap for build notes &amp; portfolio</Text>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.modalHeader}>
                <View style={styles.badge}>
                  <Ionicons name="sparkles" size={14} color={colors.primary} />
                  <Text style={styles.badgeText}>
                    Intern Diary · v{version} (Build {buildNo})
                  </Text>
                </View>
                <Pressable onPress={() => setOpen(false)} hitSlop={10}>
                  <Ionicons name="close" size={22} color={colors.textDim} />
                </Pressable>
              </View>

              <Text style={[font.h2, { marginTop: spacing.xs }]}>Developed by Mohamed Mufassir</Text>
              <Text style={[font.small, { marginTop: 2, marginBottom: spacing.md }]}>
                Independent student open-source hobby project · React Native + Expo
              </Text>

              <View style={styles.notesBox}>
                <Text style={styles.notesTitle}>Build Notes</Text>
                {BUILD_NOTES.map((note, idx) => (
                  <View key={idx} style={styles.noteRow}>
                    <Text style={styles.bullet}>•</Text>
                    <Text style={styles.noteText}>{note}</Text>
                  </View>
                ))}
              </View>

              <Text style={styles.disclaimer}>
                Unofficial student project — not affiliated with or endorsed by SLIIT. Always confirm submission and signature rules with your faculty.
              </Text>

              <Button
                title="Portfolio · mohamedmufassir.me"
                icon={<Ionicons name="globe-outline" size={18} color={colors.onPrimary} />}
                onPress={() => openUrl(PORTFOLIO_URL)}
                style={{ marginBottom: spacing.sm }}
              />
              <Button
                variant="ghost"
                title="GitHub Repo &amp; Releases"
                icon={<Ionicons name="logo-github" size={18} color={colors.primary} />}
                onPress={() => openUrl(GITHUB_URL)}
                style={{ marginBottom: spacing.sm }}
              />
              <Pressable onPress={() => setOpen(false)} style={styles.closeTextBtn}>
                <Text style={styles.closeText}>Close</Text>
              </Pressable>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  footerBtn: {
    alignItems: 'center',
    paddingVertical: spacing.md,
    marginTop: spacing.md,
  },
  footerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  footerText: {
    fontSize: 13,
    color: colors.textDim,
  },
  footerName: {
    color: colors.primary,
    fontWeight: '700',
  },
  versionPill: {
    backgroundColor: colors.primaryTint,
    borderColor: colors.primaryBorder,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  versionText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.primary,
  },
  footerHint: {
    fontSize: 11,
    color: colors.textDim,
    marginTop: 2,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    maxHeight: '85%',
    ...shadow.card,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.primaryTint,
    borderColor: colors.primaryBorder,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '700',
  },
  notesBox: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  notesTitle: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: spacing.sm,
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  bullet: {
    color: colors.primary,
    fontWeight: '800',
    marginRight: 6,
    fontSize: 13,
    lineHeight: 18,
  },
  noteText: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
  },
  disclaimer: {
    fontSize: 11,
    color: colors.textDim,
    lineHeight: 16,
    marginBottom: spacing.md,
  },
  closeTextBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  closeText: {
    color: colors.textDim,
    fontSize: 14,
    fontWeight: '600',
  },
});
