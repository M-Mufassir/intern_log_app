import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getProfile, getReminderSettings, saveProfile, saveProfileSignature, saveReminderSettings } from './db/repo';
import { DEFAULT_AI_SETTINGS, loadAiSettings, saveAiSettings, type AiSettings } from './ai/settings';
import { DEFAULT_REMINDER_SETTINGS, type Profile, type ReminderSettings } from './types';
import { configureNotificationHandler, syncDailyReminders } from './utils/reminders';

interface Ctx {
  ready: boolean;
  profile: Profile | null;
  updateProfile: (p: Profile) => Promise<void>;
  updateSignature: (signatureUri: string, useSignature: boolean) => Promise<void>;
  reloadFromDb: () => Promise<void>;
  ai: AiSettings;
  updateAi: (s: AiSettings) => Promise<void>;
  reminders: ReminderSettings;
  updateReminders: (r: ReminderSettings) => Promise<number>;
  resyncReminders: () => Promise<void>;
}

const AppCtx = createContext<Ctx>({
  ready: false,
  profile: null,
  updateProfile: async () => {},
  updateSignature: async () => {},
  reloadFromDb: async () => {},
  ai: DEFAULT_AI_SETTINGS,
  updateAi: async () => {},
  reminders: DEFAULT_REMINDER_SETTINGS,
  updateReminders: async () => 0,
  resyncReminders: async () => {},
});

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [ai, setAi] = useState<AiSettings>(DEFAULT_AI_SETTINGS);
  const [reminders, setReminders] = useState<ReminderSettings>(DEFAULT_REMINDER_SETTINGS);

  const loadAll = useCallback(async () => {
    configureNotificationHandler();
    const [p, a, r] = await Promise.all([getProfile(), loadAiSettings(), getReminderSettings()]);
    setProfile(p);
    setAi(a);
    setReminders(r);
    setReady(true);
    syncDailyReminders(p, r).catch(() => {});
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const updateProfile = useCallback(
    async (p: Profile) => {
      await saveProfile(p);
      const fresh = await getProfile();
      setProfile(fresh);
      syncDailyReminders(fresh, reminders).catch(() => {});
    },
    [reminders],
  );

  const updateSignature = useCallback(async (signatureUri: string, useSignature: boolean) => {
    await saveProfileSignature(signatureUri, useSignature);
    setProfile((cur) => (cur ? { ...cur, signatureUri, useSignature } : cur));
  }, []);

  const updateAi = useCallback(async (s: AiSettings) => {
    await saveAiSettings(s);
    setAi(s);
  }, []);

  const updateReminders = useCallback(
    async (r: ReminderSettings) => {
      await saveReminderSettings(r);
      setReminders(r);
      return syncDailyReminders(profile, r);
    },
    [profile],
  );

  const resyncReminders = useCallback(async () => {
    await syncDailyReminders(profile, reminders);
  }, [profile, reminders]);

  return (
    <AppCtx.Provider
      value={{
        ready,
        profile,
        updateProfile,
        updateSignature,
        reloadFromDb: loadAll,
        ai,
        updateAi,
        reminders,
        updateReminders,
        resyncReminders,
      }}
    >
      {children}
    </AppCtx.Provider>
  );
}

export const useApp = () => useContext(AppCtx);
