import { FONT_PRESETS, FREE_THEMES } from '../shared/constants/themes';
import { sanitizeHexColor } from '../shared/utils/security';
import {
  mountThemeArtOverlay,
  removeThemeArtOverlay,
  THEME_ART_HOST_ID,
} from './themeArtOverlay';
import type { ThemeSettings } from '../shared/types';

const STYLE_TAG_ID = 'tamonest-theme-style';
const SURFACE_ATTR = 'data-tamonest-surface';
const INK_ATTR = 'data-tamonest-ink';
const ICON_ATTR = 'data-tamonest-icon';
const GRADIENT_ATTR = 'data-tamonest-gradient';
const CLEAR_BEFORE_ATTR = 'data-tamonest-clear-before';
const CLEAR_AFTER_ATTR = 'data-tamonest-clear-after';
const CLEAR_SHADOW_ATTR = 'data-tamonest-clear-shadow';

const PRIORITY_SELECTORS =
  'header, nav, footer, main, aside, form, [role="banner"], [role="navigation"], [role="search"], [role="dialog"], [role="menu"], [role="listbox"], [aria-modal="true"], ytd-popup-container, tp-yt-iron-dropdown, ytd-multi-page-menu-renderer, .cdk-overlay-container, .cdk-overlay-pane, details[open], .SelectMenu-modal, .dropdown-menu, .artdeco-card, .msg-overlay-list-bubble';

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

interface AttrWrite {
  el: Element;
  attr: string;
  value: string;
}

let adoptedSheet: CSSStyleSheet | null = null;
let lastAppliedCss = '';
let isThemeActive = false;
let isUserScrolling = false;
let surfaceObserver: MutationObserver | null = null;
let headObserver: MutationObserver | null = null;
let scanTimer: number | null = null;
let overlayScanTimer: number | null = null;
let scrollIdleTimer: number | null = null;
let fullRescanTimer: number | null = null;
let settleTimers: number[] = [];
let chunkRafId: number | null = null;
let colorCtx: CanvasRenderingContext2D | null = null;
let hasLoadListener = false;

let scannedElements = new WeakSet<Element>();
const pendingRoots = new Set<Element>();
const colorParseCache = new Map<string, ParsedColor | null>();

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function parseCssColor(rawColor: string): ParsedColor | null {
  if (!rawColor || rawColor === 'transparent' || rawColor === 'none') {
    return null;
  }

  if (colorParseCache.has(rawColor)) {
    return colorParseCache.get(rawColor) ?? null;
  }

  if (colorParseCache.size > 500) {
    colorParseCache.clear();
  }

  const rgbMatch = rawColor.match(
    /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/
  );
  if (rgbMatch) {
    let alpha = 1;
    if (rgbMatch[4] !== undefined) {
      alpha = rgbMatch[4].endsWith('%')
        ? parseFloat(rgbMatch[4]) / 100
        : parseFloat(rgbMatch[4]);
    }
    const parsed: ParsedColor = {
      r: Math.round(Number(rgbMatch[1])),
      g: Math.round(Number(rgbMatch[2])),
      b: Math.round(Number(rgbMatch[3])),
      a: alpha,
    };
    colorParseCache.set(rawColor, parsed);
    return parsed;
  }

  try {
    if (!colorCtx) {
      const canvas = document.createElement('canvas');
      canvas.width = 1;
      canvas.height = 1;
      colorCtx = canvas.getContext('2d', { willReadFrequently: true });
    }
    if (!colorCtx) return null;

    colorCtx.clearRect(0, 0, 1, 1);
    colorCtx.fillStyle = 'rgba(0, 0, 0, 0)';
    colorCtx.fillStyle = rawColor;
    colorCtx.fillRect(0, 0, 1, 1);

    const data = colorCtx.getImageData(0, 0, 1, 1).data;
    const parsed: ParsedColor = {
      r: data[0],
      g: data[1],
      b: data[2],
      a: Number((data[3] / 255).toFixed(3)),
    };
    colorParseCache.set(rawColor, parsed);
    return parsed;
  } catch {
    colorParseCache.set(rawColor, null);
    return null;
  }
}

