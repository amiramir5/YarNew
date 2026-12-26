import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPartnerSnapshotFromRow,
  computePartnerLive,
  computeServerOffsetFromDateHeader,
  computeServerOffsetFromRoundTrip,
  derivePartnerLive,
  partnerStudyTotal,
  mergePartnerSnapshot,
  shouldAcceptPartnerSnapshot,
  CoupleMemberState,
  CoupleSettings,
} from '../src/lib/coupleSync';
import { addDays, studyDayKey } from '../src/lib/jalali';

describe('computePartnerLive Unified Live State Engine', () => {
  const mockSettings: CoupleSettings = {
    myRole: 'husband',
    pairCode: 'PAIR123',
    myName: 'علی',
    partnerName: 'سارا',
    myEmail: 'ali@example.com',
    partnerEmail: 'sara@example.com',
    simulationEnabled: false,
  };

  const now = 1775985000000; // Fixed deterministic baseline timestamp
  const today = studyDayKey();

  it('حالت ۱: مطالعه در حال اجرا (Active studying in foreground) با اصلاح باگ شمارش دوباره', () => {
    // Partner has 1800s before this session. At heartbeat, session elapsed was 600s, today_seconds = 2400s.
    // Now at 900s into session (15m elapsed):
    const row = {
      pair_code: 'PAIR123',
      role: 'wife',
      display_name: 'سارا',
      is_studying: true,
      online: true,
      subject: 'bio',
      subject_name: 'زیست‌شناسی',
      timer_started_at: now - 900000, // 900s ago
      accumulated_seconds: 0,
      session_elapsed_seconds: 600,
      today_seconds: 2400,
      today_tests: 15,
      study_day: today,
      updated_at: new Date(now - 10000).toISOString(), // 10s ago (< 45s fresh)
    };

    const state = computePartnerLive(row, mockSettings, now);

    assert.equal(state.isStudying, true, 'isStudying must be true');
    assert.equal(state.online, true, 'online must be true');
    assert.equal(state.sessionElapsedSeconds, 900, 'live session should tick to 900 seconds');
    // baseToday = 2400 - 600 = 1800. liveToday = 1800 + 900 = 2700.
    assert.equal(state.todaySeconds, 2700, 'liveToday must not double-count (2700s, not 3300s)');
    assert.equal(state.subject, 'bio');
    assert.equal(state.subjectName, 'زیست‌شناسی');
    assert.equal(state.name, 'سارا');
  });

  it('expires foreground presence without stopping the running clock', () => {
    const row = {
      pair_code: 'PAIR123',
      role: 'wife',
      display_name: 'سارا',
      is_studying: true,
      online: true,
      subject: 'bio',
      subject_name: 'زیست‌شناسی',
      timer_started_at: now - 300000,
      accumulated_seconds: 0,
      session_elapsed_seconds: 120,
      today_seconds: 120,
      today_tests: 0,
      study_day: today,
      updated_at: new Date(now - 90000).toISOString(),
    };

    const state = computePartnerLive(row, mockSettings, now);

    assert.equal(state.isStudying, true);
    assert.equal(state.online, false);
    assert.equal(state.sessionElapsedSeconds, 300);
    assert.equal(state.todaySeconds, 300);
  });

  it('keeps a same-day background timer alive past three hours', () => {
    const threeAndHalfHoursAgo = now - 3.5 * 3600 * 1000;
    const row = {
      pair_code: 'PAIR123',
      role: 'wife',
      display_name: 'سارا',
      is_studying: true,
      online: false, // app in background
      subject: 'bio',
      subject_name: 'زیست‌شناسی',
      timer_started_at: threeAndHalfHoursAgo,
      accumulated_seconds: 0,
      session_elapsed_seconds: 600,
      today_seconds: 1800,
      today_tests: 10,
      study_day: today,
      updated_at: new Date(threeAndHalfHoursAgo).toISOString(), // > 3 hours ago
    };

    const state = computePartnerLive(row, mockSettings, now);

    assert.equal(state.isStudying, true);
    assert.equal(state.sessionElapsedSeconds, 12600);
    assert.equal(state.online, false, 'online remains false');
  });

  it('حالت ۳: مطالعه در پس‌زمینه (Background active study up to 3 hours with online=false)', () => {
    // 40 minutes into study session. Updated 20 minutes ago.
    // Online is false because browser tab/app went to background.
    const fortyMinutesAgo = now - 40 * 60 * 1000;
    const twentyMinutesAgo = now - 20 * 60 * 1000;

    const row = {
      pair_code: 'PAIR123',
      role: 'wife',
      display_name: 'سارا',
      is_studying: true,
      online: false, // background
      subject: 'chem',
      subject_name: 'شیمی',
      timer_started_at: fortyMinutesAgo,
      accumulated_seconds: 0,
      session_elapsed_seconds: 1200, // 20m at last update
      today_seconds: 2200, // 1000 earlier + 1200
      today_tests: 5,
      study_day: today,
      updated_at: new Date(twentyMinutesAgo).toISOString(), // 20m ago (>> 45s, but well under 3h)
    };

    const state = computePartnerLive(row, mockSettings, now);

    assert.equal(state.isStudying, true, 'isStudying must stay true up to 3 hours in background');
    assert.equal(state.online, false, 'online must remain false to indicate background mode');
    assert.equal(state.sessionElapsedSeconds, 2400, 'session elapsed should tick 40 minutes (2400s)');
    // baseToday = 2200 - 1200 = 1000. liveToday = 1000 + 2400 = 3400.
    assert.equal(state.todaySeconds, 3400, 'todaySeconds accurately tracks 1000s base + 2400s live');
  });

  it('حالت ۴: متوقف / استراحت (Resting / Stopped state)', () => {
    const row = {
      pair_code: 'PAIR123',
      role: 'wife',
      display_name: 'سارا',
      is_studying: false,
      online: true,
      subject: 'bio',
      subject_name: 'زیست‌شناسی',
      timer_started_at: null,
      accumulated_seconds: 0,
      session_elapsed_seconds: 0,
      today_seconds: 3600,
      today_tests: 40,
      study_day: today,
      updated_at: new Date(now - 15000).toISOString(), // 15s ago
    };

    const state = computePartnerLive(row, mockSettings, now);

    assert.equal(state.isStudying, false, 'isStudying must be false');
    assert.equal(state.online, true, 'online should be true if fresh');
    assert.equal(state.sessionElapsedSeconds, 0, 'session elapsed should be 0');
    assert.equal(state.todaySeconds, 3600, 'today seconds preserved');
  });

  it('حالت ۵: ردیف دیروز نباید در «امروز» نشت کند (Cross-day leak guard)', () => {
    const row = {
      pair_code: 'PAIR123',
      role: 'wife',
      display_name: 'سارا',
      is_studying: true,
      online: false, // background
      subject: 'bio',
      subject_name: 'زیست‌شناسی',
      timer_started_at: now - 600000,
      accumulated_seconds: 0,
      session_elapsed_seconds: 600,
      today_seconds: 3600,
      today_tests: 40,
      study_day: '2020-01-01', // stale day, long past
      updated_at: new Date(now - 15000).toISOString(),
    };

    const state = computePartnerLive(row, mockSettings, now);

    assert.equal(state.isStudying, false, 'stale-day background study must not count as active today');
    assert.equal(state.todaySeconds, 0, 'yesterday\'s totals must not leak into today\'s display');
  });
});

