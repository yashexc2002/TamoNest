import type { ContentMessage, ThemeSettings } from '../types';

export interface ActiveTabInfo {
  tabId: number;
  hostname: string;
  isSupported: boolean;
}

export async function getActiveTabInfo(): Promise<ActiveTabInfo | null> {
  const [tab] = await chrome.tabs.query({
    active: true,
    currentWindow: true,
  });

  if (!tab?.id || !tab.url) {
    return null;
  }

  try {
    const parsedUrl = new URL(tab.url);
    const isHttp =
      parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:';

    return {
      tabId: tab.id,
      hostname: parsedUrl.hostname,
      isSupported: isHttp,
    };
  } catch {
    return null;
  }
}

export async function sendThemeToActiveTab(
  settings: ThemeSettings
): Promise<boolean> {
  const tabInfo = await getActiveTabInfo();
  if (!tabInfo || !tabInfo.isSupported) return false;

  const message: ContentMessage = settings.enabled
    ? { type: 'APPLY_THEME', settings }
    : { type: 'REMOVE_THEME' };

  try {
    await chrome.tabs.sendMessage(tabInfo.tabId, message);
    return true;
  } catch {
    return false;
  }
}

export async function broadcastThemeSyncToAllTabs(
  excludeTabId?: number
): Promise<void> {
  const tabs = await chrome.tabs.query({});
  const message: ContentMessage = { type: 'SYNC_THEME' };

  await Promise.allSettled(
    tabs.map(async (tab) => {
      if (!tab.id || tab.id === excludeTabId || !tab.url) return;
      if (!tab.url.startsWith('http://') && !tab.url.startsWith('https://')) {
        return;
      }

      try {
        await chrome.tabs.sendMessage(tab.id, message);
      } catch {
        // Agar koi tab extension reload se pehle khula ho ya sleep mode mein ho toh quietly skip karo
      }
    })
  );
}