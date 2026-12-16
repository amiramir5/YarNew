import type { OutboxItem } from './cloudSync';

export function queueItemKey(item: Pick<OutboxItem, 'id' | 'type'>): string {
  return JSON.stringify([item.type, item.id]);
}

// Compare the actual revision sent: timestamps can collide within a millisecond.
export function sameQueueRevision(a: OutboxItem, b: OutboxItem): boolean {
  return queueItemKey(a) === queueItemKey(b) && a.addedAt === b.addedAt &&
    JSON.stringify(a.payload) === JSON.stringify(b.payload);
}

export function restoreParkedItems(outbox: OutboxItem[], dead: OutboxItem[]): OutboxItem[] {
  const merged = [...outbox];
  for (const item of dead) {
    // A queued edit always takes precedence over an older parked attempt.
    if (!merged.some(current => queueItemKey(current) === queueItemKey(item))) {
      merged.push({ ...item, retryCount: 0 });
    }
  }
  return merged;
}