describe('Partner live timer extrapolation and reconciliation', () => {
  const settings: CoupleSettings = {
    myRole: 'husband',
    pairCode: 'PAIR123',
    myName: 'علی',
    partnerName: 'سارا',
    myEmail: 'ali@example.com',
    partnerEmail: 'sara@example.com',
    simulationEnabled: false,
  };

  // Anchor the synthetic timeline to the real current day (the day-leak guard
  // in computePartnerLive deliberately compares against the real study day).
  // serverOffset = serverMs - localMs; a negative value means this device's
  // clock is 5 minutes ahead of the server clock.
  const offset = -5 * 60 * 1000;
  const localBase = Date.now();
  const today = studyDayKey();

  function snapshotAt(updatedServerMs: number, overrides: Record<string, unknown> = {}): CoupleMemberState {
    return buildPartnerSnapshotFromRow(
      {
        pair_code: 'PAIR123',
        role: 'wife',
        display_name: 'سارا',
        is_studying: true,
        online: true,
        subject: 'bio',
        subject_name: 'زیست‌شناسی',
        timer_started_at: updatedServerMs - 1800 * 1000,
        accumulated_seconds: 0,
        session_elapsed_seconds: 1800,
        today_seconds: 1800,
        today_tests: 12,
        study_day: today,
        updated_at: new Date(updatedServerMs).toISOString(),
        ...overrides,
      },
      settings,
      offset
    );
  }

  it('row snapshots anchor on the local clock and extrapolate continuously from there', () => {
    const updatedServerMs = localBase + offset; // row stamped at localBase on the server
    const base = snapshotAt(updatedServerMs);

    assert.equal(base.heartbeatClock, 'local');
    assert.equal(base.lastHeartbeat, localBase);
    assert.equal(base.isStudying, true);
    // computePartnerLive measures the row at its own update timestamp, so the
    // stored snapshot holds the real elapsed at last contact (1800s).
    assert.equal(base.sessionElapsedSeconds, 1800);
    assert.equal(base.todaySeconds, 1800);

    const afterThree = derivePartnerLive(base, localBase + 3200, today);
    assert.equal(afterThree.sessionElapsedSeconds, 1803);
    assert.equal(afterThree.todaySeconds, 1803);
    // Pure helper never mutates the stored snapshot.
    assert.equal(base.sessionElapsedSeconds, 1800);
  });

  it('reconciles downward when a fresh notification proves the extrapolation overshot', () => {
    const base = snapshotAt(localBase + offset);
    const extrapolated = derivePartnerLive(base, localBase + 10_000, today);
    assert.equal(extrapolated.sessionElapsedSeconds, 1810);

    // Partner paused 3 seconds ago: authoritative elapsed is 1803, so the
    // extrapolated 1:10:23-style overshoot must snap back to real time.
    const paused = buildPartnerSnapshotFromRow(
      {
        pair_code: 'PAIR123',
        role: 'wife',
        display_name: 'سارا',
        is_studying: false,
        online: true,
        subject: 'bio',
        subject_name: 'زیست‌شناسی',
        timer_started_at: null,
        accumulated_seconds: 1803,
        session_elapsed_seconds: 1803,
        today_seconds: 1803,
        today_tests: 12,
        study_day: today,
        updated_at: new Date(localBase + 7000 + offset).toISOString(),
      },
      settings,
      offset
    );

    assert.equal(paused.isStudying, false);
    assert.equal(derivePartnerLive(paused, localBase + 20_000, today).sessionElapsedSeconds, 1803);
  });

  it('continues locally even when the phone stops sending heartbeats', () => {
    const base = snapshotAt(localBase + offset);
    const stale = derivePartnerLive(base, localBase + 61_000, today);
    assert.equal(stale.isStudying, true);
    assert.equal(stale.online, false);
    assert.equal(stale.sessionElapsedSeconds, 1861);
  });

  it('keeps ticking in background mode up to 3 hours without requiring online freshness', () => {
    const base = snapshotAt(localBase + offset, { online: false });
    const background = derivePartnerLive(base, localBase + 40 * 60 * 1000, today);
    assert.equal(background.isStudying, true);
    assert.equal(background.online, false);
    assert.equal(background.sessionElapsedSeconds, 1800 + 2400);
    assert.equal(background.todaySeconds, 1800 + 2400);
  });

  it('clears yesterday totals after the study day rolls over', () => {
    const base = snapshotAt(localBase + offset);
    const nextDay = addDays(today, 1);
    const afterMidnight = derivePartnerLive(base, localBase + 10_000, nextDay);
    assert.equal(afterMidnight.todaySeconds, 0);
    assert.equal(afterMidnight.todayTests, 0);
  });

  it('rejects a late poll response older than the latest broadcast or row', () => {
    const older = snapshotAt(localBase + offset);
    const newer = snapshotAt(localBase + 10_000 + offset);
    assert.equal(shouldAcceptPartnerSnapshot(newer, older), true);
    assert.equal(shouldAcceptPartnerSnapshot(older, newer), false);
    assert.equal(shouldAcceptPartnerSnapshot(null, newer), false);
    assert.equal(shouldAcceptPartnerSnapshot(newer, null), true);
  });

  it('guards clock calibration samples against stalled requests and device skew', () => {
    // Normal 200ms round-trip, server is 5 minutes ahead of the device.
    const serverMs = localBase + 300_000;
    const offsetMs = computeServerOffsetFromRoundTrip(serverMs, localBase - 100, localBase + 100);
    assert.equal(offsetMs, 300_000);

    // A stalled 60s request must be discarded rather than poisoning the offset.
    assert.equal(computeServerOffsetFromRoundTrip(serverMs, localBase, localBase + 60_000), null);
    // Absurd offsets are rejected.
    assert.equal(computeServerOffsetFromRoundTrip(localBase + 48 * 3600 * 1000, localBase, localBase + 100), null);
    // HTTP Date headers are rounded to the second; midpoint lands within 1s.
    const header = new Date(serverMs).toUTCString();
    const fromHeader = computeServerOffsetFromDateHeader(header, localBase - 100, localBase + 100);
    assert.ok(fromHeader !== null && Math.abs(fromHeader - 300_000) <= 1000);

    // Negative RTT (clock jumped backward mid-request) is rejected.
    assert.equal(computeServerOffsetFromRoundTrip(serverMs, localBase + 500, localBase), null);
  });

  it('smooths small backward/forward jitter without letting elapsed jump or reset', () => {
    const base = snapshotAt(localBase + offset);
    const startedAt = localBase + offset - 1800 * 1000;
    const incomingAt = (localOffsetMs: number, accumulated: number) =>
      snapshotAt(localBase + localOffsetMs + offset, {
        timer_started_at: startedAt,
        accumulated_seconds: accumulated,
      });

    const now = localBase + 10_000;
    assert.equal(derivePartnerLive(base, now, today).sessionElapsedSeconds, 1810);

    // A fresh update 4 seconds behind the smooth local extrapolation is
    // re-anchored at the current smooth value instead of ticking backwards.
    const backward = mergePartnerSnapshot(base, incomingAt(10_000, -4), now, today);
    assert.equal(backward.sessionElapsedSeconds, 1810);
    assert.equal(backward.lastHeartbeat, now);
    assert.equal(backward.heartbeatClock, 'local');

    for (const error of [15, 20, 80, -30]) {
      const next = mergePartnerSnapshot(base, incomingAt(10_000, error), now, today);
      assert.equal(next.sessionElapsedSeconds, 1810);
      assert.equal(derivePartnerLive(next, now + 1000, today).sessionElapsedSeconds, 1811);
    }
  });

  it('ticks from 03:00 to 15:00 without messages, then keeps phase across delayed subject updates', () => {
    const start = localBase + offset - 180_000;
    const base = snapshotAt(localBase + offset, {timer_started_at: start, session_elapsed_seconds: 180, today_seconds: 280});
    const now = localBase + 720_000;
    const live = derivePartnerLive(base, now, today);
    assert.equal(live.sessionElapsedSeconds, 900);
    assert.equal(live.todaySeconds, 1000);
    const delayed = snapshotAt(now + offset - 15_000, { timer_started_at: start + 650, subject: 'chem',
      session_elapsed_seconds: 885, today_seconds: 985 });
    const next = mergePartnerSnapshot(base, delayed, now, today);
    assert.equal(next.subject, 'chem');
    for (let i = 0; i < 30; i++) {
      const tick = derivePartnerLive(next, now + 1000 * i, today);
      assert.equal(tick.sessionElapsedSeconds, 900 + i);
      assert.equal(tick.todaySeconds, 1000 + i);
    }
  });

  it('holds a pause, resumes with accumulated time and retains finished test counts after a late poll', () => {
    const at = (seconds: number, fields: Record<string, unknown>) => snapshotAt(localBase + offset + seconds * 1000, fields);
    const pause = at(1, {is_studying: false, timer_started_at: null, session_elapsed_seconds: 140});
    assert.equal(derivePartnerLive(pause, localBase + 60000, today).sessionElapsedSeconds, 140);
    const resume = at(61, {timer_started_at: localBase + offset + 61000, accumulated_seconds: 140});
    const live = mergePartnerSnapshot(pause, resume, localBase + 61000, today);
    assert.equal(derivePartnerLive(live, localBase + 62000, today).sessionElapsedSeconds, 141);
    const finish = at(63, {is_studying: false, timer_started_at: null, session_elapsed_seconds: 0, today_tests: 37});
    const saved = mergePartnerSnapshot(live, finish, localBase + 63000, today);
    const afterPoll = mergePartnerSnapshot(saved, resume, localBase + 70000, today);
    assert.equal(afterPoll.todayTests, 37);
    assert.equal(afterPoll.isStudying, false);
    assert.equal(afterPoll.sessionElapsedSeconds, 0);
  });

  it('ticks the daily total even when the sessions query is ahead, without counting the part twice', () => {
    const base = snapshotAt(localBase + offset, {today_seconds: 2400});
    for (let second = 0; second < 20; second++) {
      const live = derivePartnerLive(base, localBase + second * 1000, today);
      assert.equal(partnerStudyTotal(live, 3600, today), 5400 + second);
      assert.equal(partnerStudyTotal(live, 600, today), 2400 + second);
      assert.equal(partnerStudyTotal(live, 0, today), 2400 + second);
    }
    assert.equal(partnerStudyTotal({...base, isStudying: false}, 600, today), 2400);
    assert.equal(partnerStudyTotal({...base, countsTowardToday: false, todaySeconds: 0}, 600, today), 600);
    assert.equal(partnerStudyTotal({...base, sessionElapsedSeconds: 0, isStudying: false}, 2400, today), 2400);
  });

  it('accepts pauses/restarts immediately and rejects stale snapshots', () => {
    const base = snapshotAt(localBase + offset);
    const paused = buildPartnerSnapshotFromRow(
      {
        pair_code: 'PAIR123',
        role: 'wife',
        display_name: 'سارا',
        is_studying: false,
        online: true,
        subject: 'bio',
        subject_name: 'زیست‌شناسی',
        timer_started_at: null,
        accumulated_seconds: 1803,
        session_elapsed_seconds: 1803,
        today_seconds: 1803,
        today_tests: 12,
        study_day: today,
        updated_at: new Date(localBase + 12_000 + offset).toISOString(),
      },
      settings,
      offset
    );
    const mergedPaused = mergePartnerSnapshot(base, paused, localBase + 12_000, today);
    assert.equal(mergedPaused.isStudying, false);
    assert.equal(mergedPaused.sessionElapsedSeconds, 1803);

    const newer = snapshotAt(localBase + 10_000 + offset);
    const older = snapshotAt(localBase + offset);
    assert.equal(mergePartnerSnapshot(newer, older, localBase + 10_000, today), newer);
    assert.equal(mergePartnerSnapshot(null, base, localBase, today), base);
  });
});
