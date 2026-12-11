import { FREE_THEMES } from '../shared/constants/themes';
import { sanitizeHexColor } from '../shared/utils/security';
import type { ThemeMode, ThemeSettings } from '../shared/types';

const STYLE_TAG_ID = 'tamonest-theme-style';

function resolveThemeColors(settings: ThemeSettings): {
  mode: ThemeMode;
  background: string;
  text: string;
  accent: string;
} {
  const preset =
    FREE_THEMES.find((theme) => theme.id === settings.activeThemeId) ??
    FREE_THEMES[0];

  const safeMode: ThemeMode = settings.mode === 'light' ? 'light' : 'dark';
  const accent = sanitizeHexColor(settings.customAccent || '', preset.accent);

  if (safeMode !== preset.mode) {
    return safeMode === 'dark'
      ? { mode: safeMode, background: '#0f172a', text: '#f8fafc', accent }
      : { mode: safeMode, background: '#f8fafc', text: '#0f172a', accent };
  }

  return {
    mode: safeMode,
    background: sanitizeHexColor(preset.background, '#0f172a'),
    text: sanitizeHexColor(preset.text, '#f8fafc'),
    accent,
  };
}

export function removeThemeFromPage(): void {
  const existing = document.getElementById(STYLE_TAG_ID);
  if (existing) {
    existing.remove();
  }
}

export function applyThemeToPage(settings: ThemeSettings): void {
  if (!settings.enabled) {
    removeThemeFromPage();
    return;
  }

  const { mode, background, text, accent } = resolveThemeColors(settings);

  const nextCss = `
    :root {
      --tamonest-bg: ${background};
      --tamonest-text: ${text};
      --tamonest-accent: ${accent};
      color-scheme: ${mode};
    }

    html,
    body {
      background-color: var(--tamonest-bg) !important;
      color: var(--tamonest-text) !important;
      transition: background-color 0.2s ease, color 0.2s ease;
    }

    main,
    article,
    section,
    header,
    footer,
    aside,
    nav {
      background-color: var(--tamonest-bg) !important;
      color: var(--tamonest-text) !important;
    }

    h1, h2, h3, h4, h5, h6, p, li, blockquote, td, th {
      color: var(--tamonest-text) !important;
    }

    a,
    a:visited {
      color: var(--tamonest-accent) !important;
    }

    input,
    textarea,
    select {
      background-color: var(--tamonest-bg) !important;
      color: var(--tamonest-text) !important;
      border-color: var(--tamonest-accent) !important;
    }

    ::selection {
      background-color: var(--tamonest-accent) !important;
      color: #ffffff !important;
    }
  `;

  let styleEl = document.getElementById(STYLE_TAG_ID) as HTMLStyleElement | null;

  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = STYLE_TAG_ID;
    (document.head || document.documentElement).appendChild(styleEl);
  }

  // Optimization: agar CSS bilkul same hai toh browser ko unnecessary repaint mat karao
  if (styleEl.textContent !== nextCss) {
    styleEl.textContent = nextCss;
  }
}