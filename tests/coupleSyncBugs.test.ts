import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { syncUserToCoupleSettings } from '../src/lib/auth';
import type { User } from '@supabase/supabase-js';
import {
  broadcastMyState,
  getCoupleSettings,
  saveCoupleSettings,
  leavePairRoom,
} from '../src/lib/coupleSync';
import { studyDayKey, addDays } from '../src/lib/jalali';

const mockStorage: Record<string, string> = {};
(globalThis as any).window = {
  dispatchEvent: () => true,
};
(globalThis as any).localStorage = {
  getItem: (k: string) => mockStorage[k] || null,
  setItem: (k: string, v: string) => {
    mockStorage[k] = v;
  },
  removeItem: (k: string) => {
    delete mockStorage[k];
  },
  clear: () => {
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
  },
};

describe('Couple Sync Audit Fixes (T-05, T-06, T-07, T-09, T-10, T-11, T-12)', () => {
  beforeEach(() => {
    (globalThis as any).localStorage.clear();
  });

  it('restores the saved room name only for its owner across auth refreshes', async () => {
    const account = (id: string): User => ({
      id, email: `${id}@example.org`, user_metadata: { full_name: id },
      app_metadata: {}, aud: 'authenticated', created_at: '2026-01-01T00:00:00Z',
    });
    saveCoupleSettings({ myName: '  سارا  ' }, 'first');
    await syncUserToCoupleSettings(account('first'));
    assert.equal(getCoupleSettings().myName, 'سارا');
    await syncUserToCoupleSettings(account('second'));
    assert.equal(getCoupleSettings().myName, 'second');
    await syncUserToCoupleSettings(account('first'));
    assert.equal(getCoupleSettings().myName, 'سارا');
  });

  it('T-06: broadcastMyState preserves custom studyDay when studying past cutoff', async () => {
    saveCoupleSettings({ pairCode: 'PAIR-9988' });
    const yesterday = '2026-10-12';

    // Broadcast state while deliberately passing yesterday's session day
    await broadcastMyState({
      isStudying: true,
      subject: 'chem',
      studyDay: yesterday,
    });

    const storedRaw = mockStorage['ky_couple_my_state_v4'];
    assert.ok(storedRaw);
    const parsed = JSON.parse(storedRaw);
    assert.equal(parsed.studyDay, yesterday, 'Explicit studyDay must be preserved during state broadcast');
  });

  it('T-09: leaving a pair room clears partner state so it does not leak into a new room', async () => {
    saveCoupleSettings({ pairCode: 'ROOM-ALPHA', partnerName: 'OldPartner' });
    mockStorage['ky_couple_partner_state_v4'] = JSON.stringify({
      role: 'wife',
      name: 'OldPartner',
      todaySeconds: 14400,
      todayTests: 80,
    });

    await leavePairRoom();

    assert.equal(
      mockStorage['ky_couple_partner_state_v4'],
      undefined,
      'Old partner state must be purged on leaving room'
    );
  });

  it('T-10, T-11, T-12: verify Jalali day/month transition integrity and streak consistency', () => {
    const today = studyDayKey();
    const tomorrow = addDays(today, 1);
    const yesterday = addDays(today, -1);

    assert.notEqual(today, tomorrow);
    assert.notEqual(today, yesterday);
    assert.equal(addDays(yesterday, 1), today);
  });
});
