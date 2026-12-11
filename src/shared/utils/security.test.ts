import { describe, it, expect } from 'vitest';
import {
  isValidSyncSnapshot,
  sanitizeHexColor,
  sanitizePlainText,
} from './security';
import { PLAN_LIMITS } from '../config/planLimits';

describe('TamoNest Security Helpers', () => {
  it('accepts valid 6-digit hex colors', () => {
    expect(sanitizeHexColor('#10b981', '#6366f1')).toBe('#10b981');
    expect(sanitizeHexColor('  #AABBCC  ', '#6366f1')).toBe('#AABBCC');
  });

  it('blocks CSS injection payloads and returns safe fallback', () => {
    const malicious = '#fff; } body { display: none; } /*';
    expect(sanitizeHexColor(malicious, '#6366f1')).toBe('#6366f1');
    expect(sanitizeHexColor('javascript:alert(1)', '#6366f1')).toBe('#6366f1');
  });

  it('strips hidden control characters and enforces max length', () => {
    const dirty = '  Mochi\u0000\u0007Pet  ';
    expect(sanitizePlainText(dirty, 24)).toBe('MochiPet');
    expect(sanitizePlainText('VeryLongPetName12345', 8)).toBe('VeryLong');
  });

  it('validates clean cloud sync snapshots and rejects corrupted ones', () => {
    const validSnapshot = {
      schemaVersion: 1,
      updatedAt: Date.now(),
      tasks: [],
      themeSettings: {
        enabled: true,
        activeThemeId: 'forest',
        mode: 'dark',
        customAccent: '#10b981',
      },
      websiteProfiles: {},
      petState: { name: 'Tamo Pet', xp: 10, level: 1, mood: 'happy' },
    };

    expect(isValidSyncSnapshot(validSnapshot)).toBe(true);
    expect(isValidSyncSnapshot(null)).toBe(false);
    expect(isValidSyncSnapshot({ schemaVersion: 'bad' })).toBe(false);
    expect(isValidSyncSnapshot({ ...validSnapshot, tasks: 'not-an-array' })).toBe(
      false
    );
  });
});

describe('TamoNest Freemium Plan Limits', () => {
  it('enforces strict Free tier caps', () => {
    expect(PLAN_LIMITS.free.maxActiveTasks).toBe(5);
    expect(PLAN_LIMITS.free.maxWebsiteProfiles).toBe(3);
    expect(PLAN_LIMITS.free.maxPetEvolutionLevel).toBe(3);
    expect(PLAN_LIMITS.free.cloudSync).toBe(false);
  });

  it('unlocks unlimited tasks, profiles, and cloud sync for Premium', () => {
    expect(PLAN_LIMITS.premium.maxActiveTasks).toBe(Infinity);
    expect(PLAN_LIMITS.premium.maxWebsiteProfiles).toBe(Infinity);
    expect(PLAN_LIMITS.premium.cloudSync).toBe(true);
  });
});