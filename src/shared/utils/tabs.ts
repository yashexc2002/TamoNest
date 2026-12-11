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

  if (!tabInfo || !tabInfo.isSupported) {
    return false;
  }

  const message: ContentMessage = settings.enabled
    ? { type: 'APPLY_THEME', settings }
    : { type: 'REMOVE_THEME' };

  try {
    await chrome.tabs.sendMessage(tabInfo.tabId, message);
    return true;
  } catch {
    // Tab extension reload se pehle open tha ya page restricted hai
    return false;
  }
}