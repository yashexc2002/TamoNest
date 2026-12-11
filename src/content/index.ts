import { mountPetWidget, type PetWidgetController } from './petWidget';
import { applyThemeToPage, removeThemeFromPage } from './themeApplier';
import {
  getStorageValue,
  resolveThemeForHost,
} from '../shared/storage/storage';
import type { ContentMessage, PetState } from '../shared/types';

let petController: PetWidgetController | null = null;

async function syncCurrentPageTheme(): Promise<void> {
  const { settings } = await resolveThemeForHost(window.location.hostname);
  applyThemeToPage(settings);
}

async function initTamoNestContent(): Promise<void> {
  console.log('TamoNest Content Script loaded on:', window.location.hostname);

  const [petState, { settings }] = await Promise.all([
    getStorageValue('petState'),
    resolveThemeForHost(window.location.hostname),
  ]);

  petController = mountPetWidget(petState.level);
  applyThemeToPage(settings);
}

chrome.runtime.onMessage.addListener(
  (message: ContentMessage, _sender, sendResponse) => {
    if (message.type === 'APPLY_THEME') {
      applyThemeToPage(message.settings);
      sendResponse({ ok: true });
      return;
    }

    if (message.type === 'REMOVE_THEME') {
      removeThemeFromPage();
      sendResponse({ ok: true });
      return;
    }

    if (message.type === 'SYNC_THEME') {
      void syncCurrentPageTheme();
      sendResponse({ ok: true });
      return;
    }

    if (message.type === 'PET_REACT') {
      petController?.react(message.message);
      sendResponse({ ok: true });
    }
  }
);

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return;

  if (changes.themeSettings || changes.websiteProfiles) {
    void syncCurrentPageTheme();
  }

  if (changes.petState?.newValue) {
    const newPet = changes.petState.newValue as PetState;
    const oldPet = changes.petState.oldValue as PetState | undefined;

    petController?.setLevel(newPet.level);

    if (oldPet && newPet.level > oldPet.level) {
      petController?.react(`LEVEL UP! Lvl ${newPet.level} 🎉`);
    } else if (oldPet && newPet.xp > oldPet.xp) {
      const gained = newPet.xp - oldPet.xp;
      petController?.react(`+${gained} XP! 🌟`);
    }
  }
});

// Jab user kisi background/sleeping tab par wapas switch kare -> turant latest theme sync karo
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    void syncCurrentPageTheme();
  }
});

// Browser Back/Forward (bfcache) navigation par bhi latest theme rakho
window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    void syncCurrentPageTheme();
  }
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    void initTamoNestContent();
  });
} else {
  void initTamoNestContent();
}