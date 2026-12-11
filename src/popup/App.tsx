import { useEffect, useState } from 'react';
import { Timer, CheckSquare, Palette, Sparkles, Settings } from 'lucide-react';
import PomodoroTimer from './components/PomodoroTimer';
import QuickTasks from './components/QuickTasks';
import SmartReminders from './components/SmartReminders';
import ThemeStudio from './components/ThemeStudio';
import { PLAN_LIMITS } from '../shared/config/planLimits';
import { XP_REWARDS } from '../shared/constants/alarms';
import { DEFAULT_STORAGE, getStorageValue } from '../shared/storage/storage';
import type { AccountState, PetState } from '../shared/types';

type TabId = 'focus' | 'tasks' | 'themes';

const TABS: { id: TabId; label: string; icon: typeof Timer }[] = [
  { id: 'focus', label: 'Focus', icon: Timer },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'themes', label: 'Themes', icon: Palette },
];

const PET_EVOLUTION_EMOJI: Record<number, string> = {
  1: '🐣',
  2: '🐥',
  3: '🦉',
  4: '🦅',
  5: '🐉',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('focus');
  const [pet, setPet] = useState<PetState>(DEFAULT_STORAGE.petState);
  const [account, setAccount] = useState<AccountState>(
    DEFAULT_STORAGE.accountState
  );

  const plan = account.plan;
  const maxLevel = PLAN_LIMITS[plan].maxPetEvolutionLevel;
  const isMaxLevel = pet.level >= maxLevel;
  const xpInCurrentLevel = pet.xp % XP_REWARDS.LEVEL_UP_THRESHOLD;
  const xpProgressPercent = isMaxLevel
    ? 100
    : Math.round((xpInCurrentLevel / XP_REWARDS.LEVEL_UP_THRESHOLD) * 100);
  const petEmoji = PET_EVOLUTION_EMOJI[pet.level] ?? '🐉';

  useEffect(() => {
    let isMounted = true;

    async function loadInitialData() {
      const [savedPet, savedAccount] = await Promise.all([
        getStorageValue('petState'),
        getStorageValue('accountState'),
      ]);

      if (!isMounted) return;
      setPet(savedPet);
      setAccount(savedAccount);
    }

    void loadInitialData();

    const handleStorageChange = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string
    ) => {
      if (areaName !== 'local') return;

      if (changes.petState?.newValue) {
        setPet(changes.petState.newValue as PetState);
      }
      if (changes.accountState?.newValue) {
        setAccount(changes.accountState.newValue as AccountState);
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);

    return () => {
      isMounted = false;
      chrome.storage.onChanged.removeListener(handleStorageChange);
    };
  }, []);

  const handleOpenSettings = () => {
    void chrome.runtime.openOptionsPage();
  };

  return (
    <div className="flex min-h-[460px] w-[360px] flex-col bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-400">
            <Sparkles className="h-4 w-4" />
          </div>
          <span className="text-base font-bold tracking-wide">TamoNest</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
              plan === 'premium'
                ? 'bg-amber-500/20 text-amber-300'
                : 'bg-slate-800 text-slate-300'
            }`}
          >
            {plan === 'premium' ? 'Pro' : 'Free'}
          </span>
        </div>

        <button
          type="button"
          onClick={handleOpenSettings}
          title="Open TamoNest Settings"
          className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
        >
          <Settings className="h-4 w-4" />
        </button>
      </header>

      {/* Live Virtual Pet Status Strip */}
      <section className="mx-4 mt-3 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-500/20 text-lg">
              {petEmoji}
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-100">
                {pet.name} • Lvl {pet.level}
              </p>
              <p className="text-[11px] text-slate-400">
                {isMaxLevel
                  ? `${pet.xp} XP • Max ${plan === 'premium' ? 'Pro' : 'Free'} Evolution`
                  : `${xpInCurrentLevel} / ${XP_REWARDS.LEVEL_UP_THRESHOLD} XP to evolve`}
              </p>
            </div>
          </div>
          <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium capitalize text-emerald-400">
            {pet.mood}
          </span>
        </div>

        {/* Pet XP Bar */}
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-emerald-400 transition-all duration-300"
            style={{ width: `${xpProgressPercent}%` }}
          />
        </div>
      </section>

      {/* Tab Navigation */}
      <nav className="mx-4 mt-3 grid grid-cols-3 gap-1 rounded-xl bg-slate-900 p-1">
        {TABS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition ${
                isActive
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          );
        })}
      </nav>

      {/* Active Tab Content Area */}
      <main className="flex-1 p-4">
        {activeTab === 'focus' && (
          <div className="flex flex-col gap-3">
            <PomodoroTimer />
            <SmartReminders plan={plan} />
          </div>
        )}
        {activeTab === 'tasks' && <QuickTasks plan={plan} />}
        {activeTab === 'themes' && <ThemeStudio plan={plan} />}
      </main>
    </div>
  );
}