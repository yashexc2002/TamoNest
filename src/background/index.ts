import {
  pullCloudSnapshot,
  pushCloudSnapshot,
} from '../shared/api/apiClient';
import { loginAccount, logoutAccount } from '../shared/api/authClient';
import { PLAN_LIMITS } from '../shared/config/planLimits';
import {
  ALARM_NAMES,
  REMINDER_INTERVALS_MINUTES,
  XP_REWARDS,
} from '../shared/constants/alarms';
import {
  addPetXp,
  applySyncSnapshot,
  DEFAULT_STORAGE,
  exportSyncSnapshot,
  getStorageValue,
  setStorageValue,
} from '../shared/storage/storage';
import { isValidSyncSnapshot } from '../shared/utils/security';
import type {
  AccountState,
  BackgroundMessage,
  BackgroundResponse,
  ContentMessage,
  PomodoroState,
  ReminderSettings,
} from '../shared/types';

// Temporary 1x1 PNG fallback jab tak hum real branded icons add nahi karte
const FALLBACK_NOTIFICATION_ICON =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

async function syncReminderAlarms(settings: ReminderSettings): Promise<void> {
  if (settings.waterEnabled) {
    await chrome.alarms.create(ALARM_NAMES.WATER_REMINDER, {
      periodInMinutes: Math.max(1, settings.waterIntervalMinutes),
    });
  } else {
    await chrome.alarms.clear(ALARM_NAMES.WATER_REMINDER);
  }

  if (settings.eyeRestEnabled) {
    await chrome.alarms.create(ALARM_NAMES.EYE_REST_REMINDER, {
      periodInMinutes: Math.max(1, settings.eyeRestIntervalMinutes),
    });
  } else {
    await chrome.alarms.clear(ALARM_NAMES.EYE_REST_REMINDER);
  }
}

function showNotification(id: string, title: string, message: string): void {
  chrome.notifications.create(id, {
    type: 'basic',
    iconUrl: FALLBACK_NOTIFICATION_ICON,
    title,
    message,
    priority: 1,
  });
}

async function notifyActiveWebTab(message: ContentMessage): Promise<void> {
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      lastFocusedWindow: true,
    });

    if (!tab?.id || !tab.url?.startsWith('http')) return;
    await chrome.tabs.sendMessage(tab.id, message);
  } catch {
    // Tab internal page ho ya content script loaded na ho toh quietly skip karein
  }
}

async function handlePomodoroComplete(): Promise<void> {
  const [current, reminders] = await Promise.all([
    getStorageValue('pomodoroState'),
    getStorageValue('reminderSettings'),
  ]);

  await chrome.alarms.clear(ALARM_NAMES.POMODORO);

  if (current.mode === 'focus') {
    const nextSessions = current.completedSessions + 1;
    const breakSeconds = REMINDER_INTERVALS_MINUTES.BREAK * 60;

    const updatedTimer: PomodoroState = {
      mode: 'break',
      timeLeftSeconds: breakSeconds,
      isRunning: false,
      completedSessions: nextSessions,
      endTime: null,
    };

    await setStorageValue('pomodoroState', updatedTimer);
    const pet = await addPetXp(XP_REWARDS.FOCUS_SESSION);

    if (reminders.pomodoroNotifications) {
      showNotification(
        `focus_done_${Date.now()}`,
        'TamoNest — Focus Session Complete!',
        `Great job! +${XP_REWARDS.FOCUS_SESSION} XP earned (${pet.name} Lvl ${pet.level}). Time for a 5-min break.`
      );
    }
  } else {
    const focusSeconds = REMINDER_INTERVALS_MINUTES.FOCUS * 60;

    const updatedTimer: PomodoroState = {
      mode: 'focus',
      timeLeftSeconds: focusSeconds,
      isRunning: false,
      completedSessions: current.completedSessions,
      endTime: null,
    };

    await setStorageValue('pomodoroState', updatedTimer);

    if (reminders.pomodoroNotifications) {
      showNotification(
        `break_done_${Date.now()}`,
        'TamoNest — Break Over!',
        'Ready for your next 25-minute deep focus session?'
      );
    }
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  try {
    console.log('TamoNest Background Service Worker installed & active!');

    const existing = await chrome.storage.local.get([
      'pomodoroState',
      'petState',
      'reminderSettings',
    ]);
    if (!existing.pomodoroState) {
      await setStorageValue('pomodoroState', DEFAULT_STORAGE.pomodoroState);
    }
    if (!existing.petState) {
      await setStorageValue('petState', DEFAULT_STORAGE.petState);
    }
    if (!existing.reminderSettings) {
      await setStorageValue(
        'reminderSettings',
        DEFAULT_STORAGE.reminderSettings
      );
    }

    const savedReminders = await getStorageValue('reminderSettings');
    await syncReminderAlarms(savedReminders);
  } catch (err) {
    console.error('TamoNest onInstalled error:', err);
  }
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  try {
    if (alarm.name === ALARM_NAMES.POMODORO) {
      await handlePomodoroComplete();
      return;
    }

    if (alarm.name === ALARM_NAMES.WATER_REMINDER) {
      showNotification(
        `water_${Date.now()}`,
        'TamoNest — Hydration Reminder',
        'Time to drink a glass of water and stay refreshed!'
      );
      return;
    }

    if (alarm.name === ALARM_NAMES.EYE_REST_REMINDER) {
      showNotification(
        `eye_rest_${Date.now()}`,
        'TamoNest — Eye-Rest Reminder',
        'Look 20 feet away for 20 seconds to relax your eyes.'
      );
    }
  } catch (err) {
    console.error('TamoNest alarm handler error:', err);
  }
});

