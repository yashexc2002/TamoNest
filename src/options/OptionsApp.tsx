import { useEffect, useState, type FormEvent } from 'react';
import {
  Sparkles,
  LogIn,
  LogOut,
  CloudUpload,
  CloudDownload,
  Globe,
  Trash2,
  Save,
  Lock,
  Bell,
  Droplets,
  Eye,
} from 'lucide-react';
import { PLAN_LIMITS } from '../shared/config/planLimits';
import { FREE_THEMES } from '../shared/constants/themes';
import {
  DEFAULT_STORAGE,
  getStorageValue,
  setStorageValue,
} from '../shared/storage/storage';
import type {
  AccountState,
  BackgroundMessage,
  BackgroundResponse,
  PetState,
  ReminderSettings,
  WebsiteProfiles,
} from '../shared/types';

const PET_EVOLUTION_EMOJI: Record<number, string> = {
  1: '🐣',
  2: '🐥',
  3: '🦉',
  4: '🦅',
  5: '🐉',
};

const WATER_INTERVAL_OPTIONS = [30, 45, 60, 90];
const EYE_INTERVAL_OPTIONS = [15, 20, 30, 45];

async function sendBgMessage(
  message: BackgroundMessage
): Promise<BackgroundResponse> {
  return (await chrome.runtime.sendMessage(message)) as BackgroundResponse;
}

