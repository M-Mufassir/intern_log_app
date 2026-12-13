import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { listAllLogs } from '../db/repo';
import type { Profile, ReminderSettings } from '../types';
import { formatShort } from './dates';
import { computeReminderSchedule } from './reminderSchedule';

const CHANNEL_ID = 'daily-reminders';
const KIND_TAG = 'daily-reminder';

let handlerConfigured = false;

export function configureNotificationHandler() {
  if (handlerConfigured) return;
  handlerConfigured = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch {
    /* ignore in unsupported runtimes */
  }
}

async function ensureAndroidChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Daily diary reminders',
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: 'default',
    vibrationPattern: [0, 200, 150, 200],
  });
}

export async function requestReminderPermissions(): Promise<boolean> {
  try {
    configureNotificationHandler();
    await ensureAndroidChannel();
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    const asked = await Notifications.requestPermissionsAsync();
    return asked.granted;
  } catch {
    return false;
  }
}

async function cancelExistingReminders(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.content?.data?.kind === KIND_TAG)
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

/**
 * Re-syncs the next 14 upcoming unlogged workday reminder notifications.
 * Calling this after saving/deleting a log immediately cancels today's reminder once logged!
 */
export async function syncDailyReminders(profile: Profile | null, settings: ReminderSettings): Promise<number> {
  try {
    configureNotificationHandler();
    await cancelExistingReminders();
    if (!settings.enabled || !profile) return 0;

    const perms = await Notifications.getPermissionsAsync();
    if (!perms.granted) return 0;
    await ensureAndroidChannel();

    const logs = await listAllLogs();
    const loggedDates = new Set(logs.map((l) => l.date));
    const items = computeReminderSchedule(profile, loggedDates, settings);

    for (const item of items) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: "Don't forget today's internship diary",
          body: `Take 2 minutes to log ${formatShort(item.dateISO)} while the details are fresh.`,
          data: { kind: KIND_TAG, date: item.dateISO },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: item.fireAt,
          channelId: CHANNEL_ID,
        },
      });
    }
    return items.length;
  } catch {
    return 0;
  }
}
