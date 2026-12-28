import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  gradeCard,
  reviewCard,
  reviewedToday,
  isArchivedBox,
  isArchivedCard,
  LEITNER_ARCHIVE_BOX,
} from '../src/lib/recall';
import {
  exportLeitnerCardsJson,
  importLeitnerCardsJson,
  restoreDeletedMistakeCard,
  softDeleteMistakeCard,
} from '../src/lib/leitnerProtection';
import { mapMistakeToDatabase, mapDatabaseToMistake } from '../src/lib/schemaValidator';
import { buildStudySnapshot } from '../src/lib/studySnapshot';
import { analyzeMistakesAndLeitner } from '../src/lib/mistakeIntelligence';
import { generateIntelligentDailyPlan } from '../src/lib/studyPlanning';
import { getDefaultSettings } from '../src/lib/storage';
import { studyDayKey, addDays } from '../src/lib/jalali';
import type { MistakeCard } from '../src/types';

function card(overrides: Partial<MistakeCard> = {}): MistakeCard {
  return {
    id: 'card-1',
    created_at: 1000,
    updated_at: 1000,
    deleted_at: null,
    device_id: 'test-device',
    subject: 'bio',
    chapter: 'فصل ۱',
    cause: 'مفهوم',
    question: 'نکتهٔ آزمایشی',
    importance: 3,
    box: 1,
    next_review: studyDayKey(),
    history: [],
    ...overrides,
  };
}

describe('Daily Leitner review', () => {
  it('counts distinct reviewed cards across reopening, adding, archiving and undo at the 05:00 boundary', () => {
    const ts = new Date(2026, 11, 28, 5).getTime();
    const entry = { ts, right: true, box: 2, interval: 3 };
    const cards = [card({ next_review: '2026-12-31', history: [entry, { ...entry, ts: ts + 1 }] }),
      archivedCard({ history: [{ ...entry, box: 6, interval: 0 }] }),
      card({ id: 'previous', next_review: '2026-12-30', history: [{ ...entry, ts: ts - 1 }] }),
      card({ id: 'deleted', next_review: '2026-12-31', deleted_at: ts + 1, history: [entry] })];
    assert.equal(reviewedToday(cards, '2026-12-28'), 2);
    assert.equal(reviewedToday([...structuredClone(cards), card({ id: 'new' })], '2026-12-28'), 2);
    cards[0].history = [];
    assert.equal(reviewedToday(cards, '2026-12-28'), 1);
    assert.equal(reviewedToday(cards, '2026-12-27'), 1);
    cards[1] = { ...cards[1], box: 1, next_review: '2026-12-28' };
    assert.equal(reviewedToday(cards, '2026-12-28'), 0);
  });

  it('opens an empty notebook for writing and saves a grade before the cancellable exit timer', () => {
    const view = readFileSync('src/components/views/MistakesView.tsx', 'utf8');
    assert.match(view, /mistakes.some\(card => !card.deleted_at\) \? 'review' : 'add'/);
    const handler = view.slice(view.indexOf('const requestReview ='), view.indexOf('const switchTab ='));
    assert.match(handler, /if \(exiting\) return;\s*(?:\/\/[^\n]+\s*)?const ts\s*=\s*onReviewResult\(card.id, remembered\)/);
    assert.doesNotMatch(handler.slice(handler.indexOf('exitTimer.current = window.setTimeout')), /onReviewResult|commitReview/);
  });
});

function archivedCard(overrides: Partial<MistakeCard> = {}): MistakeCard {
  return card({
    id: 'archived-1',
    subject: 'chem',
    box: LEITNER_ARCHIVE_BOX,
    next_review: '',
    history: [{ ts: 2000, right: true, box: LEITNER_ARCHIVE_BOX, interval: 0 }],
    ...overrides,
  });
}