function isNeutralColor(c: ParsedColor): boolean {
  const spread = Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);
  return spread <= 38;
}

function getLuminance(c: ParsedColor): number {
  return 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
}

function isOpaqueNeutralBg(bgColor: string): boolean {
  const parsed = parseCssColor(bgColor);
  if (!parsed || parsed.a < 0.08) return false;
  return isNeutralColor(parsed);
}

function isNeutralGradient(bgImage: string): boolean {
  if (!bgImage || bgImage === 'none' || !bgImage.includes('gradient(')) {
    return false;
  }
  if (bgImage.includes('url(')) return false;

  const colorTokens = bgImage.match(
    /(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^()]*(?:\([^()]*\)[^()]*)*\)|#[0-9a-fA-F]{3,8}\b|\b(?:white|black)\b/gi
  );
  if (!colorTokens || colorTokens.length === 0) return false;

  let hasVisibleStop = false;
  for (const token of colorTokens) {
    const parsed = parseCssColor(token);
    if (!parsed || parsed.a < 0.06) continue;
    hasVisibleStop = true;
    if (!isNeutralColor(parsed)) {
      return false;
    }
  }

  return hasVisibleStop;
}

function hasBrightWhiteShadow(boxShadow: string): boolean {
  if (!boxShadow || boxShadow === 'none') return false;

  const colorTokens = boxShadow.match(
    /(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^()]*(?:\([^()]*\)[^()]*)*\)|#[0-9a-fA-F]{3,8}\b|\bwhite\b/gi
  );
  if (!colorTokens) return false;

  for (const token of colorTokens) {
    const parsed = parseCssColor(token);
    if (
      parsed &&
      parsed.a > 0.18 &&
      isNeutralColor(parsed) &&
      getLuminance(parsed) > 195
    ) {
      return true;
    }
  }
  return false;
}

function isTamoNestInternalHost(el: Element): boolean {
  return el.id === 'tamonest-pet-host' || el.id === THEME_ART_HOST_ID;
}

function isInsideProtectedZone(el: Element): boolean {
  if (isTamoNestInternalHost(el)) return true;
  return Boolean(
    el.closest(
      `#tamonest-pet-host, #${THEME_ART_HOST_ID}, .html5-video-player, ytd-thumbnail`
    )
  );
}

function hasColorfulSvgShape(svg: SVGSVGElement): boolean {
  const shapes = svg.querySelectorAll(
    'path, circle, rect, polygon, line, ellipse'
  );
  const checkLimit = Math.min(shapes.length, 10);

  for (let i = 0; i < checkLimit; i++) {
    const shapeStyle = window.getComputedStyle(shapes[i]);
    const fill = parseCssColor(shapeStyle.fill);
    if (fill && fill.a > 0.2 && !isNeutralColor(fill)) return true;

    const stroke = parseCssColor(shapeStyle.stroke);
    if (stroke && stroke.a > 0.2 && !isNeutralColor(stroke)) return true;
  }

  return false;
}

function collectSvgWrites(svg: SVGSVGElement, writes: AttrWrite[]): void {
  if (svg.hasAttribute(ICON_ATTR) || isInsideProtectedZone(svg)) return;

  const rect = svg.getBoundingClientRect();
  if (
    rect.width < 10 ||
    rect.height < 10 ||
    rect.width > 42 ||
    rect.height > 42
  ) {
    return;
  }

  if (hasColorfulSvgShape(svg)) return;

  const style = window.getComputedStyle(svg);
  const color = parseCssColor(style.color);
  const fill = parseCssColor(style.fill);
  const sample = fill && fill.a > 0.2 ? fill : color;

  if (!sample || !isNeutralColor(sample)) return;

  if (getLuminance(sample) < 150) {
    writes.push({ el: svg, attr: ICON_ATTR, value: 'auto' });
  }
}

