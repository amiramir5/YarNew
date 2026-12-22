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

// A retry must not clear work parked by another tab during the request.
export function remainingParkedItems(current: OutboxItem[], attempted: OutboxItem[],
  sent: Map<string,OutboxItem>, queued: OutboxItem[]) {
  const queuedKeys=new Set(queued.map(queueItemKey));
  return current.filter(item=>{
    if(!attempted.some(old=>sameQueueRevision(old,item)))return true;
    const key=queueItemKey(item);
    return !sent.has(key)&&!queuedKeys.has(key);
  });
}
