import { useEffect, useState } from 'react';
import { Droplets, Eye, Lock } from 'lucide-react';
import type { PlanTier } from '../../shared/config/planLimits';
import { DEFAULT_STORAGE, getStorageValue } from '../../shared/storage/storage';
import type {
  BackgroundMessage,
  BackgroundResponse,
  ReminderSettings,
} from '../../shared/types';

interface SmartRemindersProps {
  plan?: PlanTier;
}

const WATER_INTERVAL_OPTIONS = [30, 45, 60, 90];
const EYE_INTERVAL_OPTIONS = [15, 20, 30, 45];

async function sendReminderUpdate(
  settings: ReminderSettings
): Promise<BackgroundResponse | undefined> {
  const message: BackgroundMessage = {
    type: 'UPDATE_REMINDERS',
    settings,
  };
  return (await chrome.runtime.sendMessage(message)) as
    | BackgroundResponse
    | undefined;
}

export default function SmartReminders({ plan = 'free' }: SmartRemindersProps) {
  const [reminders, setReminders] = useState<ReminderSettings>(
    DEFAULT_STORAGE.reminderSettings
  );

  const isPro = plan === 'premium';

  useEffect(() => {
    let isMounted = true;

    async function loadReminders() {
      const saved = await getStorageValue('reminderSettings');
      if (isMounted) {
        setReminders(saved);
      }
    }

    void loadReminders();

    const handleStorageChange = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string
    ) => {
      if (areaName === 'local' && changes.reminderSettings?.newValue) {
        setReminders(changes.reminderSettings.newValue as ReminderSettings);
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);

    return () => {
      isMounted = false;
      chrome.storage.onChanged.removeListener(handleStorageChange);
    };
  }, []);

  const handleUpdate = async (next: ReminderSettings) => {
    setReminders(next);
    await sendReminderUpdate(next);
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
      {/* Section Header */}
      <div className="mb-2.5 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Smart Reminders
        </span>
        {!isPro && (
          <span className="flex items-center gap-1 text-[10px] font-medium text-amber-300">
            <Lock className="h-2.5 w-2.5" />
            Intervals (Pro)
          </span>
        )}
      </div>

      <div className="flex flex-col gap-2">
        {/* Water Reminder Row */}
        <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-950/60 px-2.5 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <Droplets className="h-3.5 w-3.5 shrink-0 text-sky-400" />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-100">
                Water Reminder
              </p>
              <p className="text-[10px] text-slate-400">
                Every {reminders.waterIntervalMinutes} min
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <select
              aria-label="Water reminder interval"
              disabled={!isPro || !reminders.waterEnabled}
              value={reminders.waterIntervalMinutes}
              onChange={(e) =>
                void handleUpdate({
                  ...reminders,
                  waterIntervalMinutes: Number(e.target.value),
                })
              }
              className="rounded-md border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[11px] text-slate-200 outline-none disabled:cursor-not-allowed disabled:opacity-45"
            >
              {WATER_INTERVAL_OPTIONS.map((mins) => (
                <option key={mins} value={mins}>
                  {mins}m
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() =>
                void handleUpdate({
                  ...reminders,
                  waterEnabled: !reminders.waterEnabled,
                })
              }
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition ${
                reminders.waterEnabled
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {reminders.waterEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        {/* Eye-Rest Reminder (20-20-20) Row */}
        <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-950/60 px-2.5 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <Eye className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-100">
                Eye-Rest (20-20-20)
              </p>
              <p className="text-[10px] text-slate-400">
                Every {reminders.eyeRestIntervalMinutes} min
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <select
              aria-label="Eye-rest reminder interval"
              disabled={!isPro || !reminders.eyeRestEnabled}
              value={reminders.eyeRestIntervalMinutes}
              onChange={(e) =>
                void handleUpdate({
                  ...reminders,
                  eyeRestIntervalMinutes: Number(e.target.value),
                })
              }
              className="rounded-md border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[11px] text-slate-200 outline-none disabled:cursor-not-allowed disabled:opacity-45"
            >
              {EYE_INTERVAL_OPTIONS.map((mins) => (
                <option key={mins} value={mins}>
                  {mins}m
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() =>
                void handleUpdate({
                  ...reminders,
                  eyeRestEnabled: !reminders.eyeRestEnabled,
                })
              }
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition ${
                reminders.eyeRestEnabled
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {reminders.eyeRestEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}