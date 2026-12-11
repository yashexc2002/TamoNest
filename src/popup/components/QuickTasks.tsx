import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2, Check, Lock } from 'lucide-react';
import { PLAN_LIMITS, type PlanTier } from '../../shared/config/planLimits';
import { XP_REWARDS } from '../../shared/constants/alarms';
import {
  addPetXp,
  getStorageValue,
  setStorageValue,
} from '../../shared/storage/storage';
import type { Task } from '../../shared/types';

interface QuickTasksProps {
  plan?: PlanTier;
}

export default function QuickTasks({ plan = 'free' }: QuickTasksProps) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [xpToast, setXpToast] = useState<string>('');

  const maxActiveTasks = PLAN_LIMITS[plan].maxActiveTasks;
  const activeCount = tasks.filter((task) => !task.completed).length;
  const completedCount = tasks.length - activeCount;
  const progressPercent =
    tasks.length === 0 ? 0 : Math.round((completedCount / tasks.length) * 100);
  const isLimitReached = activeCount >= maxActiveTasks;

  useEffect(() => {
    let isMounted = true;

    async function loadTasks() {
      const savedTasks = await getStorageValue('tasks');
      if (isMounted) {
        setTasks(savedTasks);
      }
    }

    void loadTasks();

    return () => {
      isMounted = false;
    };
  }, []);

  const persistTasks = async (nextTasks: Task[]) => {
    setTasks(nextTasks);
    await setStorageValue('tasks', nextTasks);
  };

  const handleAddTask = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = inputValue.trim();

    if (!trimmed || isLimitReached) return;

    const newTask: Task = {
      id: crypto.randomUUID(),
      title: trimmed,
      completed: false,
      xpAwarded: false,
      createdAt: Date.now(),
    };

    void persistTasks([newTask, ...tasks]);
    setInputValue('');
  };

  const handleToggleTask = async (id: string) => {
    let shouldAwardXp = false;

    const nextTasks = tasks.map((task) => {
      if (task.id !== id) return task;

      const nextCompleted = !task.completed;
      if (nextCompleted && !task.xpAwarded) {
        shouldAwardXp = true;
      }

      return {
        ...task,
        completed: nextCompleted,
        xpAwarded: task.xpAwarded || nextCompleted,
      };
    });

    await persistTasks(nextTasks);

    if (shouldAwardXp) {
      await addPetXp(XP_REWARDS.TASK_COMPLETE, plan);
      setXpToast(`+${XP_REWARDS.TASK_COMPLETE} XP earned!`);
      window.setTimeout(() => setXpToast(''), 1800);
    }
  };

  const handleDeleteTask = (id: string) => {
    const nextTasks = tasks.filter((task) => task.id !== id);
    void persistTasks(nextTasks);
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Header & Progress Bar */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-200">Daily Progress</span>
          <span className="text-slate-400">
            Active: {activeCount} /{' '}
            {maxActiveTasks === Infinity ? '∞' : maxActiveTasks}
          </span>
        </div>

        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-indigo-500 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <div className="mt-1.5 flex items-center justify-between text-[11px]">
          <span className="text-slate-400">
            {completedCount} of {tasks.length} completed ({progressPercent}%)
          </span>
          {xpToast && (
            <span className="font-semibold text-emerald-400">{xpToast}</span>
          )}
        </div>
      </div>

      {/* Add Task Form */}
      <form onSubmit={handleAddTask} className="flex gap-2">
        <input
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          disabled={isLimitReached}
          placeholder={
            isLimitReached ? 'Free limit reached (5 active)' : 'Add a quick task...'
          }
          className="flex-1 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={isLimitReached || !inputValue.trim()}
          className="flex items-center justify-center rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus className="h-4 w-4" />
        </button>
      </form>

      {/* Free Tier Limit Banner */}
      {isLimitReached && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-300">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          <span>
            Free limit: 5 active tasks. Complete one or upgrade to TamoNest
            Premium for unlimited tasks.
          </span>
        </div>
      )}

      {/* Task List */}
      <div className="flex max-h-[170px] flex-col gap-1.5 overflow-y-auto pr-0.5">
        {tasks.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            No tasks yet. Add your first task to start earning XP!
          </p>
        ) : (
          tasks.map((task) => (
            <div
              key={task.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-900/50 px-2.5 py-2"
            >
              <button
                type="button"
                onClick={() => void handleToggleTask(task.id)}
                className="flex flex-1 items-center gap-2.5 text-left"
              >
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                    task.completed
                      ? 'border-emerald-500 bg-emerald-500 text-slate-950'
                      : 'border-slate-600 hover:border-indigo-400'
                  }`}
                >
                  {task.completed && <Check className="h-3 w-3 stroke-[3]" />}
                </span>
                <span
                  className={`text-xs ${
                    task.completed
                      ? 'text-slate-500 line-through'
                      : 'text-slate-200'
                  }`}
                >
                  {task.title}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleDeleteTask(task.id)}
                title="Delete task"
                className="rounded p-1 text-slate-500 transition hover:bg-slate-800 hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}