function collectElementWrites(
  el: Element,
  vw: number,
  vh: number,
  writes: AttrWrite[],
  forceRescan = false
): void {
  if (!forceRescan && scannedElements.has(el)) return;

  if (el instanceof SVGSVGElement) {
    scannedElements.add(el);
    collectSvgWrites(el, writes);
    return;
  }

  if (!(el instanceof HTMLElement)) return;
  if (isInsideProtectedZone(el)) {
    scannedElements.add(el);
    return;
  }

  const style = window.getComputedStyle(el);

  // 1. Dark-on-Dark Text Ink Check
  if (!el.hasAttribute(INK_ATTR) && !SKIP_INK_TAGS.has(el.tagName)) {
    const className = typeof el.className === 'string' ? el.className : '';
    if (
      !className.includes('hljs') &&
      !className.includes('token') &&
      !className.includes('pl-') &&
      !el.closest('pre, code')
    ) {
      const textColor = parseCssColor(style.color);
      if (textColor && textColor.a >= 0.2 && isNeutralColor(textColor)) {
        const lum = getLuminance(textColor);
        if (lum < 155) {
          writes.push({
            el,
            attr: INK_ATTR,
            value: lum >= 82 ? 'muted' : 'primary',
          });
        }
      }
    }
  }

  if (SKIP_SURFACE_TAGS.has(el.tagName) || el.closest('svg, pre, code')) {
    scannedElements.add(el);
    return;
  }

  const hasNeutralBg = isOpaqueNeutralBg(style.backgroundColor);
  const hasNeutralGrad = isNeutralGradient(style.backgroundImage);
  const hasWhiteShadow = hasBrightWhiteShadow(style.boxShadow);
  const isStructuralBar =
    el.tagName === 'HEADER' ||
    el.tagName === 'NAV' ||
    el.tagName === 'FOOTER' ||
    el.tagName === 'MAIN' ||
    style.position === 'fixed' ||
    style.position === 'sticky';

  // Fast exit without calling getBoundingClientRect() when element has nothing to theme!
  if (!hasNeutralBg && !hasNeutralGrad && !hasWhiteShadow && !isStructuralBar) {
    scannedElements.add(el);
    return;
  }

  const rect = el.getBoundingClientRect();
  if (rect.width < 16 || rect.height < 16) {
    // 0px hidden elements ko WeakSet mein mark mat karo taaki jab wo expand hon toh scan ho sakein
    return;
  }

  scannedElements.add(el);

  // Inspect ::before / ::after fade masks ONLY on structural/sticky bars (huge scroll perf win!)
  if (isStructuralBar && rect.width >= 200) {
    for (const pseudo of ['::before', '::after'] as const) {
      const attr = pseudo === '::before' ? CLEAR_BEFORE_ATTR : CLEAR_AFTER_ATTR;
      if (el.hasAttribute(attr)) continue;

      const ps = window.getComputedStyle(el, pseudo);
      if (ps.content !== '""' && ps.content !== "''") continue;
      if (ps.backgroundImage && ps.backgroundImage.includes('url(')) continue;

      if (
        isNeutralGradient(ps.backgroundImage) ||
        isOpaqueNeutralBg(ps.backgroundColor) ||
        hasBrightWhiteShadow(ps.boxShadow)
      ) {
        writes.push({ el, attr, value: '1' });
      }
    }
  }

  if (hasWhiteShadow && !el.hasAttribute(CLEAR_SHADOW_ATTR)) {
    writes.push({ el, attr: CLEAR_SHADOW_ATTR, value: '1' });
  }

  if (hasNeutralGrad && !el.hasAttribute(GRADIENT_ATTR)) {
    writes.push({ el, attr: GRADIENT_ATTR, value: 'strip' });
  }

  if (!hasNeutralBg || el.hasAttribute(SURFACE_ATTR)) return;
  if (style.backgroundImage && style.backgroundImage.includes('url(')) return;

  const role = el.getAttribute('role') ?? '';
  const isModal = el.getAttribute('aria-modal') === 'true';
  const isFixedOrSticky =
    style.position === 'fixed' || style.position === 'sticky';
  const isFloatingRole = FLOATING_ROLES.has(role) || isModal;

  const coversViewport = rect.width >= vw * 0.85 && rect.height >= vh * 0.75;
  const isLargeCanvas =
    rect.width >= vw * 0.5 && rect.height >= vh * 0.32 && !isFloatingRole;

  const isBottomBackdropBar =
    rect.width >= vw * 0.48 &&
    rect.height <= 160 &&
    rect.bottom >= vh - 32 &&
    !isModal &&
    role !== 'dialog' &&
    role !== 'menu' &&
    el.tagName !== 'FORM';

  const isTopHeaderBar =
    (el.tagName === 'HEADER' ||
      el.tagName === 'NAV' ||
      role === 'banner' ||
      (isFixedOrSticky && rect.top <= 20 && rect.height <= 110)) &&
    rect.width >= vw * 0.35;

  let surfaceType: string;
  if (coversViewport && !isModal && role !== 'dialog') {
    surfaceType = 'canvas';
  } else if (isBottomBackdropBar) {
    surfaceType = 'canvas';
  } else if (isTopHeaderBar) {
    surfaceType = 'header-glass';
  } else if (isFloatingRole) {
    surfaceType = 'glass-blur';
  } else if (isLargeCanvas || el.tagName === 'BODY' || el.tagName === 'MAIN') {
    surfaceType = 'canvas';
  } else if (rect.width >= 150 && rect.height >= 36) {
    surfaceType = 'glass';
  } else {
    surfaceType = 'chip';
  }

  writes.push({ el, attr: SURFACE_ATTR, value: surfaceType });
}

