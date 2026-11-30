import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  YARNEW_AI_TOOLS,
  executeAiToolCall,
  ProactiveEventDispatcher,
} from '../src/lib/aiAgentArchitecture';
import { OFFICIAL_GEMINI_MODELS, ALLOWED_GEMINI_MODELS } from '../src/lib/storage';

describe('AI Systems Architecture & Security Audit (Section 6, 7, 8)', () => {
  it('official Google Gemini models are registered and valid', () => {
    assert.ok(OFFICIAL_GEMINI_MODELS.includes('gemini-2.5-flash'));
    assert.ok(OFFICIAL_GEMINI_MODELS.includes('gemini-2.5-pro'));
    assert.ok(OFFICIAL_GEMINI_MODELS.includes('gemini-2.0-flash'));
    assert.ok(ALLOWED_GEMINI_MODELS.includes('gemini-2.5-flash'));
  });

  it('tool registry enforces read vs write segregation', () => {
    assert.equal(YARNEW_AI_TOOLS.getDailyStudySummary.isMutation, false);
    assert.equal(YARNEW_AI_TOOLS.getDailyStudySummary.requiresUserConfirmation, false);

    assert.equal(YARNEW_AI_TOOLS.suggestStudyPlan.isMutation, true);
    assert.equal(YARNEW_AI_TOOLS.suggestStudyPlan.requiresUserConfirmation, true);

    assert.equal(YARNEW_AI_TOOLS.createLeitnerCardFromMistake.isMutation, true);
    assert.equal(YARNEW_AI_TOOLS.createLeitnerCardFromMistake.requiresUserConfirmation, true);
  });

  it('blocks unconfirmed mutations with a confirmation request', async () => {
    const mutationCall = {
      toolName: 'suggestStudyPlan',
      callId: 'call-123',
      arguments: { day: '1405-08-01', items: 'biology study block' },
    };

    // Calling without user confirmation
    const result = await executeAiToolCall(mutationCall, false);
    assert.equal(result.success, false);
    assert.equal(result.needsConfirmation, true);
    assert.ok(result.data.proposedChanges);
  });

  it('event dispatcher filters trivial sessions and supports pausing', async () => {
    // Trivial session < 5 minutes
    const trivialEvent = {
      type: 'SESSION_FINISHED' as const,
      timestamp: Date.now(),
      payload: { seconds: 120 },
    };
    const decisionTrivial = await ProactiveEventDispatcher.handleEvent(trivialEvent);
    assert.equal(decisionTrivial.shouldAnalyze, false);

    // Pausing the dispatcher
    ProactiveEventDispatcher.pause();
    assert.equal(ProactiveEventDispatcher.isAnalysisPaused(), true);

    const seriousEvent = {
      type: 'SESSION_FINISHED' as const,
      timestamp: Date.now(),
      payload: { seconds: 5400 },
    };
    const decisionPaused = await ProactiveEventDispatcher.handleEvent(seriousEvent);
    assert.equal(decisionPaused.shouldAnalyze, false);

    ProactiveEventDispatcher.resume();
    assert.equal(ProactiveEventDispatcher.isAnalysisPaused(), false);
  });
});
