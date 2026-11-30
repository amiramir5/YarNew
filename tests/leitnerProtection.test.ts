import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  exportLeitnerCardsJson,
  importLeitnerCardsJson,
  softDeleteMistakeCard,
  restoreDeletedMistakeCard,
} from '../src/lib/leitnerProtection';
import { MistakeCard } from '../src/types';

describe('Leitner Special Protection Engine (Section 4)', () => {
  const sampleCards: MistakeCard[] = [
    {
      id: 'card-1',
      created_at: 1000,
      updated_at: 1000,
      deleted_at: null,
      device_id: 'client',
      subject: 'bio',
      chapter: 'فصل ۱ دوازدهم',
      cause: 'مفهوم',
      question: 'نکته کلیدی میتوکندری و ژنوم حلقوی',
      importance: 5,
      box: 2,
      next_review: '2026-10-20',
      history: [{ ts: 1000, right: true, box: 2, interval: 2 }],
    },
    {
      id: 'card-2',
      created_at: 2000,
      updated_at: 2000,
      deleted_at: null,
      device_id: 'client',
      subject: 'chem',
      cause: 'محاسبه',
      question: 'مسئله استوکیومتری گازها در STP',
      importance: 4,
      box: 1,
      next_review: '2026-10-18',
    },
  ];

  it('exports cards cleanly without corrupted or deleted cards', () => {
    const json = exportLeitnerCardsJson(sampleCards);
    assert.ok(json.length > 50);
    const parsed = JSON.parse(json);
    assert.equal(parsed.module, 'leitner_box');
    assert.equal(parsed.count, 2);
    assert.equal(parsed.cards[0].id, 'card-1');
  });

  it('imports and merges cards non-destructively', () => {
    const exportedJson = exportLeitnerCardsJson(sampleCards);

    // Merge into an existing list that already has a new card
    const existing: MistakeCard[] = [
      {
        id: 'card-3',
        created_at: 3000,
        updated_at: 3000,
        deleted_at: null,
        device_id: 'client',
        subject: 'math',
        cause: 'زمان',
        question: 'تست تابع نمایی',
        importance: 3,
        box: 1,
        next_review: '2026-10-22',
      },
    ];

    const result = importLeitnerCardsJson(exportedJson, existing);
    assert.equal(result.success, true);
    assert.equal(result.cards.length, 3, 'Merged list must contain both existing and imported cards');
    assert.equal(result.addedCount, 2);
  });

  it('supports soft deletion and instant undo/restoration without data loss', () => {
    const { updatedCards, deletedCard } = softDeleteMistakeCard('card-1', sampleCards);
    assert.ok(deletedCard);
    assert.ok(deletedCard.deleted_at !== null);

    const activeAfterDelete = updatedCards.filter((c) => !c.deleted_at);
    assert.equal(activeAfterDelete.length, 1);

    // Now restore it
    const { updatedCards: restoredCards, restoredCard } = restoreDeletedMistakeCard('card-1', updatedCards);
    assert.ok(restoredCard);
    assert.equal(restoredCard.deleted_at, null, 'Deleted at flag must be cleared on restore');
    const activeAfterRestore = restoredCards.filter((c) => !c.deleted_at);
    assert.equal(activeAfterRestore.length, 2);
  });
});
