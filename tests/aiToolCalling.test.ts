import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  YARNEW_AI_TOOLS,
  executeAiToolCall,
  ProactiveEventDispatcher,
} from '../src/lib/aiAgentArchitecture';
import { loadAiAuditRecords } from '../src/lib/aiAuditLog';
import {
  saveSessions,
  saveExams,
  saveMistakes,
  savePlans,
  saveProgress,
  loadPlans,
  loadMistakes,
} from '../src/lib/storage';
import { Session, Exam, MistakeCard, DailyPlan } from '../src/types';

class LocalStorageMock {
  private store = new Map<string, string>();
  getItem(key: string) {
    return this.store.has(key) ? this.store.get(key)! : null;
  }
  setItem(key: string, val: string) {
    this.store.set(key, val);
  }
  removeItem(key: string) {
    this.store.delete(key);
  }
  clear() {
    this.store.clear();
  }
}

describe('AI Core Architecture & Tool Calling Subsystem (Milestone 1)', () => {
  beforeEach(() => {
    (global as any).localStorage = new LocalStorageMock();
    (global as any).window = { localStorage: (global as any).localStorage };
  });

  it('validates tool registry schemas and separation of read vs mutation tools', () => {
    assert.ok(YARNEW_AI_TOOLS.getDailyStudySummary);
    assert.equal(YARNEW_AI_TOOLS.getDailyStudySummary.isMutation, false);
    assert.equal(YARNEW_AI_TOOLS.getDailyStudySummary.requiresUserConfirmation, false);

    assert.ok(YARNEW_AI_TOOLS.suggestStudyPlan);
    assert.equal(YARNEW_AI_TOOLS.suggestStudyPlan.isMutation, true);
    assert.equal(YARNEW_AI_TOOLS.suggestStudyPlan.requiresUserConfirmation, true);

    assert.ok(YARNEW_AI_TOOLS.createLeitnerCardFromMistake);
    assert.equal(YARNEW_AI_TOOLS.createLeitnerCardFromMistake.isMutation, true);
    assert.equal(YARNEW_AI_TOOLS.createLeitnerCardFromMistake.requiresUserConfirmation, true);
  });

  it('executes read tools autonomously returning factual data', async () => {
    const sampleSession: Session = {
      id: 'sess-tool-1',
      created_at: 1000,
      updated_at: 1000,
      deleted_at: null,
      device_id: 'test',
      subject: 'bio',
      day: '1403-08-25',
      seconds: 3600,
      correct: 25,
      wrong: 5,
      blank: 0,
      note: 'فصل ۱ زیست دهم',
      type: 'آموزش',
    };
    saveSessions([sampleSession]);

    const res = await executeAiToolCall({
      toolName: 'getDailyStudySummary',
      callId: 'call-1',
      arguments: { day: '1403-08-25' },
    });

    assert.equal(res.success, true);
    assert.equal(res.data.day, '1403-08-25');
    assert.equal(res.data.totalMinutes, 60);
    assert.equal(res.data.totalTests, 30);
  });

  it('intercepts mutations without user confirmation and logs audit proposal', async () => {
    const res = await executeAiToolCall(
      {
        toolName: 'suggestStudyPlan',
        callId: 'call-plan-unconfirmed',
        arguments: {
          day: '1403-08-26',
          wake_time: '06:00',
          items: [{ text: 'زیست ۲ گفتار ۱', done: false }],
        },
      },
      false // userConfirmed = false
    );

    assert.equal(res.success, false);
    assert.equal(res.needsConfirmation, true);
    assert.ok(res.data.auditId);
    assert.equal(res.data.proposedChanges.day, '1403-08-26');

    // Confirm audit log record exists
    const records = loadAiAuditRecords();
    assert.ok(records.length > 0);
    assert.equal(records[0].toolName, 'suggestStudyPlan');
    assert.equal(records[0].status, 'proposed');
  });

  it('executes mutation when user confirms and updates audit record to applied', async () => {
    // 1. Propose
    const unconfirmed = await executeAiToolCall(
      {
        toolName: 'createLeitnerCardFromMistake',
        callId: 'call-card-1',
        arguments: {
          subject: 'chem',
          question: 'دام تستی آرایش الکترونی مس و کروم',
          cause: 'مفهوم',
          importance: 5,
        },
      },
      false
    );
    const auditId = unconfirmed.data.auditId;

    // 2. User clicks Approve -> execute with userConfirmed = true and auditId
    const confirmed = await executeAiToolCall(
      {
        toolName: 'createLeitnerCardFromMistake',
        callId: 'call-card-1-exec',
        arguments: {
          subject: 'chem',
          question: 'دام تستی آرایش الکترونی مس و کروم',
          cause: 'مفهوم',
          importance: 5,
        },
      },
      true,
      auditId
    );

    assert.equal(confirmed.success, true);
    assert.ok(confirmed.data.card);
    assert.equal(confirmed.data.card.subject, 'chem');
    assert.equal(confirmed.data.card.box, 1);

    // Verify card is actually in storage
    const mistakes = loadMistakes();
    assert.equal(mistakes.length, 1);
    assert.equal(mistakes[0].question, 'دام تستی آرایش الکترونی مس و کروم');

    // Verify audit log status updated to applied
    const records = loadAiAuditRecords();
    const targetAudit = records.find((r) => r.id === auditId);
    assert.ok(targetAudit);
    assert.equal(targetAudit.status, 'applied');
  });

  it('rejects unknown tools gracefully without crashing', async () => {
    const res = await executeAiToolCall({
      toolName: 'unknownDangerousTool',
      callId: 'call-err',
      arguments: {},
    });
    assert.equal(res.success, false);
    assert.match(res.error || '', /تعریف نشده است/);
  });

  it('respects ProactiveEventDispatcher pause state and token tracking', async () => {
    ProactiveEventDispatcher.trackTokens(150);
    assert.ok(ProactiveEventDispatcher.getTotalTokens() >= 150);

    ProactiveEventDispatcher.pause();
    assert.equal(ProactiveEventDispatcher.isAnalysisPaused(), true);

    const check = await ProactiveEventDispatcher.handleEvent({
      type: 'SESSION_FINISHED',
      timestamp: Date.now(),
      payload: { seconds: 1200 },
    });
    assert.equal(check.shouldAnalyze, false);
    assert.match(check.reason || '', /متوقف شده است/);

    ProactiveEventDispatcher.resume();
    assert.equal(ProactiveEventDispatcher.isAnalysisPaused(), false);
  });
});
