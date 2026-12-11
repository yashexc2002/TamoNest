type PetActivity = 'walking' | 'sitting' | 'sleeping';

export interface PetWidgetController {
  setLevel: (level: number) => void;
  react: (message: string) => void;
}

const HOST_ID = 'tamonest-pet-host';

const CLICK_MESSAGES = [
  'Keep focusing! ✨',
  'You got this! 💪',
  'Let’s earn XP! 🌟',
  'Stay hydrated! 💧',
];

const LEVEL_EMOJI: Record<number, string> = {
  1: '🐣',
  2: '🐥',
  3: '🦉',
  4: '🦅',
  5: '🐉',
};

const ACTIVITY_LABELS: Record<PetActivity, string> = {
  walking: 'Walk',
  sitting: 'Sit',
  sleeping: 'Sleep',
};

const ACTIVITY_ORDER: PetActivity[] = ['walking', 'sitting', 'sleeping'];

let activeController: PetWidgetController | null = null;

export function mountPetWidget(initialLevel = 1): PetWidgetController | null {
  if (document.getElementById(HOST_ID) && activeController) {
    activeController.setLevel(initialLevel);
    return activeController;
  }

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.position = 'fixed';
  host.style.right = '24px';
  host.style.bottom = '24px';
  host.style.zIndex = '2147483647';
  host.style.fontFamily = 'system-ui, -apple-system, sans-serif';

  const shadow = host.attachShadow({ mode: 'open' });

  shadow.innerHTML = `
    <style>
      :host {
        all: initial;
        font-family: system-ui, -apple-system, sans-serif;
      }

      .pet-shell {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        user-select: none;
        touch-action: none;
      }

      .pet-bubble {
        position: absolute;
        bottom: 78px;
        white-space: nowrap;
        background: #0f172a;
        color: #f8fafc;
        border: 1px solid #4f46e5;
        border-radius: 10px;
        padding: 5px 10px;
        font-size: 12px;
        font-weight: 600;
        box-shadow: 0 8px 20px rgba(0, 0, 0, 0.35);
        opacity: 0;
        transform: translateY(6px);
        pointer-events: none;
        transition: opacity 0.2s ease, transform 0.2s ease;
      }

      .pet-bubble.visible {
        opacity: 1;
        transform: translateY(0);
      }

      .pet-controls {
        display: flex;
        gap: 4px;
        margin-bottom: 6px;
        opacity: 0;
        transition: opacity 0.2s ease;
      }

      .pet-shell:hover .pet-controls {
        opacity: 1;
      }

      .ctrl-btn {
        border: 1px solid #334155;
        background: #0f172a;
        color: #e2e8f0;
        border-radius: 999px;
        padding: 2px 8px;
        font-size: 10px;
        font-weight: 600;
        cursor: pointer;
      }

      .ctrl-btn:hover {
        background: #4f46e5;
        border-color: #6366f1;
        color: #ffffff;
      }

      .pet-avatar {
        width: 56px;
        height: 56px;
        border-radius: 999px;
        background: linear-gradient(135deg, #1e1b4b, #312e81);
        border: 2px solid #6366f1;
        box-shadow: 0 10px 25px rgba(15, 23, 42, 0.45);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 28px;
        cursor: grab;
        transition: transform 0.18s ease, box-shadow 0.2s ease;
      }

      .pet-avatar:active {
        cursor: grabbing;
      }

      .pet-avatar.walking {
        animation: tamo-walk 1.1s ease-in-out infinite;
      }

      .pet-avatar.sitting {
        animation: tamo-sit 2.6s ease-in-out infinite;
      }

      .pet-avatar.sleeping {
        opacity: 0.85;
        animation: tamo-sleep 3.2s ease-in-out infinite;
      }

      .pet-avatar.paused {
        animation-play-state: paused !important;
      }

      .pet-avatar.hop {
        transform: scale(1.22) translateY(-10px);
        box-shadow: 0 0 24px rgba(99, 102, 241, 0.85);
      }

      .restore-pill {
        display: none;
        align-items: center;
        gap: 6px;
        border: 1px solid #4f46e5;
        background: #0f172a;
        color: #f8fafc;
        border-radius: 999px;
        padding: 6px 12px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        box-shadow: 0 6px 16px rgba(0, 0, 0, 0.35);
      }

      .restore-pill:hover {
        background: #312e81;
      }

      .hidden {
        display: none !important;
      }

      .restore-pill.visible {
        display: flex;
      }

      @keyframes tamo-walk {
        0%, 100% { transform: translateY(0) rotate(-3deg); }
        50% { transform: translateY(-6px) rotate(3deg); }
      }

      @keyframes tamo-sit {
        0%, 100% { transform: scale(1); }
        50% { transform: scale(1.03); }
      }

      @keyframes tamo-sleep {
        0%, 100% { transform: translateY(0) scale(0.97); }
        50% { transform: translateY(2px) scale(1.01); }
      }

      @media (prefers-reduced-motion: reduce) {
        .pet-avatar {
          animation: none !important;
          transition: none !important;
        }
      }
    </style>

    <div class="pet-shell" id="pet-shell">
      <div class="pet-bubble" id="pet-bubble"></div>

      <div class="pet-controls">
        <button type="button" class="ctrl-btn" id="mode-btn" title="Switch animation">
          Walk
        </button>
        <button type="button" class="ctrl-btn" id="hide-btn" title="Hide Tamo Pet">
          Hide
        </button>
      </div>

      <div class="pet-avatar walking" id="pet-avatar" title="Click to interact, drag to move">
        🐣
      </div>
    </div>

    <button type="button" class="restore-pill" id="restore-btn" title="Show Tamo Pet">
      🐣 Show Tamo
    </button>
  `;

  const shell = shadow.getElementById('pet-shell');
  const avatar = shadow.getElementById('pet-avatar');
  const bubble = shadow.getElementById('pet-bubble');
  const modeBtn = shadow.getElementById('mode-btn');
  const hideBtn = shadow.getElementById('hide-btn');
  const restoreBtn = shadow.getElementById('restore-btn');

  if (!shell || !avatar || !bubble || !modeBtn || !hideBtn || !restoreBtn) {
    return null;
  }

  let currentLevel = initialLevel;
  let activityIndex = 0;
  let bubbleTimer: number | null = null;
  let msgIndex = 0;

  const getEvolutionEmoji = () => LEVEL_EMOJI[currentLevel] ?? '🐉';

  const syncAnimationPause = () => {
    // Hidden browser tabs mein animation pause karke battery bachata hai
    avatar.classList.toggle('paused', document.hidden);
  };

  document.addEventListener('visibilitychange', syncAnimationPause);

  const renderSprite = () => {
    const activity = ACTIVITY_ORDER[activityIndex];
    avatar.classList.remove('walking', 'sitting', 'sleeping');
    avatar.classList.add(activity);
    avatar.textContent = activity === 'sleeping' ? '😴' : getEvolutionEmoji();
    modeBtn.textContent = ACTIVITY_LABELS[activity];
    restoreBtn.textContent = `${getEvolutionEmoji()} Show Tamo`;
    syncAnimationPause();
  };

  const showBubble = (text: string) => {
    bubble.textContent = text;
    bubble.classList.add('visible');

    if (bubbleTimer !== null) {
      window.clearTimeout(bubbleTimer);
    }

    bubbleTimer = window.setTimeout(() => {
      bubble.classList.remove('visible');
    }, 2200);
  };

  const triggerHop = () => {
    avatar.classList.add('hop');
    window.setTimeout(() => avatar.classList.remove('hop'), 280);
  };

  modeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    activityIndex = (activityIndex + 1) % ACTIVITY_ORDER.length;
    renderSprite();
    showBubble(`Mode: ${ACTIVITY_LABELS[ACTIVITY_ORDER[activityIndex]]}`);
  });

  hideBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    shell.classList.add('hidden');
    restoreBtn.classList.add('visible');
  });

  restoreBtn.addEventListener('click', () => {
    restoreBtn.classList.remove('visible');
    shell.classList.remove('hidden');
    showBubble(`I am back! ${getEvolutionEmoji()}`);
  });

  // Drag & Click Logic (Pointer Events)
  let isDragging = false;
  let hasMoved = false;
  let startX = 0;
  let startY = 0;
  let initialLeft = 0;
  let initialTop = 0;

  avatar.addEventListener('pointerdown', (e: PointerEvent) => {
    isDragging = true;
    hasMoved = false;
    startX = e.clientX;
    startY = e.clientY;

    const rect = host.getBoundingClientRect();
    initialLeft = rect.left;
    initialTop = rect.top;

    host.style.left = `${initialLeft}px`;
    host.style.top = `${initialTop}px`;
    host.style.right = 'auto';
    host.style.bottom = 'auto';

    avatar.setPointerCapture(e.pointerId);
  });

  avatar.addEventListener('pointermove', (e: PointerEvent) => {
    if (!isDragging) return;

    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    if (Math.hypot(dx, dy) > 5) {
      hasMoved = true;
    }

    if (!hasMoved) return;

    const maxLeft = window.innerWidth - host.offsetWidth - 8;
    const maxTop = window.innerHeight - host.offsetHeight - 8;

    const nextLeft = Math.max(8, Math.min(maxLeft, initialLeft + dx));
    const nextTop = Math.max(8, Math.min(maxTop, initialTop + dy));

    host.style.left = `${nextLeft}px`;
    host.style.top = `${nextTop}px`;
  });

  avatar.addEventListener('pointerup', (e: PointerEvent) => {
    if (!isDragging) return;
    isDragging = false;
    avatar.releasePointerCapture(e.pointerId);

    if (!hasMoved) {
      triggerHop();
      const message = CLICK_MESSAGES[msgIndex % CLICK_MESSAGES.length];
      msgIndex += 1;
      showBubble(message);
    }
  });

  renderSprite();
  document.body.appendChild(host);

  activeController = {
    setLevel: (level: number) => {
      currentLevel = level;
      renderSprite();
    },
    react: (message: string) => {
      triggerHop();
      showBubble(message);
    },
  };

  return activeController;
}