/**
 * YarNew AI Mutation Audit Log
 * 
 * Records an immutable, auditable trail of all write actions proposed and performed
 * by AI tools, including user approval status, timestamps, and state changes.
 */

import { getStored, setStored, getUserScopedKey, getActiveUserEmail } from './storage';

export interface AiAuditRecord {
  id: string;
  timestamp: number;
  toolName: string;
  userEmail?: string;
  status: 'proposed' | 'approved' | 'rejected' | 'applied' | 'failed';
  actionDescription: string;
  arguments: Record<string, any>;
  previousState?: any;
  newState?: any;
  error?: string;
}

const AUDIT_KEY_BASE = 'ky_ai_audit_log';
const MAX_AUDIT_RECORDS = 200;

export function loadAiAuditRecords(customEmail?: string): AiAuditRecord[] {
  const key = getUserScopedKey(AUDIT_KEY_BASE, customEmail);
  return getStored<AiAuditRecord[]>(key, []);
}

export function logAiActionProposed(
  toolName: string,
  actionDescription: string,
  args: Record<string, any>,
  customEmail?: string
): AiAuditRecord {
  const email = customEmail !== undefined ? customEmail : getActiveUserEmail();
  const record: AiAuditRecord = {
    id: 'ai-act-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7),
    timestamp: Date.now(),
    toolName,
    userEmail: email || undefined,
    status: 'proposed',
    actionDescription,
    arguments: args,
  };

  const records = loadAiAuditRecords(email);
  records.unshift(record);
  if (records.length > MAX_AUDIT_RECORDS) {
    records.length = MAX_AUDIT_RECORDS;
  }
  const key = getUserScopedKey(AUDIT_KEY_BASE, email);
  setStored(key, records);
  return record;
}

export function updateAiAuditRecord(
  recordId: string,
  updates: Partial<Pick<AiAuditRecord, 'status' | 'previousState' | 'newState' | 'error'>>,
  customEmail?: string
): void {
  const email = customEmail !== undefined ? customEmail : getActiveUserEmail();
  const records = loadAiAuditRecords(email);
  const idx = records.findIndex((r) => r.id === recordId);
  if (idx !== -1) {
    records[idx] = {
      ...records[idx],
      ...updates,
    };
    const key = getUserScopedKey(AUDIT_KEY_BASE, email);
    setStored(key, records);
  }
}