function flushWrites(writes: AttrWrite[]): void {
  for (let i = 0; i < writes.length; i++) {
    const job = writes[i];
    job.el.setAttribute(job.attr, job.value);
  }
}

function scanElementsChunked(
  elements: Element[],
  chunkSize = 450,
  forceRescan = false
): void {
  if (chunkRafId !== null) {
    window.cancelAnimationFrame(chunkRafId);
    chunkRafId = null;
  }

  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 720;
  let index = 0;

  const processBatch = (limit: number) => {
    const writes: AttrWrite[] = [];
    for (; index < limit; index++) {
      const el = elements[index];
      if (el.isConnected) {
        collectElementWrites(el, vw, vh, writes, forceRescan);
      }
    }
    flushWrites(writes);
  };

  processBatch(Math.min(elements.length, chunkSize));
  if (index >= elements.length) return;

  const processNextChunk = () => {
    chunkRafId = null;
    if (!isThemeActive) return;

    // Agar user abhi scroll kar raha hai, toh scroll rukne tak chunk pause kar do!
    if (isUserScrolling) {
      chunkRafId = window.requestAnimationFrame(processNextChunk);
      return;
    }

    processBatch(Math.min(elements.length, index + chunkSize));

    if (index < elements.length) {
      chunkRafId = window.requestAnimationFrame(processNextChunk);
    }
  };

  chunkRafId = window.requestAnimationFrame(processNextChunk);
}

function scanPriorityContainers(forceRescan = false): void {
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 720;
  const writes: AttrWrite[] = [];

  const priorityNodes = document.querySelectorAll(PRIORITY_SELECTORS);
  priorityNodes.forEach((container) => {
    collectElementWrites(container, vw, vh, writes, forceRescan);
    const children = container.querySelectorAll('*');
    const limit = Math.min(children.length, 300);
    for (let i = 0; i < limit; i++) {
      collectElementWrites(children[i], vw, vh, writes, forceRescan);
    }
  });

  flushWrites(writes);
}

function scanDocumentFull(forceRescan = false): void {
  if (forceRescan) {
    scannedElements = new WeakSet<Element>();
  }
  scanPriorityContainers(forceRescan);
  const allElements = Array.from(document.querySelectorAll('*'));
  scanElementsChunked(allElements, 450, forceRescan);
}

