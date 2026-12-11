import { FONT_PRESETS, FREE_THEMES } from '../shared/constants/themes';
import { sanitizeHexColor } from '../shared/utils/security';
import type { ThemeMode, ThemeSettings } from '../shared/types';

const STYLE_TAG_ID = 'tamonest-theme-style';
const SURFACE_ATTR = 'data-tamonest-surface';
const INK_ATTR = 'data-tamonest-ink';
const ICON_ATTR = 'data-tamonest-icon';

const OVERLAY_SELECTORS =
  'ytd-popup-container, tp-yt-iron-dropdown, ytd-multi-page-menu-renderer, .cdk-overlay-container, .cdk-overlay-pane, [role="menu"], [role="dialog"], [role="listbox"], [aria-modal="true"], details[open], .SelectMenu-modal, .dropdown-menu';

const SKIP_SURFACE_TAGS = new Set([
  'HTML',
  'HEAD',
  'SCRIPT',
  'STYLE',
  'LINK',
  'META',
  'NOSCRIPT',
  'IMG',
  'VIDEO',
  'AUDIO',
  'CANVAS',
  'SVG',
  'PATH',
  'IFRAME',
  'PICTURE',
  'SOURCE',
  'BR',
  'HR',
  'INPUT',
  'TEXTAREA',
  'SELECT',
  'OPTION',
  'CODE',
  'PRE',
]);

const SKIP_INK_TAGS = new Set([
  'HTML',
  'HEAD',
  'SCRIPT',
  'STYLE',
  'LINK',
  'META',
  'NOSCRIPT',
  'IMG',
  'VIDEO',
  'AUDIO',
  'CANVAS',
  'SVG',
  'IFRAME',
  'CODE',
  'PRE',
]);

const FLOATING_ROLES = new Set([
  'dialog',
  'menu',
  'listbox',
  'tooltip',
  'alertdialog',
  'banner',
  'search',
]);

interface ParsedColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

let adoptedSheet: CSSStyleSheet | null = null;
let lastAppliedCss = '';
let activeMode: ThemeMode | null = null;
let surfaceObserver: MutationObserver | null = null;
let scanTimer: number | null = null;
let overlayScanTimer: number | null = null;
const pendingRoots = new Set<Element>();

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function parseRgb(color: string): ParsedColor | null {
  if (!color || color === 'transparent' || color === 'none') return null;

  const match = color.match(
    /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/
  );
  if (!match) return null;

  return {
    r: Number(match[1]),
    g: Number(match[2]),
    b: Number(match[3]),
    a: match[4] !== undefined ? Number(match[4]) : 1,
  };
}

function isNeutralColor(c: ParsedColor): boolean {
  const spread = Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);
  return spread <= 36;
}

function getLuminance(c: ParsedColor): number {
  return 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
}

function isOpaqueNeutralBg(bgColor: string): boolean {
  const parsed = parseRgb(bgColor);
  if (!parsed || parsed.a < 0.12) return false;
  return isNeutralColor(parsed);
}

function isInsideProtectedZone(el: Element): boolean {
  if (el.id === 'tamonest-pet-host') return true;
  return Boolean(
    el.closest('#tamonest-pet-host, .html5-video-player, ytd-thumbnail')
  );
}

function hasColorfulSvgShape(svg: SVGSVGElement): boolean {
  const shapes = svg.querySelectorAll(
    'path, circle, rect, polygon, line, ellipse'
  );
  const checkLimit = Math.min(shapes.length, 14);

  for (let i = 0; i < checkLimit; i++) {
    const shapeStyle = window.getComputedStyle(shapes[i]);
    const fill = parseRgb(shapeStyle.fill);
    if (fill && fill.a > 0.2 && !isNeutralColor(fill)) return true;

    const stroke = parseRgb(shapeStyle.stroke);
    if (stroke && stroke.a > 0.2 && !isNeutralColor(stroke)) return true;
  }

  return false;
}

