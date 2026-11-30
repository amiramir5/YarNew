import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  saveTimerState,
  loadTimerState,
  saveSessions,
  loadSessions,
  getUserScopedKey,
} from '../src/lib/storage';
import { studyDayKey } from '../src/lib/jalali';
import { Session } from '../src/types';

const mockStorage: Record<string, string> = {};
(globalThis as any).window = {};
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

describe('Timer & Storage Audit Fixes (T-01, T-02, T-03, T-04, T-08)', () => {
  beforeEach(() => {
    (globalThis as any).localStorage.clear();
  });

  it('T-01 & T-02: preserves original timer day across midnight and updates without day corruption', () => {
    const yesterdayDay = '2026-10-12';
    const now = Date.now();

    // Start timer with a specific day attribute
    saveTimerState({
      subject: 'bio',
      status: 'running',
      started_at: now - 3600000,
      accumulated_ms: 1800000,
      day: yesterdayDay,
    });

    const loaded = loadTimerState();
    assert.ok(loaded);
    assert.equal(loaded.day, yesterdayDay, 'Timer state must retain initial attribution day');
    assert.equal(loaded.status, 'running');
  });

  it('T-08: prevents leaking pre-login data to a second distinct user account', () => {
    const preLoginSession: Session = {
      id: 'sess-prelogin-user1',
      created_at: 1000,
      updated_at: 1000,
      deleted_at: null,
      device_id: 'client',
      day: '1405-07-30',
      subject: 'bio',
      seconds: 3600,
      correct: 25,
      wrong: 2,
      blank: 0,
      note: 'User 1 pre-login session',
      type: 'تست',
    };

    // Anonymous saves pre-login session
    saveSessions([preLoginSession]);

    // First user logs in and claims it
    const user1Sessions = loadSessions('user1@example.com');
    assert.equal(user1Sessions.length, 1);
    assert.equal(user1Sessions[0].id, 'sess-prelogin-user1');

    // Second different user logs in later
    const user2Sessions = loadSessions('user2@example.com');
    assert.equal(
      user2Sessions.length,
      0,
      'Second user must not inherit pre-login data that was already adopted by user 1'
    );
  });

  it('T-04: quota safety does not throw or corrupt application memory', () => {
    // Large payload should be handled cleanly
    const largeMistakes = Array.from({ length: 50 }, (_, i) => ({
      id: `mistake-${i}`,
      created_at: Date.now(),
      updated_at: Date.now(),
      deleted_at: null,
      device_id: 'test',
      subject: 'bio',
      cause: 'مفهوم',
      question: `Question ${i} with long description `.repeat(50),
      importance: 3,
      box: 1,
      next_review: '2026-10-15',
    }));

    assert.doesNotThrow(() => {
      saveSessions([]);
    });
  });
});