function scheduleFullRescan(delayMs = 180): void {
  if (!isThemeActive) return;
  if (fullRescanTimer !== null) {
    window.clearTimeout(fullRescanTimer);
  }

  fullRescanTimer = window.setTimeout(() => {
    fullRescanTimer = null;
    if (!isThemeActive) return;
    if (isUserScrolling) {
      scheduleFullRescan(240);
      return;
    }
    scanDocumentFull(true);
  }, delayMs);
}

function clearSettleTimers(): void {
  for (const id of settleTimers) {
    window.clearTimeout(id);
  }
  settleTimers = [];
}

function scheduleInitialSettleScans(): void {
  clearSettleTimers();
  const delays = [500, 1500];

  for (const delay of delays) {
    const id = window.setTimeout(() => {
      if (!isThemeActive || isUserScrolling) return;
      scanDocumentFull(true);
    }, delay);
    settleTimers.push(id);
  }
}

function handleWindowLoad(): void {
  scheduleFullRescan(150);
}

function clearTamoNestTags(): void {
  scannedElements = new WeakSet<Element>();
  const selector = [
    `[${SURFACE_ATTR}]`,
    `[${INK_ATTR}]`,
    `[${ICON_ATTR}]`,
    `[${GRADIENT_ATTR}]`,
    `[${CLEAR_BEFORE_ATTR}]`,
    `[${CLEAR_AFTER_ATTR}]`,
    `[${CLEAR_SHADOW_ATTR}]`,
  ].join(', ');

  document.querySelectorAll(selector).forEach((el) => {
    el.removeAttribute(SURFACE_ATTR);
    el.removeAttribute(INK_ATTR);
    el.removeAttribute(ICON_ATTR);
    el.removeAttribute(GRADIENT_ATTR);
    el.removeAttribute(CLEAR_BEFORE_ATTR);
    el.removeAttribute(CLEAR_AFTER_ATTR);
    el.removeAttribute(CLEAR_SHADOW_ATTR);
  });
}

function schedulePendingRootScan(): void {
  if (scanTimer !== null || !isThemeActive) return;

  scanTimer = window.setTimeout(() => {
    scanTimer = null;
    if (!isThemeActive) {
      pendingRoots.clear();
      return;
    }

    // Active scrolling ke beech ZERO DOM work! Scroll rukne par auto-flush hoga.
    if (isUserScrolling) return;

    const rootsToScan = Array.from(pendingRoots);
    pendingRoots.clear();
    if (rootsToScan.length === 0) return;

    window.requestAnimationFrame(() => {
      if (!isThemeActive || isUserScrolling) {
        rootsToScan.forEach((r) => pendingRoots.add(r));
        return;
      }

      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 720;
      const writes: AttrWrite[] = [];

      for (const root of rootsToScan) {
        if (!root.isConnected) continue;
        collectElementWrites(root, vw, vh, writes, true);
        const descendants = root.querySelectorAll('*');
        const limit = Math.min(descendants.length, 600);
        for (let i = 0; i < limit; i++) {
          collectElementWrites(descendants[i], vw, vh, writes, false);
        }
      }

      flushWrites(writes);
    });
  }, 180);
}

function handlePassiveScroll(): void {
  isUserScrolling = true;

  if (scrollIdleTimer !== null) {
    window.clearTimeout(scrollIdleTimer);
  }

  scrollIdleTimer = window.setTimeout(() => {
    scrollIdleTimer = null;
    isUserScrolling = false;
    if (pendingRoots.size > 0) {
      schedulePendingRootScan();
    }
  }, 220);
}

function handleDocumentInteraction(): void {
  if (!isThemeActive) return;
  if (overlayScanTimer !== null) {
    window.clearTimeout(overlayScanTimer);
  }

  overlayScanTimer = window.setTimeout(() => {
    overlayScanTimer = null;
    if (!isThemeActive || isUserScrolling) return;
    window.requestAnimationFrame(() => scanPriorityContainers(true));
  }, 90);
}