function classifySvgIcon(svg: SVGSVGElement, targetMode: ThemeMode): void {
  if (svg.hasAttribute(ICON_ATTR) || isInsideProtectedZone(svg)) return;

  const rect = svg.getBoundingClientRect();
  if (
    rect.width < 10 ||
    rect.height < 10 ||
    rect.width > 40 ||
    rect.height > 40
  ) {
    return;
  }

  if (hasColorfulSvgShape(svg)) return;

  const style = window.getComputedStyle(svg);
  const color = parseRgb(style.color);
  const fill = parseRgb(style.fill);
  const sample = fill && fill.a > 0.2 ? fill : color;

  if (!sample || !isNeutralColor(sample)) return;

  const lum = getLuminance(sample);
  const clashesWithTheme =
    (targetMode === 'dark' && lum < 145) ||
    (targetMode === 'light' && lum > 140);

  if (clashesWithTheme) {
    svg.setAttribute(ICON_ATTR, 'auto');
  }
}

function classifyTextInk(
  el: HTMLElement,
  style: CSSStyleDeclaration,
  targetMode: ThemeMode
): void {
  if (el.hasAttribute(INK_ATTR) || SKIP_INK_TAGS.has(el.tagName)) return;
  if (el.closest('pre, code')) return;

  const className = typeof el.className === 'string' ? el.className : '';
  if (
    className.includes('hljs') ||
    className.includes('token') ||
    className.includes('pl-')
  ) {
    return;
  }

  const textColor = parseRgb(style.color);
  if (!textColor || textColor.a < 0.2 || !isNeutralColor(textColor)) return;

  const lum = getLuminance(textColor);

  if (targetMode === 'dark' && lum < 150) {
    el.setAttribute(INK_ATTR, lum >= 82 ? 'muted' : 'primary');
  } else if (targetMode === 'light' && lum > 135) {
    el.setAttribute(INK_ATTR, lum <= 195 ? 'muted' : 'primary');
  }
}

function classifyElement(
  el: Element,
  vw: number,
  vh: number,
  targetMode: ThemeMode
): void {
  if (el instanceof SVGSVGElement) {
    classifySvgIcon(el, targetMode);
    return;
  }

  if (!(el instanceof HTMLElement)) return;
  if (isInsideProtectedZone(el)) return;

  const style = window.getComputedStyle(el);

  classifyTextInk(el, style, targetMode);

  if (el.hasAttribute(SURFACE_ATTR) || SKIP_SURFACE_TAGS.has(el.tagName)) {
    return;
  }
  if (el.closest('svg, pre, code')) return;

  if (style.backgroundImage && style.backgroundImage.includes('url(')) {
    return;
  }

  if (!isOpaqueNeutralBg(style.backgroundColor)) return;

  const rect = el.getBoundingClientRect();
  if (rect.width < 16 || rect.height < 16) return;

  const role = el.getAttribute('role') ?? '';
  const isModal = el.getAttribute('aria-modal') === 'true';
  const isFixedOrSticky =
    style.position === 'fixed' || style.position === 'sticky';
  const isFloatingRole = FLOATING_ROLES.has(role) || isModal;

  const coversViewport = rect.width >= vw * 0.88 && rect.height >= vh * 0.85;
  const isLargeCanvas =
    rect.width >= vw * 0.55 && rect.height >= vh * 0.35 && !isFloatingRole;

  if (coversViewport && !isModal && role !== 'dialog') {
    el.setAttribute(SURFACE_ATTR, 'canvas');
    return;
  }

  if (isFloatingRole || isFixedOrSticky) {
    el.setAttribute(SURFACE_ATTR, 'glass-blur');
    return;
  }

  if (isLargeCanvas || el.tagName === 'BODY' || el.tagName === 'MAIN') {
    el.setAttribute(SURFACE_ATTR, 'canvas');
    return;
  }

  if (rect.width >= 150 && rect.height >= 36) {
    el.setAttribute(SURFACE_ATTR, 'glass');
    return;
  }

  el.setAttribute(SURFACE_ATTR, 'chip');
}

function scanSurfaces(
  targetMode: ThemeMode,
  root: ParentNode = document,
  maxNodes = 2500
): void {
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 720;

  if (root instanceof Element) {
    classifyElement(root, vw, vh, targetMode);
  }

  const elements = root.querySelectorAll('*');
  const limit = Math.min(elements.length, maxNodes);

  for (let i = 0; i < limit; i++) {
    classifyElement(elements[i], vw, vh, targetMode);
  }
}

