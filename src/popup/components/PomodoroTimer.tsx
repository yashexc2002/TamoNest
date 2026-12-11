import { useEffect, useState } from 'react';
import { Play, Pause, RotateCcw, Flame, Coffee } from 'lucide-react';
import { REMINDER_INTERVALS_MINUTES } from '../../shared/constants/alarms';
import { DEFAULT_STORAGE } from '../../shared/storage/storage';
import type {
  BackgroundMessage,
  BackgroundResponse,
  PomodoroMode,
  PomodoroState,
} from '../../shared/types';

const MODE_DURATIONS: Record<PomodoroMode, number> = {
  focus: REMINDER_INTERVALS_MINUTES.FOCUS * 60,
  break: REMINDER_INTERVALS_MINUTES.BREAK * 60,
};

function formatTime(totalSeconds: number): string {
  const safeSeconds = Math.max(0, totalSeconds);
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function computeRemainingSeconds(state: PomodoroState): number {
  if (!state.isRunning || !state.endTime) {
    return state.timeLeftSeconds;
  }
  return Math.max(0, Math.ceil((state.endTime - Date.now()) / 1000));
}

async function sendBackgroundCommand(
  message: BackgroundMessage
): Promise<BackgroundResponse | undefined> {
  return (await chrome.runtime.sendMessage(message)) as
    | BackgroundResponse
    | undefined;
}

export default function PomodoroTimer() {
  const [pomodoro, setPomodoro] = useState<PomodoroState>(
    DEFAULT_STORAGE.pomodoroState
  );
  const [displaySeconds, setDisplaySeconds] = useState<number>(
    DEFAULT_STORAGE.pomodoroState.timeLeftSeconds
  );

  const totalDuration = MODE_DURATIONS[pomodoro.mode];
  const progressPercent = Math.min(
    100,
    Math.max(
      0,
      Math.round(((totalDuration - displaySeconds) / totalDuration) * 100)
    )
  );

  // 1. Popup open hote hi Background se fresh state lao + storage changes suno
  useEffect(() => {
    let isMounted = true;

    async function syncFromBackground() {
      const response = await sendBackgroundCommand({ type: 'GET_STATE' });
      if (!isMounted || !response?.pomodoroState) return;

      setPomodoro(response.pomodoroState);
      setDisplaySeconds(computeRemainingSeconds(response.pomodoroState));
    }

    void syncFromBackground();

    const handleStorageChange = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string
    ) => {
      if (areaName === 'local' && changes.pomodoroState?.newValue) {
        const updated = changes.pomodoroState.newValue as PomodoroState;
        setPomodoro(updated);
        setDisplaySeconds(computeRemainingSeconds(updated));
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);

    return () => {
      isMounted = false;
      chrome.storage.onChanged.removeListener(handleStorageChange);
    };
  }, []);

  // 2. Sirf UI digits refresh karne ke liye lightweight display tick
  useEffect(() => {
    if (!pomodoro.isRunning || !pomodoro.endTime) return;

    setDisplaySeconds(computeRemainingSeconds(pomodoro));

    const tickId = window.setInterval(() => {
      setDisplaySeconds(computeRemainingSeconds(pomodoro));
    }, 500);

    return () => window.clearInterval(tickId);
  }, [pomodoro]);

  const handleToggleRun = async () => {
    const command: BackgroundMessage = pomodoro.isRunning
      ? { type: 'PAUSE_POMODORO' }
      : {
          type: 'START_POMODORO',
          mode: pomodoro.mode,
          durationSeconds:
            displaySeconds > 0 ? displaySeconds : MODE_DURATIONS[pomodoro.mode],
        };

    const response = await sendBackgroundCommand(command);
    if (response?.pomodoroState) {
      setPomodoro(response.pomodoroState);
      setDisplaySeconds(computeRemainingSeconds(response.pomodoroState));
    }
  };

  const handleSwitchMode = async (nextMode: PomodoroMode) => {
    const response = await sendBackgroundCommand({
      type: 'RESET_POMODORO',
      mode: nextMode,
    });
    if (response?.pomodoroState) {
      setPomodoro(response.pomodoroState);
      setDisplaySeconds(computeRemainingSeconds(response.pomodoroState));
    }
  };

  const handleReset = async () => {
    const response = await sendBackgroundCommand({
      type: 'RESET_POMODORO',
      mode: pomodoro.mode,
    });
    if (response?.pomodoroState) {
      setPomodoro(response.pomodoroState);
      setDisplaySeconds(computeRemainingSeconds(response.pomodoroState));
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Mode Switcher: Focus (25m) vs Break (5m) */}
      <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-800 bg-slate-900/70 p-1">
        <button
          type="button"
          onClick={() => void handleSwitchMode('focus')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition ${
            pomodoro.mode === 'focus'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Flame className="h-3.5 w-3.5" />
          Focus (25m)
        </button>

        <button
          type="button"
          onClick={() => void handleSwitchMode('break')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition ${
            pomodoro.mode === 'break'
              ? 'bg-emerald-600 text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Coffee className="h-3.5 w-3.5" />
          Break (5m)
        </button>
      </div>

      {/* Timer Display Card */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 text-center">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
          {pomodoro.mode === 'focus' ? 'Deep Focus Session' : 'Short Break Time'}
        </p>

        <p className="mt-2 font-mono text-5xl font-bold tracking-tight text-slate-50">
          {formatTime(displaySeconds)}
        </p>

        {/* Progress Bar */}
        <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              pomodoro.mode === 'focus' ? 'bg-indigo-500' : 'bg-emerald-500'
            }`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Action Buttons */}
        <div className="mt-5 flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleToggleRun()}
            className={`flex items-center gap-1.5 rounded-lg px-5 py-2 text-xs font-semibold text-white transition ${
              pomodoro.isRunning
                ? 'bg-amber-600 hover:bg-amber-500'
                : 'bg-indigo-600 hover:bg-indigo-500'
            }`}
          >
            {pomodoro.isRunning ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                Start
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleReset()}
            title="Reset timer"
            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-700 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Session Counter & XP Info */}
      <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/50 px-3.5 py-2.5 text-xs">
        <span className="text-slate-400">
          Sessions Today:{' '}
          <strong className="text-slate-100">{pomodoro.completedSessions}</strong>
        </span>
        <span className="rounded-md bg-indigo-500/15 px-2 py-0.5 text-[11px] font-medium text-indigo-300">
          +25 XP / focus
        </span>
      </div>
    </div>
  );
}