function startSurfaceObserver(): void {
  if (!surfaceObserver && document.body) {
    surfaceObserver = new MutationObserver((mutations) => {
      let hasChanges = false;

      for (const m of mutations) {
        if (m.type === 'childList') {
          if (
            m.addedNodes.length > 0 &&
            m.target instanceof Element &&
            !isTamoNestInternalHost(m.target)
          ) {
            pendingRoots.add(m.target);
            hasChanges = true;
          }

          m.addedNodes.forEach((node) => {
            if (node instanceof Element && !isTamoNestInternalHost(node)) {
              pendingRoots.add(node);
              hasChanges = true;
            }
          });
        } else if (
          m.type === 'attributes' &&
          m.target instanceof Element &&
          !isTamoNestInternalHost(m.target)
        ) {
          pendingRoots.add(m.target);
          hasChanges = true;
        }
      }

      if (hasChanges) {
        schedulePendingRootScan();
      }
    });

    // Zero scroll storm: style/class mutations ko watch nahi karte!
    surfaceObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['open', 'data-state'],
    });

    document.addEventListener('click', handleDocumentInteraction, {
      capture: true,
      passive: true,
    });

    window.addEventListener('scroll', handlePassiveScroll, {
      capture: true,
      passive: true,
    });
  }

  if (!headObserver && document.head) {
    headObserver = new MutationObserver((mutations) => {
      let hasNewStylesheet = false;

      for (const m of mutations) {
        m.addedNodes.forEach((node) => {
          if (node instanceof HTMLStyleElement && node.id !== STYLE_TAG_ID) {
            hasNewStylesheet = true;
          } else if (
            node instanceof HTMLLinkElement &&
            node.rel === 'stylesheet'
          ) {
            hasNewStylesheet = true;
            node.addEventListener('load', () => scheduleFullRescan(120), {
              once: true,
            });
          }
        });
      }

      if (hasNewStylesheet) {
        scheduleFullRescan(220);
      }
    });

    headObserver.observe(document.head, { childList: true });
  }

  if (!hasLoadListener && document.readyState !== 'complete') {
    window.addEventListener('load', handleWindowLoad);
    hasLoadListener = true;
  }
}

