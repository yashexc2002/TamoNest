import type { PlanTier } from '../config/planLimits';

export interface Task {
  id: string;
  title: string;
  completed: boolean;
  xpAwarded: boolean;
  createdAt: number;
}

export type PomodoroMode = 'focus' | 'break';

export interface PomodoroState {
  mode: PomodoroMode;
  timeLeftSeconds: number;
  isRunning: boolean;
  completedSessions: number;
  endTime: number | null;
}

export type ThemeMode = 'dark' | 'light';

export type ThemePatternId =
  | 'stars'
  | 'leaves'
  | 'cyber'
  | 'web'
  | 'reactor'
  | 'gadget';

export type FontPresetId =
  | 'default'
  | 'mono'
  | 'modern'
  | 'serif'
  | 'rounded'
  | 'readable';

export interface FontPreset {
  id: FontPresetId;
  name: string;
  stack: string;
  isPro: boolean;
}

export interface ThemePreset {
  id: string;
  name: string;
  tagline: string;
  mode: ThemeMode;
  isPro: boolean;
  pattern: ThemePatternId;
  background: string;
  backgroundSecondary: string;
  glowPrimary: string;
  glowSecondary: string;
  text: string;
  accent: string;
}

export interface ThemeSettings {
  enabled: boolean;
  activeThemeId: string;
  mode: ThemeMode;
  customAccent: string;
  fontFamily?: FontPresetId;
}

export type WebsiteProfiles = Record<string, ThemeSettings>;

export type PetMood = 'happy' | 'focused' | 'sleepy';

export interface PetState {
  name: string;
  xp: number;
  level: number;
  mood: PetMood;
}

export interface ReminderSettings {
  waterEnabled: boolean;
  waterIntervalMinutes: number;
  eyeRestEnabled: boolean;
  eyeRestIntervalMinutes: number;
  pomodoroNotifications: boolean;
}

export interface AccountState {
  plan: PlanTier;
  email: string | null;
  authToken: string | null;
  lastSyncedAt: number | null;
}

export interface SyncSnapshot {
  schemaVersion: number;
  updatedAt: number;
  tasks: Task[];
  themeSettings: ThemeSettings;
  websiteProfiles: WebsiteProfiles;
  petState: PetState;
  reminderSettings: ReminderSettings;
}

export interface StorageData {
  tasks: Task[];
  pomodoroState: PomodoroState;
  themeSettings: ThemeSettings;
  websiteProfiles: WebsiteProfiles;
  petState: PetState;
  reminderSettings: ReminderSettings;
  accountState: AccountState;
}

export type BackgroundMessage =
  | { type: 'START_POMODORO'; mode: PomodoroMode; durationSeconds: number }
  | { type: 'PAUSE_POMODORO' }
  | { type: 'RESET_POMODORO'; mode: PomodoroMode }
  | { type: 'GET_STATE' }
  | { type: 'SYNC_PUSH' }
  | { type: 'SYNC_PULL' }
  | { type: 'AUTH_LOGIN'; email: string; password: string }
  | { type: 'AUTH_LOGOUT' }
  | { type: 'UPDATE_REMINDERS'; settings: ReminderSettings };

export interface BackgroundResponse {
  ok: boolean;
  pomodoroState?: PomodoroState;
  petState?: PetState;
  accountState?: AccountState;
  syncedAt?: number;
  error?: string;
}

export type ContentMessage =
  | { type: 'APPLY_THEME'; settings: ThemeSettings }
  | { type: 'REMOVE_THEME' }
  | { type: 'SYNC_THEME' }
  | { type: 'PET_REACT'; message: string };