describe('Leitner archive after completing review 5', () => {
  it('keeps the classic gradeCard contract untouched at box 5', () => {
    const today = '2026-12-22';
    assert.deepEqual(gradeCard(5, true, today), { box: 5, day: addDays(today, 30), interval: 30 });
    assert.deepEqual(gradeCard(5, false, today), { box: 1, day: addDays(today, 1), interval: 1 });
    assert.deepEqual(gradeCard(5, 'hard', today), { box: 5, day: addDays(today, 1), interval: 1 });
  });

  it('archives only a successful box 5 review and delegates every other outcome', () => {
    const today = '2026-12-22';
    assert.deepEqual(reviewCard(5, true, today), {
      box: LEITNER_ARCHIVE_BOX,
      interval: 0,
      day: '',
      archived: true,
    });

    for (let box = 1; box <= 4; box++) {
      assert.deepEqual(reviewCard(box, true, today), { ...gradeCard(box, true, today), archived: false });
      assert.deepEqual(reviewCard(box, 'hard', today), { ...gradeCard(box, 'hard', today), archived: false });
    }
    assert.deepEqual(reviewCard(5, 'hard', today), { ...gradeCard(5, 'hard', today), archived: false });
    assert.deepEqual(reviewCard(5, false, today), { ...gradeCard(5, false, today), archived: false });

    assert.equal(isArchivedBox(LEITNER_ARCHIVE_BOX), true);
    assert.equal(isArchivedBox(5), false);
    assert.equal(isArchivedBox(undefined), false);
    assert.equal(isArchivedCard({ box: LEITNER_ARCHIVE_BOX }), true);
    assert.equal(isArchivedCard({ box: 5 }), false);
    assert.equal(isArchivedCard(null), false);
  });

  it('round-trips archived cards through cloud mapping without schema changes', () => {
    const original = archivedCard();
    const row = mapMistakeToDatabase(original, 'user-1');

    assert.equal(row.box, LEITNER_ARCHIVE_BOX);
    assert.equal(row.leitner_box, LEITNER_ARCHIVE_BOX);
    assert.equal(row.next_review, '');
    assert.equal(row.day, '');

    const reconstructed = mapDatabaseToMistake(row);
    assert.equal(reconstructed.box, LEITNER_ARCHIVE_BOX);
    assert.equal(reconstructed.next_review, '');
    assert.equal(isArchivedCard(reconstructed), true);
    assert.deepEqual(reconstructed.history, original.history);
  });

  it('keeps archive state through export, import and trash restore', () => {
    const cards = [card(), archivedCard()];
    const json = exportLeitnerCardsJson(cards);
    const parsed = JSON.parse(json);
    assert.equal(parsed.count, 2);
    assert.equal(parsed.cards.some((c: MistakeCard) => isArchivedCard(c)), true);

    const imported = importLeitnerCardsJson(json, []);
    assert.equal(imported.success, true);
    assert.equal(imported.addedCount, 2);
    const importedArchive = imported.cards.find((c) => c.id === 'archived-1')!;
    assert.equal(importedArchive.box, LEITNER_ARCHIVE_BOX);
    assert.equal(importedArchive.next_review, '');

    const { updatedCards } = softDeleteMistakeCard('archived-1', cards);
    const { restoredCard } = restoreDeletedMistakeCard('archived-1', updatedCards);
    assert.ok(restoredCard);
    assert.equal(restoredCard.deleted_at, null);
    assert.equal(restoredCard.box, LEITNER_ARCHIVE_BOX);
    assert.equal(isArchivedCard(restoredCard), true);
  });

  it('excludes archived cards from study snapshot totals, due counts and subject/cause maps', () => {
    const today = studyDayKey();
    const snap = buildStudySnapshot({
      settings: getDefaultSettings(),
      mistakes: [
        card({ id: 'active', subject: 'bio', cause: 'مفهوم', box: 2, next_review: today }),
        archivedCard({ id: 'archived', subject: 'chem', cause: 'محاسبه', next_review: '' }),
      ],
    });

    assert.equal(snap.mistakes.total, 1);
    assert.equal(snap.mistakes.dueToday, 1);
    assert.equal(snap.mistakes.overdue, 0);
    assert.equal(snap.mistakes.bySubject.some((row) => row.subject === 'chem'), false);
    assert.equal(snap.mistakes.byCause.some((row) => row.cause === 'محاسبه'), false);
  });

  it('excludes archived cards from Leitner intelligence and box distribution', () => {
    const today = '2026-12-22';
    const report = analyzeMistakesAndLeitner(
      [
        card({ id: 'active', subject: 'bio', cause: 'مفهوم', box: 1, next_review: today }),
        archivedCard({ id: 'archived', subject: 'chem', cause: 'محاسبه', box: LEITNER_ARCHIVE_BOX, next_review: '' }),
      ],
      today
    );

    assert.equal(report.totalCards, 1);
    assert.equal(report.activeCards, 1);
    assert.equal(report.dueCardsCount, 1);
    assert.equal(report.overdueCardsCount, 0);
    assert.equal(report.boxDistribution.reduce((sum, row) => sum + row.count, 0), 1);
    assert.equal(report.boxDistribution[4].count, 0);
    assert.equal(report.subjectMistakeDensity.some((row) => row.subject === 'chem'), false);
    assert.equal(report.causePatterns.some((row) => row.cause === 'محاسبه'), false);
  });

  it('does not schedule a Leitner review block for archived cards alone', () => {
    const today = studyDayKey();
    const base = {
      targetDay: today,
      settings: getDefaultSettings(),
      sessions: [],
      exams: [],
      plans: [],
    };

    const archivedOnly = generateIntelligentDailyPlan({
      ...base,
      mistakes: [archivedCard({ next_review: '' })],
    });
    assert.equal(
      archivedOnly.blocks.some((b) => b.type === 'مرور و لایتنر'),
      false
    );

    const withActive = generateIntelligentDailyPlan({
      ...base,
      mistakes: [card({ next_review: today })],
    });
    assert.equal(
      withActive.blocks.some((b) => b.type === 'مرور و لایتنر'),
      true
    );
  });
});
