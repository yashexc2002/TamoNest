import { mountPetWidget, type PetWidgetController } from './petWidget';
import { applyThemeToPage, removeThemeFromPage } from './themeApplier';
import {
  getStorageValue,
  resolveThemeForHost,
} from '../shared/storage/storage';
import type { ContentMessage, PetState } from '../shared/types';

const CONTENT_READY_FLAG = '__TAMONEST_CONTENT_READY__';

let petController: PetWidgetController | null = null;

async function syncCurrentPageTheme(): Promise<void> {
  const { settings } = await resolveThemeForHost(window.location.hostname);
  applyThemeToPage(settings);
}

async function initTamoNestContent(): Promise<void> {
  // Agar extension reload hui ho toh purana stale pet host hata kar fresh mount karo
  if (!petController) {
    document.getElementById('tamonest-pet-host')?.remove();
  }

  const [petState, { settings }] = await Promise.all([
    getStorageValue('petState'),
    resolveThemeForHost(window.location.hostname),
  ]);

  petController = mountPetWidget(petState.level);
  applyThemeToPage(settings);
}

const runtimeWindow = window as unknown as Record<string, boolean>;

if (!runtimeWindow[CONTENT_READY_FLAG]) {
  runtimeWindow[CONTENT_READY_FLAG] = true;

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

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      void syncCurrentPageTheme();
    }
  });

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
}