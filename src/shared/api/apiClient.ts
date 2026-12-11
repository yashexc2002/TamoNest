import type { SyncSnapshot } from '../types';

export const API_CONFIG = {
  baseUrl: 'https://api.tamonest.app/v1',
  useMock: true,
  timeoutMs: 8000,
} as const;

export interface ApiResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

const MOCK_SERVER_STORAGE_KEY = '_tamonest_mock_cloud_backup';

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function requestJson<T>(
  endpoint: string,
  options: {
    method: 'GET' | 'POST';
    body?: unknown;
    authToken?: string;
  }
): Promise<ApiResult<T>> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), API_CONFIG.timeoutMs);

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (options.authToken) {
      headers.Authorization = `Bearer ${options.authToken}`;
    }

    const response = await fetch(`${API_CONFIG.baseUrl}${endpoint}`, {
      method: options.method,
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        ok: false,
        error: `Server responded with status ${response.status}`,
      };
    }

    const data = (await response.json()) as T;
    return { ok: true, data };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, error: 'Request timed out. Please try again.' };
    }
    return { ok: false, error: 'Network error while contacting TamoNest API.' };
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function pushCloudSnapshot(
  snapshot: SyncSnapshot,
  authToken?: string
): Promise<ApiResult<{ syncedAt: number }>> {
  if (API_CONFIG.useMock) {
    await delay(300);
    await chrome.storage.local.set({ [MOCK_SERVER_STORAGE_KEY]: snapshot });
    return { ok: true, data: { syncedAt: snapshot.updatedAt } };
  }

  return requestJson<{ syncedAt: number }>('/sync', {
    method: 'POST',
    body: snapshot,
    authToken,
  });
}

export async function pullCloudSnapshot(
  authToken?: string
): Promise<ApiResult<SyncSnapshot | null>> {
  if (API_CONFIG.useMock) {
    await delay(300);
    const result = await chrome.storage.local.get(MOCK_SERVER_STORAGE_KEY);
    const saved =
      (result[MOCK_SERVER_STORAGE_KEY] as SyncSnapshot | undefined) ?? null;
    return { ok: true, data: saved };
  }

  return requestJson<SyncSnapshot | null>('/sync', {
    method: 'GET',
    authToken,
  });
}