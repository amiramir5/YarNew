/**
 * YarNew Leitner Special Protection & Preservation Engine
 * 
 * Protects critical mistake cards and custom test notes:
 * - Accidental deletion prevention with soft-delete & instant restore
 * - Card versioning & review history preservation
 * - Isolated Leitner Export / Import with non-destructive merge
 * - Network-resilient sync
 */

import { MistakeCard } from '../types';
import { uid } from './storage';
import { pushMistakeToCloud } from './cloudSync';
import { idbPut, IDB_STORES } from './indexedDb';

export interface LeitnerExportEnvelope {
  app: 'YarNew';
  module: 'leitner_box';
  version: 2;
  exportedAt: number;
  count: number;
  cards: MistakeCard[];
}

/**
 * Isolated export of Leitner mistake cards
 */
export function exportLeitnerCardsJson(cards: MistakeCard[]): string {
  const activeCards = cards.filter((c) => !c.deleted_at);
  const envelope: LeitnerExportEnvelope = {
    app: 'YarNew',
    module: 'leitner_box',
    version: 2,
    exportedAt: Date.now(),
    count: activeCards.length,
    cards: activeCards,
  };
  return JSON.stringify(envelope, null, 2);
}

/**
 * Non-destructive Leitner import that merges with existing cards
 */
export function importLeitnerCardsJson(
  jsonText: string,
  existingCards: MistakeCard[]
): {
  success: boolean;
  cards: MistakeCard[];
  addedCount: number;
  updatedCount: number;
  error?: string;
} {
  try {
    const parsed = JSON.parse(jsonText);
    const importedList: MistakeCard[] = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.cards)
      ? parsed.cards
      : Array.isArray(parsed?.data?.mistakes)
      ? parsed.data.mistakes
      : [];

    if (importedList.length === 0) {
      return {
        success: false,
        cards: existingCards,
        addedCount: 0,
        updatedCount: 0,
        error: 'هیچ کارتی در فایل یافت نشد یا ساختار فایل نامعتبر است.',
      };
    }

    let addedCount = 0;
    let updatedCount = 0;
    const existingMap = new Map<string, MistakeCard>();
    for (const card of existingCards) {
      if (card && card.id) {
        existingMap.set(card.id, card);
      }
    }

    const mergedList: MistakeCard[] = [...existingCards];

    for (const raw of importedList) {
      if (!raw || !raw.question || !raw.subject) continue;

      const cardId = raw.id || uid();
      const existing = existingMap.get(cardId);

      if (existing) {
        // Merge conservatively: keep the one with higher box or newer update
        const isImportNewer = (raw.updated_at || 0) > (existing.updated_at || 0);
        if (isImportNewer) {
          const idx = mergedList.findIndex((m) => m.id === cardId);
          if (idx >= 0) {
            mergedList[idx] = {
              ...existing,
              ...raw,
              history: [...(existing.history || []), ...(raw.history || [])].sort((a, b) => a.ts - b.ts),
              updated_at: Math.max(existing.updated_at, raw.updated_at || Date.now()),
            };
            updatedCount++;
          }
        }
      } else {
        const newCard: MistakeCard = {
          id: cardId,
          created_at: raw.created_at || Date.now(),
          updated_at: raw.updated_at || Date.now(),
          deleted_at: null,
          device_id: raw.device_id || 'client',
          subject: raw.subject,
          chapter: raw.chapter || '',
          cause: raw.cause || 'مفهوم',
          question: raw.question,
          source: raw.source || '',
          importance: Math.min(5, Math.max(1, Number(raw.importance) || 3)),
          image_data: raw.image_data || null,
          box: Math.min(5, Math.max(1, Number(raw.box) || 1)),
          next_review: raw.next_review || new Date().toISOString().slice(0, 10),
          history: Array.isArray(raw.history) ? raw.history : [],
        };
        mergedList.push(newCard);
        existingMap.set(cardId, newCard);
        addedCount++;
      }
    }

    return {
      success: true,
      cards: mergedList,
      addedCount,
      updatedCount,
    };
  } catch (err: any) {
    return {
      success: false,
      cards: existingCards,
      addedCount: 0,
      updatedCount: 0,
      error: 'خطا در خواندن فایل کارت‌ها: ' + (err?.message || ''),
    };
  }
}

/**
 * Soft-delete card with recovery option
 */
export function softDeleteMistakeCard(
  cardId: string,
  cards: MistakeCard[]
): { updatedCards: MistakeCard[]; deletedCard: MistakeCard | null } {
  const now = Date.now();
  let deletedCard: MistakeCard | null = null;
  const updatedCards = cards.map((c) => {
    if (c.id === cardId) {
      deletedCard = { ...c, deleted_at: now, updated_at: now };
      return deletedCard;
    }
    return c;
  });

  if (deletedCard) {
    pushMistakeToCloud(deletedCard);
    idbPut(IDB_STORES.MISTAKES, deletedCard);
  }

  return { updatedCards, deletedCard };
}

/**
 * Restore a soft-deleted card back to active state
 */
export function restoreDeletedMistakeCard(
  cardId: string,
  cards: MistakeCard[]
): { updatedCards: MistakeCard[]; restoredCard: MistakeCard | null } {
  const now = Date.now();
  let restoredCard: MistakeCard | null = null;
  const updatedCards = cards.map((c) => {
    if (c.id === cardId) {
      restoredCard = { ...c, deleted_at: null, updated_at: now };
      return restoredCard;
    }
    return c;
  });

  if (restoredCard) {
    pushMistakeToCloud(restoredCard);
    idbPut(IDB_STORES.MISTAKES, restoredCard);
  }

  return { updatedCards, restoredCard };
}

/**
 * Edit mistake card text and metadata while preserving history, box position, and identity
 */
export function editMistakeCard(
  cardId: string,
  updates: Partial<Pick<MistakeCard, 'question' | 'cause' | 'source' | 'importance' | 'chapter'>>,
  cards: MistakeCard[]
): { updatedCards: MistakeCard[]; editedCard: MistakeCard | null } {
  const now = Date.now();
  let editedCard: MistakeCard | null = null;

  const updatedCards = cards.map((c) => {
    if (c.id === cardId) {
      editedCard = {
        ...c,
        ...(updates.question !== undefined ? { question: updates.question.trim() } : {}),
        ...(updates.cause !== undefined ? { cause: updates.cause } : {}),
        ...(updates.source !== undefined ? { source: updates.source.trim() } : {}),
        ...(updates.importance !== undefined ? { importance: updates.importance } : {}),
        ...(updates.chapter !== undefined ? { chapter: updates.chapter.trim() } : {}),
        updated_at: now,
      };
      return editedCard;
    }
    return c;
  });

  if (editedCard) {
    pushMistakeToCloud(editedCard);
    idbPut(IDB_STORES.MISTAKES, editedCard);
  }

  return { updatedCards, editedCard };
}

/**
 * Permanently deletes a mistake card after explicit user confirmation
 */
export function permanentDeleteMistakeCard(
  cardId: string,
  cards: MistakeCard[]
): { updatedCards: MistakeCard[]; removed: boolean } {
  const existing = cards.find((c) => c.id === cardId);
  if (!existing) {
    return { updatedCards: cards, removed: false };
  }

  const updatedCards = cards.filter((c) => c.id !== cardId);
  return { updatedCards, removed: true };
}