chrome.runtime.onMessage.addListener(
  (
    message: BackgroundMessage,
    sender,
    sendResponse: (response: BackgroundResponse) => void
  ) => {
    // Security check: sirf TamoNest ke apne components se messages accept karo
    if (sender.id !== chrome.runtime.id) {
      sendResponse({ ok: false, error: 'Unauthorized message sender.' });
      return false;
    }

    (async () => {
      try {
        if (message.type === 'START_POMODORO') {
          const current = await getStorageValue('pomodoroState');
          const safeDuration = Math.max(1, Math.min(7200, message.durationSeconds));
          const endTime = Date.now() + safeDuration * 1000;

          const nextState: PomodoroState = {
            mode: message.mode,
            timeLeftSeconds: safeDuration,
            isRunning: true,
            completedSessions: current.completedSessions,
            endTime,
          };

          await setStorageValue('pomodoroState', nextState);
          await chrome.alarms.create(ALARM_NAMES.POMODORO, { when: endTime });

          void notifyActiveWebTab({
            type: 'PET_REACT',
            message:
              message.mode === 'focus'
                ? 'Focus mode ON! 🔥'
                : 'Break time! Relax ☕',
          });

          sendResponse({ ok: true, pomodoroState: nextState });
          return;
        }

        if (message.type === 'PAUSE_POMODORO') {
          const current = await getStorageValue('pomodoroState');
          const remaining = current.endTime
            ? Math.max(0, Math.ceil((current.endTime - Date.now()) / 1000))
            : current.timeLeftSeconds;

          await chrome.alarms.clear(ALARM_NAMES.POMODORO);

          const pausedState: PomodoroState = {
            ...current,
            timeLeftSeconds: remaining,
            isRunning: false,
            endTime: null,
          };

          await setStorageValue('pomodoroState', pausedState);
          sendResponse({ ok: true, pomodoroState: pausedState });
          return;
        }

        if (message.type === 'RESET_POMODORO') {
          const current = await getStorageValue('pomodoroState');
          const seconds =
            message.mode === 'focus'
              ? REMINDER_INTERVALS_MINUTES.FOCUS * 60
              : REMINDER_INTERVALS_MINUTES.BREAK * 60;

          await chrome.alarms.clear(ALARM_NAMES.POMODORO);

          const resetState: PomodoroState = {
            mode: message.mode,
            timeLeftSeconds: seconds,
            isRunning: false,
            completedSessions: current.completedSessions,
            endTime: null,
          };

          await setStorageValue('pomodoroState', resetState);
          sendResponse({ ok: true, pomodoroState: resetState });
          return;
        }

        if (message.type === 'GET_STATE') {
          const [pomodoroState, petState, accountState] = await Promise.all([
            getStorageValue('pomodoroState'),
            getStorageValue('petState'),
            getStorageValue('accountState'),
          ]);
          sendResponse({ ok: true, pomodoroState, petState, accountState });
          return;
        }

        if (message.type === 'UPDATE_REMINDERS') {
          await setStorageValue('reminderSettings', message.settings);
          await syncReminderAlarms(message.settings);
          sendResponse({ ok: true });
          return;
        }

        if (message.type === 'AUTH_LOGIN') {
          const result = await loginAccount({
            email: message.email,
            password: message.password,
          });

          if (!result.ok || !result.data) {
            sendResponse({ ok: false, error: result.error ?? 'Login failed.' });
            return;
          }

          const nextAccount: AccountState = {
            plan: result.data.plan,
            email: result.data.email,
            authToken: result.data.authToken,
            lastSyncedAt: null,
          };

          await setStorageValue('accountState', nextAccount);
          sendResponse({ ok: true, accountState: nextAccount });
          return;
        }

        if (message.type === 'AUTH_LOGOUT') {
          const current = await getStorageValue('accountState');
          await logoutAccount(current.authToken ?? undefined);

          const loggedOutAccount: AccountState = {
            plan: 'free',
            email: null,
            authToken: null,
            lastSyncedAt: null,
          };

          await setStorageValue('accountState', loggedOutAccount);
          sendResponse({ ok: true, accountState: loggedOutAccount });
          return;
        }

        if (message.type === 'SYNC_PUSH') {
          const account = await getStorageValue('accountState');
          if (!account.authToken) {
            sendResponse({
              ok: false,
              error: 'Please sign in to use Cloud Sync.',
            });
            return;
          }

          if (!PLAN_LIMITS[account.plan].cloudSync) {
            sendResponse({
              ok: false,
              error: 'Cloud Sync is available on TamoNest Premium.',
            });
            return;
          }

          const snapshot = await exportSyncSnapshot();
          const result = await pushCloudSnapshot(snapshot, account.authToken);

          if (!result.ok || !result.data) {
            sendResponse({
              ok: false,
              error: result.error ?? 'Cloud backup failed.',
            });
            return;
          }

          await setStorageValue('accountState', {
            ...account,
            lastSyncedAt: result.data.syncedAt,
          });

          sendResponse({ ok: true, syncedAt: result.data.syncedAt });
          return;
        }

        if (message.type === 'SYNC_PULL') {
          const account = await getStorageValue('accountState');
          if (!account.authToken) {
            sendResponse({
              ok: false,
              error: 'Please sign in to restore from Cloud Sync.',
            });
            return;
          }

          if (!PLAN_LIMITS[account.plan].cloudSync) {
            sendResponse({
              ok: false,
              error: 'Cloud Sync is available on TamoNest Premium.',
            });
            return;
          }

          const result = await pullCloudSnapshot(account.authToken);
          if (!result.ok) {
            sendResponse({
              ok: false,
              error: result.error ?? 'Cloud restore failed.',
            });
            return;
          }

          if (!result.data) {
            sendResponse({ ok: false, error: 'No cloud backup found yet.' });
            return;
          }

          if (!isValidSyncSnapshot(result.data)) {
            sendResponse({
              ok: false,
              error: 'Cloud backup data is corrupted or invalid.',
            });
            return;
          }

          await applySyncSnapshot(result.data);
          const restoredReminders = await getStorageValue('reminderSettings');
          await syncReminderAlarms(restoredReminders);
          sendResponse({ ok: true, syncedAt: result.data.updatedAt });
          return;
        }

        sendResponse({ ok: false, error: 'Unknown background command.' });
      } catch (err) {
        console.error('TamoNest message handler error:', err);
        sendResponse({
          ok: false,
          error: 'An unexpected background error occurred.',
        });
      }
    })();

    return true;
  }
);