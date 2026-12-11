import type { SyncSnapshot } from '../types';

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export function sanitizeHexColor(value: string, fallback: string): string {
  const trimmed = value.trim();
  return HEX_COLOR_REGEX.test(trimmed) ? trimmed : fallback;
}

export function sanitizePlainText(value: string, maxLength: number): string {
  // Control characters hatakar safe clean string return karta hai
  return value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLength);
}

export function isValidSyncSnapshot(value: unknown): value is SyncSnapshot {
  if (!value || typeof value !== 'object') return false;

  const candidate = value as Record<string, unknown>;

  if (typeof candidate.schemaVersion !== 'number') return false;
  if (typeof candidate.updatedAt !== 'number') return false;
  if (!Array.isArray(candidate.tasks)) return false;
  if (!candidate.themeSettings || typeof candidate.themeSettings !== 'object') {
    return false;
  }
  if (
    !candidate.websiteProfiles ||
    typeof candidate.websiteProfiles !== 'object'
  ) {
    return false;
  }
  if (!candidate.petState || typeof candidate.petState !== 'object') {
    return false;
  }

  return true;
}