export default function OptionsApp() {
  const [account, setAccount] = useState<AccountState>(
    DEFAULT_STORAGE.accountState
  );
  const [pet, setPet] = useState<PetState>(DEFAULT_STORAGE.petState);
  const [petNameInput, setPetNameInput] = useState<string>(
    DEFAULT_STORAGE.petState.name
  );
  const [profiles, setProfiles] = useState<WebsiteProfiles>({});
  const [reminders, setReminders] = useState<ReminderSettings>(
    DEFAULT_STORAGE.reminderSettings
  );

  // Login form states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const plan = account.plan;
  const isPro = plan === 'premium';
  const maxProfiles = PLAN_LIMITS[plan].maxWebsiteProfiles;
  const canCloudSync = PLAN_LIMITS[plan].cloudSync;
  const profileEntries = Object.entries(profiles);

  useEffect(() => {
    let isMounted = true;

    async function loadAll() {
      const [savedAccount, savedPet, savedProfiles, savedReminders] =
        await Promise.all([
          getStorageValue('accountState'),
          getStorageValue('petState'),
          getStorageValue('websiteProfiles'),
          getStorageValue('reminderSettings'),
        ]);

      if (!isMounted) return;
      setAccount(savedAccount);
      setPet(savedPet);
      setPetNameInput(savedPet.name);
      setProfiles(savedProfiles);
      setReminders(savedReminders);
    }

    void loadAll();

    const handleStorageChange = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string
    ) => {
      if (areaName !== 'local') return;
      if (changes.accountState?.newValue) {
        setAccount(changes.accountState.newValue as AccountState);
      }
      if (changes.petState?.newValue) {
        const updatedPet = changes.petState.newValue as PetState;
        setPet(updatedPet);
        setPetNameInput(updatedPet.name);
      }
      if (changes.websiteProfiles?.newValue) {
        setProfiles(changes.websiteProfiles.newValue as WebsiteProfiles);
      }
      if (changes.reminderSettings?.newValue) {
        setReminders(changes.reminderSettings.newValue as ReminderSettings);
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);

    return () => {
      isMounted = false;
      chrome.storage.onChanged.removeListener(handleStorageChange);
    };
  }, []);

  const showNotice = (type: 'success' | 'error', text: string) => {
    setStatusMessage({ type, text });
  };

  const handleLogin = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusyAction('login');
    setStatusMessage(null);

    const res = await sendBgMessage({
      type: 'AUTH_LOGIN',
      email,
      password,
    });

    setBusyAction(null);

    if (!res.ok) {
      showNotice('error', res.error ?? 'Login failed.');
      return;
    }

    setEmail('');
    setPassword('');
    showNotice('success', `Signed in as ${res.accountState?.email}!`);
  };

  const handleLogout = async () => {
    setBusyAction('logout');
    setStatusMessage(null);

    const res = await sendBgMessage({ type: 'AUTH_LOGOUT' });
    setBusyAction(null);

    if (res.ok) {
      showNotice('success', 'Signed out. Switched back to Free local mode.');
    }
  };

  const handleCloudSync = async (action: 'SYNC_PUSH' | 'SYNC_PULL') => {
    setBusyAction(action);
    setStatusMessage(null);

    const res = await sendBgMessage({ type: action });
    setBusyAction(null);

    if (!res.ok) {
      showNotice('error', res.error ?? 'Sync failed.');
      return;
    }

    showNotice(
      'success',
      action === 'SYNC_PUSH'
        ? 'Cloud backup saved successfully!'
        : 'Cloud backup restored to this browser!'
    );
  };

  const handleSavePetName = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleaned = petNameInput.trim();
    if (!cleaned) return;

    await setStorageValue('petState', { ...pet, name: cleaned });
    showNotice('success', `Pet renamed to "${cleaned}"!`);
  };

  const handleDeleteProfile = async (hostname: string) => {
    const nextProfiles: WebsiteProfiles = { ...profiles };
    delete nextProfiles[hostname];
    await setStorageValue('websiteProfiles', nextProfiles);
    showNotice('success', `Removed saved theme profile for ${hostname}.`);
  };

  const handleUpdateReminders = async (nextReminders: ReminderSettings) => {
    setReminders(nextReminders);
    const res = await sendBgMessage({
      type: 'UPDATE_REMINDERS',
      settings: nextReminders,
    });

    if (res.ok) {
      showNotice('success', 'Smart Reminder schedules updated!');
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 px-6 py-8 text-slate-100">
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        {/* Top Header */}
        <header className="flex items-center justify-between border-b border-slate-800 pb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-400">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold tracking-wide">
                  TamoNest Settings
                </h1>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${
                    isPro
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {isPro ? 'Pro' : 'Free'}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Manage your account, cloud backup, virtual pet, reminders, and
                website profiles.
              </p>
            </div>
          </div>
        </header>

        {/* Global Status Toast */}
        {statusMessage && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs font-medium ${
              statusMessage.type === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
            }`}
          >
            {statusMessage.text}
          </div>
        )}

        {/* Section 1: Account & Cloud Sync */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="text-sm font-semibold text-slate-100">
            Account & Cloud Sync
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Free users can use TamoNest completely offline. Sign in to unlock
            Premium Cloud Backup & Sync.
          </p>

          {!account.authToken ? (
            <form
              onSubmit={(e) => void handleLogin(e)}
              className="mt-4 flex flex-col gap-3 sm:flex-row"
            >
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email (try pro@tamonest.app)"
                className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-indigo-500"
              />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 6 chars)"
                className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={busyAction === 'login'}
                className="flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
              >
                <LogIn className="h-3.5 w-3.5" />
                {busyAction === 'login' ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          ) : (
            <div className="mt-4 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3">
                <div>
                  <p className="text-xs font-semibold text-slate-100">
                    {account.email}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Last synced:{' '}
                    {account.lastSyncedAt
                      ? new Date(account.lastSyncedAt).toLocaleString()
                      : 'Never'}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={busyAction === 'logout'}
                  onClick={() => void handleLogout()}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </div>

              {canCloudSync ? (
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleCloudSync('SYNC_PUSH')}
                    className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
                  >
                    <CloudUpload className="h-3.5 w-3.5" />
                    {busyAction === 'SYNC_PUSH'
                      ? 'Backing up...'
                      : 'Backup to Cloud'}
                  </button>

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleCloudSync('SYNC_PULL')}
                    className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
                  >
                    <CloudDownload className="h-3.5 w-3.5" />
                    {busyAction === 'SYNC_PULL'
                      ? 'Restoring...'
                      : 'Restore from Cloud'}
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Upgrade to TamoNest Premium to enable Cloud Backup & Sync.
                  </span>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Section 2: Smart Reminders */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Smart Reminders
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Stay healthy and focused with background desktop notifications.
              </p>
            </div>
            {!isPro && (
              <span className="flex items-center gap-1 rounded-md bg-amber-500/10 px-2 py-1 text-[11px] font-medium text-amber-300">
                <Lock className="h-3 w-3" />
                Custom intervals (Pro)
              </span>
            )}
          </div>

          <div className="mt-4 flex flex-col gap-3">
            {/* Water Reminder Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3">
              <div className="flex items-center gap-3">
                <Droplets className="h-4 w-4 text-sky-400" />
                <div>
                  <p className="text-xs font-semibold text-slate-100">
                    Water Reminder
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Hydration alert every {reminders.waterIntervalMinutes} min
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <select
                  disabled={!isPro || !reminders.waterEnabled}
                  value={reminders.waterIntervalMinutes}
                  onChange={(e) =>
                    void handleUpdateReminders({
                      ...reminders,
                      waterIntervalMinutes: Number(e.target.value),
                    })
                  }
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 outline-none disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {WATER_INTERVAL_OPTIONS.map((mins) => (
                    <option key={mins} value={mins}>
                      Every {mins}m
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() =>
                    void handleUpdateReminders({
                      ...reminders,
                      waterEnabled: !reminders.waterEnabled,
                    })
                  }
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                    reminders.waterEnabled
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {reminders.waterEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>

            {/* Eye-Rest Reminder Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3">
              <div className="flex items-center gap-3">
                <Eye className="h-4 w-4 text-emerald-400" />
                <div>
                  <p className="text-xs font-semibold text-slate-100">
                    Eye-Rest Reminder (20-20-20)
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Look away alert every {reminders.eyeRestIntervalMinutes} min
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <select
                  disabled={!isPro || !reminders.eyeRestEnabled}
                  value={reminders.eyeRestIntervalMinutes}
                  onChange={(e) =>
                    void handleUpdateReminders({
                      ...reminders,
                      eyeRestIntervalMinutes: Number(e.target.value),
                    })
                  }
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 outline-none disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {EYE_INTERVAL_OPTIONS.map((mins) => (
                    <option key={mins} value={mins}>
                      Every {mins}m
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() =>
                    void handleUpdateReminders({
                      ...reminders,
                      eyeRestEnabled: !reminders.eyeRestEnabled,
                    })
                  }
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                    reminders.eyeRestEnabled
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {reminders.eyeRestEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>

            {/* Pomodoro Break Notification Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3">
              <div className="flex items-center gap-3">
                <Bell className="h-4 w-4 text-indigo-400" />
                <div>
                  <p className="text-xs font-semibold text-slate-100">
                    Pomodoro Break Notifications
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Desktop alert when a focus or break session finishes
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  void handleUpdateReminders({
                    ...reminders,
                    pomodoroNotifications: !reminders.pomodoroNotifications,
                  })
                }
                className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                  reminders.pomodoroNotifications
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {reminders.pomodoroNotifications ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>
        </section>

        {/* Section 3: Virtual Pet Profile */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="text-sm font-semibold text-slate-100">Virtual Pet</h2>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-500/20 text-2xl">
                {PET_EVOLUTION_EMOJI[pet.level] ?? '🐉'}
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-100">
                  {pet.name} • Level {pet.level}
                </p>
                <p className="text-xs text-slate-400">
                  Total XP: {pet.xp} • Mood: {pet.mood}
                </p>
              </div>
            </div>

            <form
              onSubmit={(e) => void handleSavePetName(e)}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                maxLength={24}
                value={petNameInput}
                onChange={(e) => setPetNameInput(e.target.value)}
                placeholder="Rename your pet..."
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
              >
                <Save className="h-3.5 w-3.5" />
                Save
              </button>
            </form>
          </div>
        </section>

        {/* Section 4: Saved Website Profiles */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Saved Website Profiles
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Custom themes automatically applied when you visit these sites.
              </p>
            </div>
            <span className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-300">
              {profileEntries.length} /{' '}
              {maxProfiles === Infinity ? '∞' : maxProfiles}
            </span>
          </div>

          {profileEntries.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-slate-800 py-6 text-center text-xs text-slate-500">
              No saved website profiles yet. Open any website and click "Save
              Site" in the TamoNest Popup Themes tab.
            </p>
          ) : (
            <div className="mt-4 flex flex-col gap-2">
              {profileEntries.map(([hostname, theme]) => {
                const preset =
                  FREE_THEMES.find((t) => t.id === theme.activeThemeId) ??
                  FREE_THEMES[0];

                return (
                  <div
                    key={hostname}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-2.5"
                  >
                    <div className="flex items-center gap-3">
                      <Globe className="h-4 w-4 text-indigo-400" />
                      <div>
                        <p className="text-xs font-semibold text-slate-100">
                          {hostname}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {preset.name} • {theme.mode} mode •{' '}
                          {theme.enabled ? 'Active' : 'Paused'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className="h-4 w-4 rounded-full border border-white/20"
                        style={{ backgroundColor: theme.customAccent }}
                        title={theme.customAccent}
                      />
                      <button
                        type="button"
                        onClick={() => void handleDeleteProfile(hostname)}
                        title="Delete profile"
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}