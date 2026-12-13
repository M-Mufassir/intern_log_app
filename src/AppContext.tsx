import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getProfile, saveProfile } from './db/repo';
import { DEFAULT_AI_SETTINGS, loadAiSettings, saveAiSettings, type AiSettings } from './ai/settings';
import type { Profile } from './types';

interface Ctx {
  ready: boolean;
  profile: Profile | null;
  updateProfile: (p: Profile) => Promise<void>;
  ai: AiSettings;
  updateAi: (s: AiSettings) => Promise<void>;
}

const AppCtx = createContext<Ctx>({
  ready: false,
  profile: null,
  updateProfile: async () => {},
  ai: DEFAULT_AI_SETTINGS,
  updateAi: async () => {},
});

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [ai, setAi] = useState<AiSettings>(DEFAULT_AI_SETTINGS);

  useEffect(() => {
    (async () => {
      setProfile(await getProfile());
      setAi(await loadAiSettings());
      setReady(true);
    })();
  }, []);

  const updateProfile = useCallback(async (p: Profile) => {
    await saveProfile(p);
    setProfile(p);
  }, []);

  const updateAi = useCallback(async (s: AiSettings) => {
    await saveAiSettings(s);
    setAi(s);
  }, []);

  return <AppCtx.Provider value={{ ready, profile, updateProfile, ai, updateAi }}>{children}</AppCtx.Provider>;
}

export const useApp = () => useContext(AppCtx);
