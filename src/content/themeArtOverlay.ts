import { sanitizeHexColor } from '../shared/utils/security';
import type { ThemePatternId } from '../shared/types';

export const THEME_ART_HOST_ID = 'tamonest-theme-art-host';

let lastRenderedKey = '';
let visibilityHandler: (() => void) | null = null;

function buildPatternMarkup(
  pattern: ThemePatternId,
  primary: string,
  secondary: string
): string {
  if (pattern === 'web') {
    return `
      <!-- Top-Left Spider Web -->
      <svg class="corner tl" viewBox="0 0 260 260" fill="none">
        <g stroke="${primary}" stroke-width="1.5" stroke-linecap="round">
          <path d="M0 0 L250 55 M0 0 L220 135 M0 0 L165 205 M0 0 L95 245 M0 0 L28 258"/>
          <path d="M46 10 Q40 28 32 36 Q22 44 5 48"/>
          <path d="M98 22 Q86 60 66 80 Q44 100 11 104"/>
          <path d="M155 34 Q136 94 104 128 Q68 158 17 166"/>
          <path d="M214 47 Q188 130 142 176 Q92 216 23 226"/>
        </g>
      </svg>

      <!-- Top-Right Hanging Silk String & Minimalist Spider -->
      <svg class="corner tr web-drop" viewBox="0 0 140 220" fill="none">
        <line x1="88" y1="0" x2="88" y2="128" stroke="${primary}" stroke-width="1.3" stroke-dasharray="4 3"/>
        <g stroke="${primary}" fill="${primary}" stroke-width="1.5" stroke-linecap="round">
          <ellipse cx="88" cy="138" rx="6" ry="8"/>
          <circle cx="88" cy="150" r="4"/>
          <path d="M82 135 L68 124 L62 134 M82 140 L65 138 L60 149 M83 145 L68 152 L65 164" fill="none"/>
          <path d="M94 135 L108 124 L114 134 M94 140 L111 138 L116 149 M93 145 L108 152 L111 164" fill="none"/>
        </g>
      </svg>

      <!-- Bottom-Right Mirrored Blue/Crimson Web -->
      <svg class="corner br" viewBox="0 0 280 280" fill="none">
        <g stroke="${secondary}" stroke-width="1.5" stroke-linecap="round">
          <path d="M280 280 L25 225 M280 280 L55 140 M280 280 L115 68 M280 280 L185 26 M280 280 L252 12"/>
          <path d="M232 269 Q238 250 248 240 Q258 230 274 226"/>
          <path d="M178 257 Q192 216 214 194 Q238 172 268 166"/>
          <path d="M120 245 Q142 182 178 148 Q214 114 262 106"/>
          <path d="M62 232 Q92 148 140 102 Q190 58 256 46"/>
        </g>
      </svg>
    `;
  }

  if (pattern === 'reactor') {
    return `
      <!-- Top-Right Glowing Arc Reactor HUD -->
      <svg class="corner tr reactor-pulse" viewBox="0 0 260 260" fill="none">
        <g stroke="${primary}" stroke-linecap="round">
          <circle cx="155" cy="105" r="88" stroke-width="1.4" stroke-dasharray="14 8"/>
          <circle cx="155" cy="105" r="72" stroke-width="2.6" stroke-dasharray="22 12"/>
          <circle cx="155" cy="105" r="54" stroke-width="1.4" stroke="${secondary}"/>
          <circle cx="155" cy="105" r="36" stroke-width="2" stroke-dasharray="8 6"/>
          <polygon points="155,75 182,123 128,123" stroke-width="2" fill="${primary}" fill-opacity="0.14"/>
          <circle cx="155" cy="108" r="10" fill="${primary}" fill-opacity="0.35"/>
          <path d="M155 17 V33 M155 177 V193 M67 105 H83 M227 105 H243" stroke-width="2"/>
        </g>
      </svg>

      <!-- Bottom-Left JARVIS Hex-Mesh & HUD Brackets -->
      <svg class="corner bl" viewBox="0 0 240 220" fill="none">
        <g stroke="${secondary}" stroke-width="1.4">
          <path d="M18 140 V202 H92 M32 188 H128" stroke="${primary}" stroke-width="1.8"/>
          <polygon points="48,132 68,120 88,132 88,156 68,168 48,156"/>
          <polygon points="88,156 108,144 128,156 128,180 108,192 88,180"/>
          <polygon points="88,108 108,96 128,108 128,132 108,144 88,132"/>
          <circle cx="156" cy="176" r="14" stroke-dasharray="5 4"/>
          <circle cx="156" cy="176" r="4" fill="${primary}"/>
        </g>
      </svg>
    `;
  }

  if (pattern === 'gadget') {
    return `
      <!-- Top-Right Clouds & Bamboo-Copter -->
      <svg class="corner tr float-slow" viewBox="0 0 260 220" fill="none">
        <g stroke="${primary}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
          <path d="M115 74 Q126 54 148 60 Q168 46 188 62 Q208 62 212 80 Q212 96 192 96 H120 Q104 96 106 82 Q108 75 115 74 Z"/>
          <line x1="158" y1="120" x2="158" y2="150" stroke="${secondary}" stroke-width="2"/>
          <ellipse cx="158" cy="120" rx="34" ry="5.5" stroke="${secondary}" stroke-width="2"/>
          <path d="M144 150 H172 A14 14 0 0 1 144 150 Z" stroke="${secondary}"/>
          <path d="M222 126 L225 134 L233 137 L225 140 L222 148 L219 140 L211 137 L219 134 Z" fill="${secondary}" stroke="none"/>
          <circle cx="96" cy="126" r="3" fill="${primary}" stroke="none"/>
        </g>
      </svg>

      <!-- Bottom-Left 4D Pocket & Golden Collar Bell -->
      <svg class="corner bl" viewBox="0 0 240 220" fill="none">
        <g stroke="${primary}" stroke-width="1.6" stroke-linecap="round">
          <circle cx="88" cy="148" r="56" stroke-dasharray="8 6"/>
          <path d="M46 144 H130 A42 42 0 0 1 46 144 Z" stroke-width="2"/>
          <circle cx="170" cy="166" r="22" stroke="${secondary}" stroke-width="2"/>
          <line x1="149" y1="160" x2="191" y2="160" stroke="${secondary}" stroke-width="1.8"/>
          <line x1="149" y1="164" x2="191" y2="164" stroke="${secondary}" stroke-width="1.2"/>
          <circle cx="170" cy="173" r="4" fill="${secondary}" stroke="none"/>
          <line x1="170" y1="177" x2="170" y2="188" stroke="${secondary}" stroke-width="1.8"/>
        </g>
      </svg>
    `;
  }

  if (pattern === 'cyber') {
    return `
      <!-- Top-Left Neon Circuit Traces -->
      <svg class="corner tl" viewBox="0 0 260 190" fill="none">
        <g stroke="${primary}" stroke-width="1.6" stroke-linecap="round">
          <path d="M0 32 H88 L112 56 H190"/>
          <path d="M0 64 H62 L92 94 H146" stroke="${secondary}"/>
          <path d="M36 0 V46 L68 78 V136"/>
          <circle cx="194" cy="56" r="4.5" fill="${primary}"/>
          <circle cx="150" cy="94" r="4" fill="${secondary}"/>
          <circle cx="68" cy="140" r="4" fill="${primary}"/>
          <path d="M16 16 H44 M16 16 V44" stroke="${secondary}" stroke-width="2.2"/>
        </g>
      </svg>

      <!-- Bottom-Right Synthwave Perspective Grid -->
      <svg class="corner br" viewBox="0 0 300 200" fill="none">
        <g stroke="${secondary}" stroke-width="1.3">
          <path d="M40 200 L140 90 M95 200 L175 90 M155 200 L210 90 M215 200 L248 90 M275 200 L288 90"/>
          <line x1="120" y1="104" x2="300" y2="104" stroke="${primary}"/>
          <line x1="94" y1="126" x2="300" y2="126"/>
          <line x1="68" y1="154" x2="300" y2="154" stroke="${primary}"/>
          <line x1="42" y1="184" x2="300" y2="184"/>
          <path d="M284 184 V154 M284 184 H254" stroke="${primary}" stroke-width="2.2"/>
        </g>
      </svg>
    `;
  }

  if (pattern === 'leaves') {
    return `
      <!-- Top-Right Hanging Emerald Vine & Fireflies -->
      <svg class="corner tr float-slow" viewBox="0 0 240 240" fill="none">
        <g stroke="${primary}" stroke-width="1.6" stroke-linecap="round">
          <path d="M225 0 Q190 65 150 115 Q125 148 108 190"/>
          <path d="M196 42 Q165 30 156 54 Q178 66 196 42 Z" fill="${primary}" fill-opacity="0.14"/>
          <path d="M174 82 Q204 80 202 106 Q178 108 174 82 Z" fill="${secondary}" fill-opacity="0.14"/>
          <path d="M144 126 Q112 118 110 144 Q134 150 144 126 Z" fill="${primary}" fill-opacity="0.14"/>
          <path d="M126 164 Q152 166 146 190 Q126 188 126 164 Z" fill="${secondary}" fill-opacity="0.14"/>
          <circle cx="92" cy="76" r="3" fill="${primary}" stroke="none"/>
          <circle cx="194" cy="148" r="2.5" fill="${secondary}" stroke="none"/>
        </g>
      </svg>

      <!-- Bottom-Left Botanical Fern & Glow Fireflies -->
      <svg class="corner bl" viewBox="0 0 260 240" fill="none">
        <g stroke="${primary}" stroke-width="1.6" stroke-linecap="round">
          <path d="M12 238 Q56 172 118 128 Q148 106 182 94"/>
          <path d="M46 192 Q28 164 56 158 Q70 176 46 192 Z" fill="${primary}" fill-opacity="0.15"/>
          <path d="M76 164 Q108 168 104 192 Q78 190 76 164 Z" fill="${secondary}" fill-opacity="0.15"/>
          <path d="M106 138 Q94 110 120 108 Q130 126 106 138 Z" fill="${primary}" fill-opacity="0.15"/>
          <path d="M138 116 Q166 122 160 144 Q138 140 138 116 Z" fill="${secondary}" fill-opacity="0.15"/>
          <circle cx="188" cy="166" r="3" fill="${primary}" stroke="none"/>
          <circle cx="66" cy="108" r="2.5" fill="${secondary}" stroke="none"/>
        </g>
      </svg>
    `;
  }

  return `
    <!-- Top-Right Crescent Moon & Constellation -->
    <svg class="corner tr float-slow" viewBox="0 0 260 240" fill="none">
      <g stroke="${primary}" stroke-width="1.4" stroke-linecap="round">
        <path d="M188 46 A34 34 0 1 0 218 96 A26 26 0 1 1 188 46 Z" fill="${primary}" fill-opacity="0.18" stroke-width="1.8"/>
        <path d="M88 62 L124 88 L112 132 L162 152 L204 134" stroke="${secondary}" stroke-dasharray="4 4"/>
        <circle cx="88" cy="62" r="3.5" fill="${primary}" stroke="none"/>
        <circle cx="124" cy="88" r="3" fill="${secondary}" stroke="none"/>
        <circle cx="112" cy="132" r="3.5" fill="${primary}" stroke="none"/>
        <circle cx="162" cy="152" r="3" fill="${secondary}" stroke="none"/>
        <circle cx="204" cy="134" r="3.5" fill="${primary}" stroke="none"/>
        <path d="M148 44 L151 52 L159 55 L151 58 L148 66 L145 58 L137 55 L145 52 Z" fill="${primary}" stroke="none"/>
      </g>
    </svg>

    <!-- Bottom-Left Cosmic Orbit & Stardust -->
    <svg class="corner bl" viewBox="0 0 240 220" fill="none">
      <g stroke="${secondary}" stroke-width="1.3">
        <ellipse cx="78" cy="164" rx="64" ry="22" transform="rotate(-24 78 164)" stroke-dasharray="6 6"/>
        <circle cx="78" cy="164" r="14" stroke="${primary}" fill="${primary}" fill-opacity="0.16"/>
        <circle cx="136" cy="138" r="4" fill="${secondary}" stroke="none"/>
        <path d="M44 102 L46 108 L52 110 L46 112 L44 118 L42 112 L36 110 L42 108 Z" fill="${primary}" stroke="none"/>
        <circle cx="156" cy="186" r="2.5" fill="${primary}" stroke="none"/>
      </g>
    </svg>
  `;
}