function scanOverlayContainers(targetMode: ThemeMode): void {
  const overlays = document.querySelectorAll(OVERLAY_SELECTORS);
  overlays.forEach((overlay) => {
    scanSurfaces(targetMode, overlay, 600);
  });
}

function clearTamoNestTags(): void {
  document
    .querySelectorAll(`[${SURFACE_ATTR}], [${INK_ATTR}], [${ICON_ATTR}]`)
    .forEach((el) => {
      el.removeAttribute(SURFACE_ATTR);
      el.removeAttribute(INK_ATTR);
      el.removeAttribute(ICON_ATTR);
    });
}

function schedulePendingRootScan(): void {
  if (scanTimer !== null || !activeMode) return;
  scanTimer = window.setTimeout(() => {
    scanTimer = null;
    if (!activeMode) {
      pendingRoots.clear();
      return;
    }

    const modeSnapshot = activeMode;
    const rootsToScan = Array.from(pendingRoots);
    pendingRoots.clear();

    window.requestAnimationFrame(() => {
      for (const root of rootsToScan) {
        if (root.isConnected) {
          scanSurfaces(modeSnapshot, root, 800);
        }
      }
      scanOverlayContainers(modeSnapshot);
    });
  }, 140);
}

function handleDocumentInteraction(): void {
  if (!activeMode) return;
  if (overlayScanTimer !== null) {
    window.clearTimeout(overlayScanTimer);
  }

  overlayScanTimer = window.setTimeout(() => {
    overlayScanTimer = null;
    if (!activeMode) return;
    const modeSnapshot = activeMode;
    window.requestAnimationFrame(() => scanOverlayContainers(modeSnapshot));
  }, 80);
}

function startSurfaceObserver(): void {
  if (surfaceObserver || !document.body) return;

  surfaceObserver = new MutationObserver((mutations) => {
    let hasNewElements = false;

    for (const m of mutations) {
      m.addedNodes.forEach((node) => {
        if (node instanceof Element && node.id !== 'tamonest-pet-host') {
          pendingRoots.add(node);
          hasNewElements = true;
        }
      });
    }

    if (hasNewElements) {
      schedulePendingRootScan();
    }
  });

  surfaceObserver.observe(document.body, {
    childList: true,
    subtree: true,
  });

  document.addEventListener('click', handleDocumentInteraction, {
    capture: true,
    passive: true,
  });
}

function stopSurfaceObserverAndClean(): void {
  if (surfaceObserver) {
    surfaceObserver.disconnect();
    surfaceObserver = null;
  }

  document.removeEventListener('click', handleDocumentInteraction, {
    capture: true,
  });

  if (scanTimer !== null) {
    window.clearTimeout(scanTimer);
    scanTimer = null;
  }

  if (overlayScanTimer !== null) {
    window.clearTimeout(overlayScanTimer);
    overlayScanTimer = null;
  }

  pendingRoots.clear();
  clearTamoNestTags();
}

function detachStylesOnly(): void {
  if (adoptedSheet && 'adoptedStyleSheets' in document) {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter(
      (sheet) => sheet !== adoptedSheet
    );
  }

  const existing = document.getElementById(STYLE_TAG_ID);
  if (existing) {
    existing.remove();
  }
}

