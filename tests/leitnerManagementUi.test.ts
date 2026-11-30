import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  editMistakeCard,
  softDeleteMistakeCard,
  restoreDeletedMistakeCard,
  permanentDeleteMistakeCard,
} from '../src/lib/leitnerProtection';
import { MistakeCard } from '../src/types';

describe('Leitner Management UI & Card Lifecycle Contract (Task 3)', () => {
  let sampleCard: MistakeCard;

  beforeEach(() => {
    sampleCard = {
      id: 'card-101',
      created_at: 1000,
      updated_at: 1000,
      deleted_at: null,
      device_id: 'device-test-1',
      subject: 'bio',
      chapter: 'فصل ۱ زیست دهم',
      cause: 'مفهومی و ضعف علمی',
      question: 'متن تستی سؤال زیست‌شناسی قبل از ویرایش',
      source: 'کنکور ۱۴۰۱',
      importance: 3,
      box: 3,
      next_review: '1403-08-25',
      history: [
        { ts: 1000, right: true, box: 2, interval: 1 },
        { ts: 2000, right: true, box: 3, interval: 3 },
      ],
    };
  });

  it('edits question text and mistake explanation while preserving box, history, identity, and scheduling', () => {
    const cards = [sampleCard];
    const { updatedCards, editedCard } = editMistakeCard(
      'card-101',
      {
        question: 'متن جدید و اصلاح‌شده سؤال زیست‌شناسی',
        cause: 'بی‌دقتی محاسباتی',
        source: 'کنکور ۱۴۰۲',
        importance: 5,
        chapter: 'فصل ۲ گوارش',
      },
      cards
    );

    assert.ok(editedCard);
    assert.equal(editedCard.id, 'card-101'); // Identity preserved
    assert.equal(editedCard.box, 3); // Box position strictly preserved
    assert.equal(editedCard.next_review, '1403-08-25'); // Scheduling data preserved
    assert.equal(editedCard.created_at, 1000); // Creation time preserved
    assert.equal(editedCard.history?.length, 2); // Review history preserved
    assert.equal(editedCard.question, 'متن جدید و اصلاح‌شده سؤال زیست‌شناسی');
    assert.equal(editedCard.cause, 'بی‌دقتی محاسباتی');
    assert.equal(editedCard.source, 'کنکور ۱۴۰۲');
    assert.equal(editedCard.importance, 5);
    assert.equal(editedCard.chapter, 'فصل ۲ گوارش');
    assert.ok(editedCard.updated_at > 1000); // Updated timestamp increased
  });

  it('soft-deletes card into trash with intact box and history', () => {
    const cards = [sampleCard];
    const { updatedCards, deletedCard } = softDeleteMistakeCard('card-101', cards);

    assert.ok(deletedCard);
    assert.ok(deletedCard.deleted_at !== null);
    assert.equal(deletedCard.box, 3);
    assert.equal(deletedCard.history?.length, 2);

    // Active cards filter excludes it, but trash filter includes it
    const active = updatedCards.filter((c) => !c.deleted_at);
    const trash = updatedCards.filter((c) => c.deleted_at);

    assert.equal(active.length, 0);
    assert.equal(trash.length, 1);
    assert.equal(trash[0].id, 'card-101');
  });

  it('restores soft-deleted card back to active state without changing its box or review history', () => {
    // Start with a soft-deleted card in stage 3
    const deletedCard = { ...sampleCard, deleted_at: 2500, updated_at: 2500 };
    const cards = [deletedCard];

    const { updatedCards, restoredCard } = restoreDeletedMistakeCard('card-101', cards);

    assert.ok(restoredCard);
    assert.equal(restoredCard.deleted_at, null); // Cleared tombstone
    assert.equal(restoredCard.box, 3); // Retained exact box 3
    assert.equal(restoredCard.next_review, '1403-08-25'); // Retained next_review
    assert.equal(restoredCard.history?.length, 2); // Retained review history
    assert.ok(restoredCard.updated_at >= 2500);

    const active = updatedCards.filter((c) => !c.deleted_at);
    assert.equal(active.length, 1);
    assert.equal(active[0].id, 'card-101');
  });

  it('permanently deletes card after confirmation removing it completely', () => {
    const cards = [sampleCard];
    const { updatedCards, removed } = permanentDeleteMistakeCard('card-101', cards);

    assert.equal(removed, true);
    assert.equal(updatedCards.length, 0);
  });
});