export function removeThemeArtOverlay(): void {
  lastRenderedKey = '';
  if (visibilityHandler) {
    document.removeEventListener('visibilitychange', visibilityHandler);
    visibilityHandler = null;
  }
  const existing = document.getElementById(THEME_ART_HOST_ID);
  if (existing) {
    existing.remove();
  }
}

export function mountThemeArtOverlay(
  pattern: ThemePatternId,
  primaryHex: string,
  secondaryHex: string
): void {
  const safePrimary = sanitizeHexColor(primaryHex, '#818cf8');
  const safeSecondary = sanitizeHexColor(secondaryHex, safePrimary);
  const nextKey = `${pattern}|${safePrimary}\vert{}${safeSecondary}`;

  let host = document.getElementById(THEME_ART_HOST_ID);
  if (host && lastRenderedKey === nextKey) return;

  if (!host) {
    host = document.createElement('div');
    host.id = THEME_ART_HOST_ID;
    host.setAttribute('aria-hidden', 'true');
    host.style.position = 'fixed';
    host.style.inset = '0';
    host.style.pointerEvents = 'none';
    host.style.zIndex = '2147483645';
    host.style.overflow = 'hidden';
    host.style.contain = 'strict';
    (document.documentElement || document.body).appendChild(host);
  }

  const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
  const artwork = buildPatternMarkup(pattern, safePrimary, safeSecondary);

  shadow.innerHTML = `
    <style>
      :host {
        all: initial;
        pointer-events: none;
      }

      .art-layer {
        position: fixed;
        inset: 0;
        pointer-events: none;
        overflow: hidden;
        contain: strict;
      }

      .art-layer.paused .corner {
        animation-play-state: paused !important;
      }

      .corner {
        position: absolute;
        pointer-events: none;
        opacity: 0.30;
        transform: translateZ(0);
      }

      .tl { top: 0; left: 0; width: 240px; height: auto; }
      .tr { top: 0; right: 0; width: 240px; height: auto; }
      .bl { bottom: 0; left: 0; width: 230px; height: auto; }
      .br { bottom: 0; right: 0; width: 260px; height: auto; }

      .web-drop {
        width: 126px;
        right: 36px;
        opacity: 0.36;
      }

      .float-slow {
        animation: tamo-art-float 8s ease-in-out infinite;
        will-change: transform;
      }

      .reactor-pulse {
        animation: tamo-art-pulse 6s ease-in-out infinite;
        will-change: opacity;
      }

      @keyframes tamo-art-float {
        0%, 100% { transform: translate3d(0, 0, 0); }
        50% { transform: translate3d(0, 6px, 0); }
      }

      @keyframes tamo-art-pulse {
        0%, 100% { opacity: 0.26; }
        50% { opacity: 0.40; }
      }

      @media (prefers-reduced-motion: reduce) {
        .float-slow,
        .reactor-pulse {
          animation: none !important;
        }
      }
    </style>

    <div class="art-layer" id="art-layer">${artwork}</div>
  `;

  const layer = shadow.getElementById('art-layer');
  if (visibilityHandler) {
    document.removeEventListener('visibilitychange', visibilityHandler);
  }
  visibilityHandler = () => {
    layer?.classList.toggle('paused', document.hidden);
  };
  visibilityHandler();
  document.addEventListener('visibilitychange', visibilityHandler);

  lastRenderedKey = nextKey;
}