function resolveThemePalette(settings: ThemeSettings) {
  const preset =
    FREE_THEMES.find((theme) => theme.id === settings.activeThemeId) ??
    FREE_THEMES[0];

  const mode: ThemeMode = settings.mode === 'light' ? 'light' : 'dark';
  const accent = sanitizeHexColor(settings.customAccent || '', preset.accent);
  const glowPrimary = sanitizeHexColor(preset.glowPrimary, accent);
  const glowSecondary = sanitizeHexColor(preset.glowSecondary, accent);

  const isLight = mode === 'light';
  const matchesPresetMode = mode === preset.mode;

  const bg = matchesPresetMode
    ? sanitizeHexColor(preset.background, isLight ? '#f7f1e5' : '#070b1a')
    : isLight
      ? '#f5f7fb'
      : '#090d1a';

  const bg2 = matchesPresetMode
    ? sanitizeHexColor(
        preset.backgroundSecondary,
        isLight ? '#eaeef7' : '#131b34'
      )
    : isLight
      ? '#e7edf8'
      : '#141d38';

  const text = matchesPresetMode
    ? sanitizeHexColor(preset.text, isLight ? '#1e293b' : '#f1f5f9')
    : isLight
      ? '#1e293b'
      : '#f1f5f9';

  return {
    mode,
    bg,
    bg2,
    text,
    textMuted: hexToRgba(text, isLight ? 0.68 : 0.74),
    accent,
    glow1: hexToRgba(glowPrimary, isLight ? 0.24 : 0.34),
    glow2: hexToRgba(glowSecondary, isLight ? 0.18 : 0.26),
    accentSoft: hexToRgba(accent, isLight ? 0.16 : 0.22),
    glass: isLight ? 'rgba(255, 252, 246, 0.68)' : hexToRgba(bg2, 0.52),
    glassStrong: isLight ? 'rgba(255, 252, 246, 0.90)' : hexToRgba(bg, 0.88),
    chip: isLight ? 'rgba(255, 252, 246, 0.54)' : hexToRgba(bg2, 0.66),
    glassBorder: isLight
      ? 'rgba(41, 37, 36, 0.15)'
      : hexToRgba(accent, 0.28),
    subtleBorder: isLight
      ? 'rgba(41, 37, 36, 0.10)'
      : 'rgba(255, 255, 255, 0.11)',
  };
}

function applyCssToDocument(cssText: string): void {
  if (lastAppliedCss === cssText) return;

  if ('adoptedStyleSheets' in document) {
    try {
      if (!adoptedSheet) {
        adoptedSheet = new CSSStyleSheet();
      }
      adoptedSheet.replaceSync(cssText);

      if (!document.adoptedStyleSheets.includes(adoptedSheet)) {
        document.adoptedStyleSheets = [
          ...document.adoptedStyleSheets,
          adoptedSheet,
        ];
      }

      const fallbackTag = document.getElementById(STYLE_TAG_ID);
      if (fallbackTag) fallbackTag.remove();

      lastAppliedCss = cssText;
      return;
    } catch {
      // Fallback neeche chalega
    }
  }

  let styleEl = document.getElementById(STYLE_TAG_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = STYLE_TAG_ID;
    (document.head || document.documentElement).appendChild(styleEl);
  }

  styleEl.textContent = cssText;
  lastAppliedCss = cssText;
}

export function removeThemeFromPage(): void {
  lastAppliedCss = '';
  activeMode = null;
  stopSurfaceObserverAndClean();
  detachStylesOnly();
}

