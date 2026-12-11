import { useEffect, useRef, useState } from 'react';
import {
  Moon,
  Sun,
  Power,
  Globe,
  Lock,
  Bookmark,
  Trash2,
  Check,
  Type,
} from 'lucide-react';
import { FONT_PRESETS, FREE_THEMES } from '../../shared/constants/themes';
import { PLAN_LIMITS, type PlanTier } from '../../shared/config/planLimits';
import {
  DEFAULT_STORAGE,
  getStorageValue,
  setStorageValue,
} from '../../shared/storage/storage';
import { getActiveTabInfo, sendThemeToActiveTab } from '../../shared/utils/tabs';
import type {
  FontPresetId,
  ThemeMode,
  ThemePreset,
  ThemeSettings,
  WebsiteProfiles,
} from '../../shared/types';

interface ThemeStudioProps {
  plan?: PlanTier;
}

const ACCENT_DEBOUNCE_MS = 120;

export default function ThemeStudio({ plan = 'free' }: ThemeStudioProps) {
  const [settings, setSettings] = useState<ThemeSettings>(
    DEFAULT_STORAGE.themeSettings
  );
  const [websiteProfiles, setWebsiteProfiles] = useState<WebsiteProfiles>({});
  const [currentSite, setCurrentSite] = useState<string>('Detecting site...');
  const [isSiteSupported, setIsSiteSupported] = useState<boolean>(true);
  const [statusNote, setStatusNote] = useState<string>('');

  const accentDebounceRef = useRef<number | null>(null);

  const isPro = plan === 'premium';
  const maxProfiles = PLAN_LIMITS[plan].maxWebsiteProfiles;
  const savedProfileCount = Object.keys(websiteProfiles).length;
  const hasProfileForCurrentSite =
    isSiteSupported && Boolean(websiteProfiles[currentSite]);
  const isProfileLimitReached =
    !hasProfileForCurrentSite && savedProfileCount >= maxProfiles;

  const activeTheme =
    FREE_THEMES.find((theme) => theme.id === settings.activeThemeId) ??
    FREE_THEMES[0];

  useEffect(() => {
    let isMounted = true;

    async function loadThemeState() {
      const [tabInfo, savedProfiles, globalTheme] = await Promise.all([
        getActiveTabInfo(),
        getStorageValue('websiteProfiles'),
        getStorageValue('themeSettings'),
      ]);

      if (!isMounted) return;

      setWebsiteProfiles(savedProfiles);

      if (!tabInfo || !tabInfo.isSupported) {
        setCurrentSite('Browser internal page');
        setIsSiteSupported(false);
        setSettings(globalTheme);
        return;
      }

      setCurrentSite(tabInfo.hostname);
      setIsSiteSupported(true);

      const siteSpecificTheme = savedProfiles[tabInfo.hostname];
      setSettings(siteSpecificTheme ?? globalTheme);
    }

    void loadThemeState();

    return () => {
      isMounted = false;
      if (accentDebounceRef.current !== null) {
        window.clearTimeout(accentDebounceRef.current);
      }
    };
  }, []);

  const clearPendingAccentDebounce = () => {
    if (accentDebounceRef.current !== null) {
      window.clearTimeout(accentDebounceRef.current);
      accentDebounceRef.current = null;
    }
  };

  const persistAndApply = async (nextSettings: ThemeSettings) => {
    if (hasProfileForCurrentSite) {
      const nextProfiles: WebsiteProfiles = {
        ...websiteProfiles,
        [currentSite]: nextSettings,
      };
      setWebsiteProfiles(nextProfiles);
      await setStorageValue('websiteProfiles', nextProfiles);
    } else {
      await setStorageValue('themeSettings', nextSettings);
    }

    if (!isSiteSupported) return;

    const applied = await sendThemeToActiveTab(nextSettings);
    if (!applied) {
      setStatusNote('Refresh this tab once so TamoNest can style it.');
    } else {
      setStatusNote('');
    }
  };

  const updateAndApply = async (nextSettings: ThemeSettings) => {
    clearPendingAccentDebounce();
    setSettings(nextSettings);
    await persistAndApply(nextSettings);
  };

  const handleToggleEnabled = () => {
    void updateAndApply({
      ...settings,
      enabled: !settings.enabled,
    });
  };

  const handleModeChange = (nextMode: ThemeMode) => {
    void updateAndApply({
      ...settings,
      mode: nextMode,
    });
  };

  const handleSelectTheme = (theme: ThemePreset) => {
    void updateAndApply({
      ...settings,
      enabled: true,
      activeThemeId: theme.id,
      mode: theme.mode,
      customAccent: theme.accent,
    });
  };

  const handleAccentChange = (nextAccent: string) => {
    const nextSettings: ThemeSettings = {
      ...settings,
      customAccent: nextAccent,
    };

    setSettings(nextSettings);
    clearPendingAccentDebounce();

    accentDebounceRef.current = window.setTimeout(() => {
      accentDebounceRef.current = null;
      void persistAndApply(nextSettings);
    }, ACCENT_DEBOUNCE_MS);
  };

  const handleFontChange = (nextFont: FontPresetId) => {
    void updateAndApply({
      ...settings,
      fontFamily: nextFont,
    });
  };

  const handleSaveSiteProfile = async () => {
    if (!isSiteSupported || isProfileLimitReached) return;
    clearPendingAccentDebounce();

    const nextProfiles: WebsiteProfiles = {
      ...websiteProfiles,
      [currentSite]: settings,
    };

    setWebsiteProfiles(nextProfiles);
    await setStorageValue('websiteProfiles', nextProfiles);
    await sendThemeToActiveTab(settings);
  };

  const handleRemoveSiteProfile = async () => {
    if (!hasProfileForCurrentSite) return;
    clearPendingAccentDebounce();

    const nextProfiles: WebsiteProfiles = { ...websiteProfiles };
    delete nextProfiles[currentSite];

    setWebsiteProfiles(nextProfiles);
    await setStorageValue('websiteProfiles', nextProfiles);

    const globalTheme = await getStorageValue('themeSettings');
    setSettings(globalTheme);
    await sendThemeToActiveTab(globalTheme);
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Detected Current Website + Save/Remove Profile Action */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/50 px-3 py-2 text-[11px]">
        <span className="flex min-w-0 items-center gap-1.5 text-slate-300">
          <Globe className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
          <strong className="truncate text-slate-100">{currentSite}</strong>
        </span>

        {isSiteSupported ? (
          hasProfileForCurrentSite ? (
            <button
              type="button"
              onClick={() => void handleRemoveSiteProfile()}
              title="Remove saved profile for this site"
              className="flex shrink-0 items-center gap-1 rounded-md bg-rose-500/15 px-2 py-1 text-[10px] font-semibold text-rose-300 transition hover:bg-rose-500/25"
            >
              <Trash2 className="h-3 w-3" />
              Remove Profile
            </button>
          ) : (
            <button
              type="button"
              disabled={isProfileLimitReached}
              onClick={() => void handleSaveSiteProfile()}
              title="Save current theme specifically for this website"
              className="flex shrink-0 items-center gap-1 rounded-md bg-indigo-500/20 px-2 py-1 text-[10px] font-semibold text-indigo-300 transition hover:bg-indigo-500/30 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Bookmark className="h-3 w-3" />
              Save Site
            </button>
          )
        ) : (
          <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">
            Unsupported
          </span>
        )}
      </div>

      {/* Master Toggle + Dark/Light Mode */}
      <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-2.5">
        <button
          type="button"
          disabled={!isSiteSupported}
          onClick={handleToggleEnabled}
          className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
            settings.enabled
              ? 'bg-emerald-500/20 text-emerald-300'
              : 'bg-slate-800 text-slate-400'
          }`}
        >
          <Power className="h-3.5 w-3.5" />
          {settings.enabled ? 'Theme ON' : 'Theme OFF'}
        </button>

        <div className="flex items-center gap-1 rounded-lg bg-slate-950 p-1">
          <button
            type="button"
            disabled={!isSiteSupported || !settings.enabled}
            onClick={() => handleModeChange('dark')}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
              settings.mode === 'dark'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Moon className="h-3 w-3" />
            Dark
          </button>
          <button
            type="button"
            disabled={!isSiteSupported || !settings.enabled}
            onClick={() => handleModeChange('light')}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
              settings.mode === 'light'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sun className="h-3 w-3" />
            Light
          </button>
        </div>
      </div>

      {/* Refresh Hint if Content Script not connected */}
      {statusNote && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-300">
          {statusNote}
        </div>
      )}

      {/* Free Profile Limit Notice */}
      {isProfileLimitReached && (
        <div className="flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-300">
          <Lock className="h-3 w-3 shrink-0" />
          <span>
            Free limit: 3 website profiles reached. Upgrade to Premium for
            unlimited site profiles.
          </span>
        </div>
      )}

      {/* 6 Redesigned Glass & Aurora Themes Grid */}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-300">
            Glass Themes ({FREE_THEMES.length})
          </span>
          <span className="text-[11px] text-slate-500">
            {hasProfileForCurrentSite ? 'Site Profile' : 'Global'} •{' '}
            {activeTheme.name}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {FREE_THEMES.map((theme) => {
            const isSelected =
              theme.id === settings.activeThemeId && settings.enabled;
            return (
              <button
                key={theme.id}
                type="button"
                disabled={!isSiteSupported}
                onClick={() => handleSelectTheme(theme)}
                className={`group relative flex flex-col gap-1.5 overflow-hidden rounded-xl border p-2 text-left transition disabled:cursor-not-allowed disabled:opacity-40 ${
                  isSelected
                    ? 'border-indigo-400 bg-slate-800/90 ring-1 ring-indigo-400/50'
                    : 'border-slate-800 bg-slate-900/50 hover:border-slate-700'
                }`}
              >
                <div
                  className="relative flex h-9 w-full items-center justify-between overflow-hidden rounded-lg border border-white/10 px-2"
                  style={{
                    background: `radial-gradient(circle at 20% 25%, ${theme.glowPrimary}66 0%, transparent 60%), radial-gradient(circle at 85% 80%, ${theme.glowSecondary}55 0%, transparent 60%), linear-gradient(135deg, ${theme.background}, ${theme.backgroundSecondary})`,
                  }}
                >
                  <span
                    className="h-3.5 w-10 rounded-md border border-white/20 backdrop-blur-sm"
                    style={{
                      backgroundColor:
                        theme.mode === 'light'
                          ? 'rgba(255,255,255,0.65)'
                          : 'rgba(255,255,255,0.12)',
                    }}
                  />
                  <span
                    className="h-3.5 w-3.5 rounded-full shadow-sm ring-2 ring-white/20"
                    style={{ backgroundColor: theme.accent }}
                  />
                </div>

                <div className="flex items-center justify-between px-0.5">
                  <div>
                    <p className="text-[11px] font-semibold leading-tight text-slate-100">
                      {theme.name}
                    </p>
                    <p className="text-[10px] leading-tight text-slate-400">
                      {theme.tagline}
                    </p>
                  </div>
                  {isSelected && (
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-indigo-500 text-white">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Accent Color Picker */}
      <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/50 px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-300">
            Accent Color
          </span>
          <span className="font-mono text-[11px] uppercase text-slate-400">
            {settings.customAccent}
          </span>
        </div>
        <input
          type="color"
          value={settings.customAccent}
          disabled={!isSiteSupported || !settings.enabled}
          onChange={(e) => handleAccentChange(e.target.value)}
          className="h-6 w-8 cursor-pointer rounded border border-slate-700 bg-transparent disabled:cursor-not-allowed disabled:opacity-40"
        />
      </div>

      {/* Website Font Selector */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/50 px-3 py-2">
        <span className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
          <Type className="h-3.5 w-3.5 text-indigo-400" />
          Website Font
        </span>
        <select
          aria-label="Website font"
          value={settings.fontFamily ?? 'default'}
          disabled={!isSiteSupported || !settings.enabled}
          onChange={(e) => handleFontChange(e.target.value as FontPresetId)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-100 outline-none focus:border-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {FONT_PRESETS.map((font) => {
            const locked = font.isPro && !isPro;
            return (
              <option key={font.id} value={font.id} disabled={locked}>
                {font.name}
                {locked ? ' (Pro)' : ''}
              </option>
            );
          })}
        </select>
      </div>

      {/* Website Profiles Counter */}
      <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/40 px-3 py-2 text-[11px]">
        <span className="text-slate-300">
          Website Profiles:{' '}
          <strong>
            {savedProfileCount} /{' '}
            {maxProfiles === Infinity ? '∞' : maxProfiles}
          </strong>
        </span>
        <span className="text-slate-400">Per-site font & theme saved</span>
      </div>
    </div>
  );
}