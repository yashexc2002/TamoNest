import type { ContentMessage, ThemeSettings } from '../types';

export interface ActiveTabInfo {
  tabId: number;
  hostname: string;
  isSupported: boolean;
}

function getContentScriptFiles(): string[] {
  return chrome.runtime.getManifest().content_scripts?.[0]?.js ?? [];
}

async function injectContentScriptIntoTab(tabId: number): Promise<boolean> {
  const files = getContentScriptFiles();
  if (files.length === 0) return false;

  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files,
    });
    return true;
  } catch {
    return false;
  }
}

async function sendMessageWithAutoInject(
  tabId: number,
  message: ContentMessage
): Promise<boolean> {
  try {
    await chrome.tabs.sendMessage(tabId, message);
    return true;
  } catch {
    // Tab pehle se khula tha -> bina reload kiye content script live inject karo
    const injected = await injectContentScriptIntoTab(tabId);
    if (!injected) return false;

    // Freshly injected script ko boot hone ke liye halka pause, fir direct apply
    await new Promise((resolve) => window.setTimeout(resolve, 140));
    try {
      await chrome.tabs.sendMessage(tabId, message);
    } catch {
      // Injected script apni startup par storage se latest theme already read kar leti hai
    }
    return true;
  }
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

  return sendMessageWithAutoInject(tabInfo.tabId, message);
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

      await sendMessageWithAutoInject(tab.id, message);
    })
  );
}