function stopSurfaceObserverAndClean(): void {
  if (surfaceObserver) {
    surfaceObserver.disconnect();
    surfaceObserver = null;
  }

  if (headObserver) {
    headObserver.disconnect();
    headObserver = null;
  }

  if (hasLoadListener) {
    window.removeEventListener('load', handleWindowLoad);
    hasLoadListener = false;
  }

  document.removeEventListener('click', handleDocumentInteraction, {
    capture: true,
  });

  window.removeEventListener('scroll', handlePassiveScroll, {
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

  if (scrollIdleTimer !== null) {
    window.clearTimeout(scrollIdleTimer);
    scrollIdleTimer = null;
  }

  if (fullRescanTimer !== null) {
    window.clearTimeout(fullRescanTimer);
    fullRescanTimer = null;
  }

  clearSettleTimers();

  if (chunkRafId !== null) {
    window.cancelAnimationFrame(chunkRafId);
    chunkRafId = null;
  }

  isUserScrolling = false;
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

  const accent = sanitizeHexColor(settings.customAccent || '', preset.accent);
  const glowPrimary = sanitizeHexColor(preset.glowPrimary, accent);
  const glowSecondary = sanitizeHexColor(preset.glowSecondary, accent);
  const bg = sanitizeHexColor(preset.background, '#070b1a');
  const bg2 = sanitizeHexColor(preset.backgroundSecondary, '#111834');
  const text = sanitizeHexColor(preset.text, '#eef2ff');

  return {
    pattern: preset.pattern,
    bg,
    bg2,
    text,
    textMuted: hexToRgba(text, 0.74),
    accent,
    glowSecondaryHex: glowSecondary,
    glow1: hexToRgba(glowPrimary, 0.34),
    glow2: hexToRgba(glowSecondary, 0.26),
    accentSoft: hexToRgba(accent, 0.22),
    glass: hexToRgba(bg2, 0.56),
    headerGlass: hexToRgba(bg, 0.78),
    glassStrong: hexToRgba(bg, 0.92),
    chip: hexToRgba(bg2, 0.68),
    glassBorder: hexToRgba(accent, 0.28),
    subtleBorder: 'rgba(255, 255, 255, 0.11)',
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
      // Fallback below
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
  isThemeActive = false;
  removeThemeArtOverlay();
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
    /* Custom Website Typography (Preserves Icon Fonts & Code Blocks!) */
    body,
    h1, h2, h3, h4, h5, h6,
    p, li, a, td, th, blockquote, label,
    input, textarea, select,
    button:not([class*="icon"]):not([class*="symbol"]),
    yt-formatted-string {
      font-family: ${selectedFont.stack} !important;
      ${selectedFont.id === 'readable' ? 'letter-spacing: 0.025em !important; line-height: 1.65 !important;' : ''}
    }

    .material-icons,
    .material-symbols-outlined,
    .material-symbols-rounded,
    .material-symbols-sharp,
    .google-symbols,
    mat-icon {
      font-family: 'Google Symbols', 'Material Symbols Outlined', 'Material Symbols Rounded', 'Material Icons' !important;
    }

    code, pre, kbd, samp {
      font-family: 'Cascadia Code', Consolas, 'Courier New', monospace !important;
    }
  `
      : '';

  const nextCss = `
    /* 1. Universal Native CSS Variable Bridge */
    :root,
    html,
    body,
    html.dark,
    html.light,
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
      --tamonest-header-glass: ${p.headerGlass};
      --tamonest-glass-strong: ${p.glassStrong};
      --tamonest-chip: ${p.chip};
      --tamonest-border: ${p.glassBorder};
      --tamonest-subtle-border: ${p.subtleBorder};

      /* ChatGPT / OpenAI */
      --main-surface-primary: transparent !important;
      --main-surface-secondary: ${p.glass} !important;
      --main-surface-tertiary: ${p.glassStrong} !important;
      --main-surface-background: transparent !important;
      --sidebar-surface-primary: ${p.glass} !important;
      --sidebar-surface-secondary: ${p.chip} !important;
      --composer-surface: ${p.glassStrong} !important;
      --bg-primary: transparent !important;
      --bg-secondary: ${p.glass} !important;
      --bg-elevated-primary: ${p.glassStrong} !important;
      --bg-elevated-secondary: ${p.glass} !important;
      --text-primary: ${p.text} !important;
      --text-secondary: ${p.textMuted} !important;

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

      /* LinkedIn */
      --color-background-canvas: transparent !important;
      --color-background-canvas-tint: transparent !important;
      --color-background-container: ${p.glass} !important;
      --color-background-container-tint: ${p.chip} !important;
      --color-text: ${p.text} !important;
      --color-text-low-emphasis: ${p.textMuted} !important;
      --color-border-faint: ${p.subtleBorder} !important;

      /* Google Search */
      --xhUGwc: transparent !important;
      --COJube: transparent !important;
      --mXRZqc: transparent !important;

      /* YouTube */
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
      --page-header-bgColor: ${p.headerGlass} !important;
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
      --color-header-bg: ${p.headerGlass} !important;
      --color-fg-default: ${p.text} !important;
      --color-fg-muted: ${p.textMuted} !important;
      --color-accent-fg: ${p.accent} !important;
      --color-border-default: ${p.subtleBorder} !important;

      color-scheme: dark;
    }

    /* 2. 60-FPS GPU-Composited Static Aurora Backdrop (Zero scroll repaint!) */
    html {
      background-color: var(--tamonest-bg) !important;
      min-height: 100% !important;
      color: var(--tamonest-text) !important;
    }

    html::before {
      content: "" !important;
      position: fixed !important;
      inset: 0 !important;
      z-index: -1 !important;
      pointer-events: none !important;
      transform: translateZ(0) !important;
      background-color: var(--tamonest-bg) !important;
      background-image:
        radial-gradient(ellipse 65% 55% at 10% 12%, var(--tamonest-glow-1) 0%, transparent 65%),
        radial-gradient(ellipse 60% 50% at 88% 18%, var(--tamonest-glow-2) 0%, transparent 65%),
        radial-gradient(ellipse 70% 55% at 50% 96%, var(--tamonest-glow-1) 0%, transparent 68%),
        linear-gradient(145deg, var(--tamonest-bg) 0%, var(--tamonest-bg-2) 100%) !important;
      background-repeat: no-repeat !important;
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
    .application-main,
    .scaffold-layout {
      background-color: transparent !important;
      color: var(--tamonest-text) !important;
    }

    /* 3. Neutral Gradient Fade, Pseudo-Mask & White-Shadow Cleaners */
    [${GRADIENT_ATTR}="strip"] {
      background-image: none !important;
    }

    [${CLEAR_BEFORE_ATTR}="1"]::before {
      background-color: transparent !important;
      background-image: none !important;
      box-shadow: none !important;
    }

    [${CLEAR_AFTER_ATTR}="1"]::after {
      background-color: transparent !important;
      background-image: none !important;
      box-shadow: none !important;
    }

    [${CLEAR_SHADOW_ATTR}="1"] {
      box-shadow: none !important;
    }

    /* 4. Lightweight Frosted Glass Dropdowns, Menus & Popovers */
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
    .msg-overlay-list-bubble,
    dialog,
    [role="dialog"],
    [role="menu"],
    [role="listbox"],
    [aria-modal="true"] {
      background-color: var(--tamonest-glass-strong) !important;
      backdrop-filter: blur(12px) !important;
      -webkit-backdrop-filter: blur(12px) !important;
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

    /* 5. Smart Surface Layers (Fast GPU scrolling!) */
    [${SURFACE_ATTR}="canvas"] {
      background-color: transparent !important;
      background-image: none !important;
    }

    [${SURFACE_ATTR}="header-glass"] {
      background-color: var(--tamonest-header-glass) !important;
      background-image: none !important;
      backdrop-filter: blur(10px) !important;
      -webkit-backdrop-filter: blur(10px) !important;
      border-color: var(--tamonest-subtle-border) !important;
    }

    [${SURFACE_ATTR}="glass"] {
      background-color: var(--tamonest-glass) !important;
      border-color: var(--tamonest-subtle-border) !important;
    }

    [${SURFACE_ATTR}="glass-blur"] {
      background-color: var(--tamonest-glass-strong) !important;
      backdrop-filter: blur(10px) !important;
      -webkit-backdrop-filter: blur(10px) !important;
      border-color: var(--tamonest-border) !important;
    }

    [${SURFACE_ATTR}="chip"] {
      background-color: var(--tamonest-chip) !important;
      border-color: var(--tamonest-subtle-border) !important;
    }

    /* 6. Smart Auto-Contrast Text & Monochrome Icons */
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

    /* 7. Frosted Search Bars & Prompt Boxes */
    [role="search"],
    yt-searchbox,
    .ytSearchboxComponentInputBox,
    .input-area-container,
    input-container {
      background-color: var(--tamonest-glass-strong) !important;
      backdrop-filter: blur(10px) !important;
      -webkit-backdrop-filter: blur(10px) !important;
      border-color: var(--tamonest-border) !important;
    }

    [role="search"] input,
    [role="search"] textarea,
    form[action="/search"] input,
    form[action="/search"] textarea,
    yt-searchbox input,
    .ytSearchboxComponentInput,
    .input-area-container textarea,
    rich-textarea .ql-editor,
    #prompt-textarea {
      background: transparent !important;
      border-color: transparent !important;
      box-shadow: none !important;
      color: var(--tamonest-text) !important;
    }

    input::placeholder,
    textarea::placeholder {
      color: var(--tamonest-text-muted) !important;
    }

    /* 8. Crisp Typography & Links */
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

    /* 9. Matching Sleek Scrollbar */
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

  isThemeActive = true;
  applyCssToDocument(nextCss);
  mountThemeArtOverlay(p.pattern, p.accent, p.glowSecondaryHex);
  scanDocumentFull(true);
  startSurfaceObserver();
  scheduleInitialSettleScans();
}