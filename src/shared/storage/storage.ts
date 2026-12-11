import { PLAN_LIMITS, type PlanTier } from '../config/planLimits';
import {
  REMINDER_INTERVALS_MINUTES,
  XP_REWARDS,
} from '../constants/alarms';
import { FREE_THEMES } from '../constants/themes';
import type {
  PetState,
  StorageData,
  SyncSnapshot,
  ThemeSettings,
} from '../types';

export const SYNC_SCHEMA_VERSION = 1;

export const DEFAULT_STORAGE: StorageData = {
  tasks: [],
  pomodoroState: {
    mode: 'focus',
    timeLeftSeconds: REMINDER_INTERVALS_MINUTES.FOCUS * 60,
    isRunning: false,
    completedSessions: 0,
    endTime: null,
  },
  themeSettings: {
    enabled: false,
    activeThemeId: FREE_THEMES[0].id,
    mode: FREE_THEMES[0].mode,
    customAccent: FREE_THEMES[0].accent,
    fontFamily: 'default',
  },
  websiteProfiles: {},
  petState: {
    name: 'Tamo Pet',
    xp: 0,
    level: 1,
    mood: 'happy',
  },
  reminderSettings: {
    waterEnabled: true,
    waterIntervalMinutes: REMINDER_INTERVALS_MINUTES.WATER,
    eyeRestEnabled: true,
    eyeRestIntervalMinutes: REMINDER_INTERVALS_MINUTES.EYE_REST,
    pomodoroNotifications: true,
  },
  accountState: {
    plan: 'free',
    email: null,
    authToken: null,
    lastSyncedAt: null,
  },
};

export async function getStorageValue<K extends keyof StorageData>(
  key: K
): Promise<StorageData[K]> {
  const result = await chrome.storage.local.get(key);
  const storedValue = result[key] as StorageData[K] | undefined;
  return storedValue ?? DEFAULT_STORAGE[key];
}

export async function setStorageValue<K extends keyof StorageData>(
  key: K,
  value: StorageData[K]
): Promise<void> {
  await chrome.storage.local.set({ [key]: value });
}

export async function resolveThemeForHost(hostname: string): Promise<{
  settings: ThemeSettings;
  isSiteProfile: boolean;
}> {
  const [profiles, globalTheme] = await Promise.all([
    getStorageValue('websiteProfiles'),
    getStorageValue('themeSettings'),
  ]);

  const siteProfile = profiles[hostname];
  if (siteProfile) {
    return { settings: siteProfile, isSiteProfile: true };
  }

  return { settings: globalTheme, isSiteProfile: false };
}

export async function addPetXp(
  points: number,
  planOverride?: PlanTier
): Promise<PetState> {
  const [currentPet, account] = await Promise.all([
    getStorageValue('petState'),
    getStorageValue('accountState'),
  ]);

  const activePlan = planOverride ?? account.plan;
  const maxLevel = PLAN_LIMITS[activePlan].maxPetEvolutionLevel;

  const newXp = currentPet.xp + points;
  const calculatedLevel = Math.min(
    maxLevel,
    Math.floor(newXp / XP_REWARDS.LEVEL_UP_THRESHOLD) + 1
  );

  const updatedPet: PetState = {
    ...currentPet,
    xp: newXp,
    level: Math.max(currentPet.level, calculatedLevel),
    mood: 'happy',
  };

  await setStorageValue('petState', updatedPet);
  return updatedPet;
}

export async function exportSyncSnapshot(): Promise<SyncSnapshot> {
  const [tasks, themeSettings, websiteProfiles, petState, reminderSettings] =
    await Promise.all([
      getStorageValue('tasks'),
      getStorageValue('themeSettings'),
      getStorageValue('websiteProfiles'),
      getStorageValue('petState'),
      getStorageValue('reminderSettings'),
    ]);

  return {
    schemaVersion: SYNC_SCHEMA_VERSION,
    updatedAt: Date.now(),
    tasks,
    themeSettings,
    websiteProfiles,
    petState,
    reminderSettings,
  };
}

export async function applySyncSnapshot(snapshot: SyncSnapshot): Promise<void> {
  await chrome.storage.local.set({
    tasks: snapshot.tasks ?? DEFAULT_STORAGE.tasks,
    themeSettings: snapshot.themeSettings ?? DEFAULT_STORAGE.themeSettings,
    websiteProfiles: snapshot.websiteProfiles ?? DEFAULT_STORAGE.websiteProfiles,
    petState: snapshot.petState ?? DEFAULT_STORAGE.petState,
    reminderSettings:
      snapshot.reminderSettings ?? DEFAULT_STORAGE.reminderSettings,
  });

  const currentAccount = await getStorageValue('accountState');
  await setStorageValue('accountState', {
    ...currentAccount,
    lastSyncedAt: Date.now(),
  });
}