export function applyThemeToPage(settings: ThemeSettings): void {
  if (!settings.enabled) {
    removeThemeFromPage();
    return;
  }

  const p = resolveThemePalette(settings);
  const selectedFont = FONT_PRESETS.find(
    (font) => font.id === (settings.fontFamily ?? 'default')
  );

  const fontCss =
    selectedFont && selectedFont.stack
      ? `
    /* 9. Custom Website Typography (Safely skips icon fonts & code blocks) */
    body,
    h1, h2, h3, h4, h5, h6,
    p, li, a, td, th, blockquote, label,
    input, textarea, select, button,
    yt-formatted-string {
      font-family: ${selectedFont.stack} !important;
      ${selectedFont.id === 'readable' ? 'letter-spacing: 0.025em !important; line-height: 1.65 !important;' : ''}
    }

    /* Protect Material Icons, Google Symbols, FontAwesome & Code */
    .material-icons,
    .material-symbols-outlined,
    .material-symbols-rounded,
    .google-symbols,
    [class*="icon"],
    [class*="fa-"],
    code, pre, kbd, samp {
      font-family: revert !important;
    }
  `
      : '';

  const nextCss = `
    /* 1. Universal Native Variable Bridge (Light & Dark Mode Sites) */
    :root,
    html,
    body,
    html[dark],
    html:not([dark]),
    html[data-color-mode],
    html[data-color-mode="dark"],
    html[data-color-mode="light"],
    html[data-color-mode="auto"],
    body.dark-theme,
    body.light-theme,
    ytd-app,
    ytd-masthead,
    ytd-popup-container,
    ytd-multi-page-menu-renderer,
    chat-app {
      --tamonest-bg: ${p.bg};
      --tamonest-bg-2: ${p.bg2};
      --tamonest-text: ${p.text};
      --tamonest-text-muted: ${p.textMuted};
      --tamonest-accent: ${p.accent};
      --tamonest-accent-soft: ${p.accentSoft};
      --tamonest-glow-1: ${p.glow1};
      --tamonest-glow-2: ${p.glow2};
      --tamonest-glass: ${p.glass};
      --tamonest-glass-strong: ${p.glassStrong};
      --tamonest-chip: ${p.chip};
      --tamonest-border: ${p.glassBorder};
      --tamonest-subtle-border: ${p.subtleBorder};

      /* Gemini & Angular Material 3 */
      --gem-sys-color--surface: transparent !important;
      --gem-sys-color--surface-dim: transparent !important;
      --gem-sys-color--surface-bright: ${p.glass} !important;
      --gem-sys-color--surface-container-lowest: ${p.glass} !important;
      --gem-sys-color--surface-container-low: ${p.glass} !important;
      --gem-sys-color--surface-container: ${p.glass} !important;
      --gem-sys-color--surface-container-high: ${p.glassStrong} !important;
      --gem-sys-color--surface-container-highest: ${p.glassStrong} !important;
      --gem-sys-color--on-surface: ${p.text} !important;
      --gem-sys-color--on-surface-variant: ${p.textMuted} !important;
      --gem-sys-color--outline-variant: ${p.subtleBorder} !important;
      --bard-color-surface: transparent !important;
      --bard-color-surface-container: ${p.glass} !important;
      --bard-color-on-surface: ${p.text} !important;
      --mat-sys-surface: transparent !important;
      --mat-sys-surface-container: ${p.glass} !important;
      --mat-sys-surface-container-low: ${p.glass} !important;
      --mat-sys-surface-container-high: ${p.glassStrong} !important;
      --mat-sys-on-surface: ${p.text} !important;
      --mat-sidenav-container-background-color: transparent !important;
      --mat-sidenav-content-background-color: transparent !important;
      --mat-sidenav-container-text-color: ${p.text} !important;

      /* ChatGPT / OpenAI */
      --main-surface-primary: transparent !important;
      --main-surface-secondary: ${p.glass} !important;
      --main-surface-tertiary: ${p.glassStrong} !important;
      --sidebar-surface-primary: ${p.glass} !important;
      --text-primary: ${p.text} !important;
      --text-secondary: ${p.textMuted} !important;

      /* Google Search */
      --xhUGwc: transparent !important;
      --COJube: transparent !important;
      --mXRZqc: transparent !important;

      /* YouTube (Light & Dark Mode) */
      --yt-spec-base-background: transparent !important;
      --yt-spec-general-background-a: transparent !important;
      --yt-spec-general-background-b: transparent !important;
      --yt-spec-general-background-c: transparent !important;
      --yt-spec-brand-background-solid: ${p.glassStrong} !important;
      --yt-spec-brand-background-primary: ${p.glassStrong} !important;
      --yt-spec-brand-background-secondary: ${p.glass} !important;
      --yt-spec-raised-background: ${p.glassStrong} !important;
      --yt-spec-menu-background: ${p.glassStrong} !important;
      --yt-spec-additive-background: ${p.glass} !important;
      --yt-spec-badge-chip-background: ${p.chip} !important;
      --yt-spec-10-percent-layer: ${p.subtleBorder} !important;
      --yt-spec-outline: ${p.subtleBorder} !important;
      --yt-spec-text-primary: ${p.text} !important;
      --yt-spec-text-primary-inverse: ${p.bg} !important;
      --yt-spec-text-secondary: ${p.textMuted} !important;
      --yt-spec-text-disabled: ${p.textMuted} !important;
      --yt-spec-wordmark-text: ${p.text} !important;
      --yt-spec-call-to-action: ${p.accent} !important;
      --yt-spec-icon-active-other: ${p.text} !important;
      --yt-spec-icon-inactive: ${p.textMuted} !important;
      --yt-spec-brand-icon-inactive: ${p.textMuted} !important;
      --yt-spec-brand-icon-active: ${p.accent} !important;
      --ytd-searchbox-background: ${p.glass} !important;
      --ytd-searchbox-text-color: ${p.text} !important;
      --ytd-searchbox-legacy-border-color: ${p.glassBorder} !important;
      --ytd-searchbox-legacy-button-color: ${p.chip} !important;
      --ytd-searchbox-legacy-button-icon-color: ${p.text} !important;

      /* GitHub Primer */
      --bgColor-default: transparent !important;
      --bgColor-muted: ${p.glass} !important;
      --bgColor-inset: ${p.glass} !important;
      --page-header-bgColor: ${p.glassStrong} !important;
      --overlay-bgColor: ${p.glassStrong} !important;
      --control-bgColor-rest: ${p.chip} !important;
      --control-bgColor-hover: ${p.accentSoft} !important;
      --fgColor-default: ${p.text} !important;
      --fgColor-muted: ${p.textMuted} !important;
      --fgColor-accent: ${p.accent} !important;
      --borderColor-default: ${p.subtleBorder} !important;
      --color-canvas-default: transparent !important;
      --color-canvas-subtle: ${p.glass} !important;
      --color-canvas-inset: ${p.glass} !important;
      --color-header-bg: ${p.glassStrong} !important;
      --color-fg-default: ${p.text} !important;
      --color-fg-muted: ${p.textMuted} !important;
      --color-accent-fg: ${p.accent} !important;
      --color-border-default: ${p.subtleBorder} !important;

      color-scheme: ${p.mode};
    }

    /* 2. Silky Full-Viewport Blurred Aurora Mesh Backdrop */
    html {
      background-color: var(--tamonest-bg) !important;
      background-image:
        radial-gradient(ellipse 65% 55% at 10% 12%, var(--tamonest-glow-1) 0%, transparent 65%),
        radial-gradient(ellipse 60% 50% at 88% 18%, var(--tamonest-glow-2) 0%, transparent 65%),
        radial-gradient(ellipse 70% 55% at 50% 96%, var(--tamonest-glow-1) 0%, transparent 68%),
        linear-gradient(145deg, var(--tamonest-bg) 0%, var(--tamonest-bg-2) 100%) !important;
      background-attachment: fixed !important;
      background-repeat: no-repeat !important;
      min-height: 100% !important;
      color: var(--tamonest-text) !important;
    }

    body,
    chat-app,
    bard-sidenav-container,
    bard-sidenav-content,
    mat-sidenav-container,
    mat-sidenav-content,
    chat-window,
    ytd-app,
    ytd-page-manager,
    ytd-browse,
    ytd-search,
    ytd-watch-flexy,
    .application-main {
      background-color: transparent !important;
      color: var(--tamonest-text) !important;
    }

    /* 3. Frosted Glass Dropdowns, Menus & Popovers */
    tp-yt-iron-dropdown #contentWrapper,
    ytd-multi-page-menu-renderer,
    ytd-multi-page-menu-renderer #header,
    ytd-multi-page-menu-renderer #container,
    ytd-active-account-header-renderer,
    ytd-menu-popup-renderer,
    tp-yt-paper-listbox,
    tp-yt-paper-dialog,
    .mat-mdc-menu-panel,
    .mat-mdc-dialog-surface,
    .mdc-menu-surface,
    .SelectMenu-modal,
    .dropdown-menu,
    .Popover-message,
    dialog,
    [role="dialog"],
    [role="menu"],
    [role="listbox"],
    [aria-modal="true"] {
      background-color: var(--tamonest-glass-strong) !important;
      backdrop-filter: blur(22px) saturate(165%) !important;
      -webkit-backdrop-filter: blur(22px) saturate(165%) !important;
      border-color: var(--tamonest-border) !important;
      color: var(--tamonest-text) !important;
    }

    ytd-multi-page-menu-renderer #sections,
    yt-multi-page-menu-section-renderer,
    ytd-compact-link-renderer,
    ytd-toggle-theme-compact-link-renderer {
      background-color: transparent !important;
      color: var(--tamonest-text) !important;
    }

    ytd-multi-page-menu-renderer yt-icon,
    ytd-menu-popup-renderer yt-icon,
    [role="menu"] svg,
    [role="dialog"] svg {
      color: var(--tamonest-text) !important;
    }

    /* 4. Smart Surface Layers (Zero layout shift -> structure never breaks) */
    [${SURFACE_ATTR}="canvas"] {
      background-color: transparent !important;
      background-image: none !important;
    }

    [${SURFACE_ATTR}="glass"] {
      background-color: var(--tamonest-glass) !important;
      border-color: var(--tamonest-subtle-border) !important;
    }

    [${SURFACE_ATTR}="glass-blur"] {
      background-color: var(--tamonest-glass-strong) !important;
      backdrop-filter: blur(18px) saturate(160%) !important;
      -webkit-backdrop-filter: blur(18px) saturate(160%) !important;
      border-color: var(--tamonest-border) !important;
    }

    [${SURFACE_ATTR}="chip"] {
      background-color: var(--tamonest-chip) !important;
      border-color: var(--tamonest-subtle-border) !important;
    }

    /* 5. Smart Auto-Contrast Text & Monochrome Icons */
    [${INK_ATTR}="primary"] {
      color: var(--tamonest-text) !important;
    }

    [${INK_ATTR}="muted"] {
      color: var(--tamonest-text-muted) !important;
    }

    [${ICON_ATTR}="auto"] {
      color: var(--tamonest-text) !important;
    }

    [${ICON_ATTR}="auto"]:not([fill="none"]) {
      fill: var(--tamonest-text) !important;
    }

    [${ICON_ATTR}="auto"] [fill]:not([fill="none"]) {
      fill: currentColor !important;
    }

    [${ICON_ATTR}="auto"] [stroke]:not([stroke="none"]) {
      stroke: currentColor !important;
    }

    /* 6. Frosted Search Bars & Prompt Boxes */
    [role="search"],
    yt-searchbox,
    .ytSearchboxComponentInputBox,
    .input-area-container,
    input-container {
      background-color: var(--tamonest-glass-strong) !important;
      backdrop-filter: blur(18px) saturate(155%) !important;
      -webkit-backdrop-filter: blur(18px) saturate(155%) !important;
      border-color: var(--tamonest-border) !important;
    }

    [role="search"] input,
    [role="search"] textarea,
    form[action="/search"] input,
    form[action="/search"] textarea,
    yt-searchbox input,
    .ytSearchboxComponentInput,
    .input-area-container textarea,
    rich-textarea .ql-editor {
      background: transparent !important;
      border-color: transparent !important;
      box-shadow: none !important;
      color: var(--tamonest-text) !important;
    }

    input::placeholder,
    textarea::placeholder {
      color: var(--tamonest-text-muted) !important;
    }

    /* 7. Crisp Typography & Links */
    h1, h2, h3, h4, h5, h6, p, li, dt, dd, blockquote, td, th, label, yt-formatted-string {
      color: var(--tamonest-text) !important;
    }

    a,
    a:visited {
      color: var(--tamonest-accent) !important;
    }

    ::selection {
      background-color: var(--tamonest-accent) !important;
      color: #ffffff !important;
    }

    .html5-video-player,
    .html5-video-player * {
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
    }

    /* 8. Matching Sleek Scrollbar */
    ::-webkit-scrollbar {
      width: 10px;
      height: 10px;
    }

    ::-webkit-scrollbar-track {
      background: var(--tamonest-bg) !important;
    }

    ::-webkit-scrollbar-thumb {
      background: var(--tamonest-border) !important;
      border-radius: 999px;
      border: 2px solid var(--tamonest-bg);
    }

    ::-webkit-scrollbar-thumb:hover {
      background: var(--tamonest-accent) !important;
    }
    ${fontCss}
  `;

  const modeChanged = activeMode !== p.mode;
  if (modeChanged) {
    detachStylesOnly();
    clearTamoNestTags();
    lastAppliedCss = '';
    activeMode = p.mode;
  }

  scanSurfaces(p.mode, document);
  scanOverlayContainers(p.mode);
  applyCssToDocument(nextCss);
  startSurfaceObserver();
}