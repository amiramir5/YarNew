import assert from 'node:assert/strict';
import { test, describe } from 'node:test';
import {
  normalizeSimulatorCounts,
  sanitizeSimulatorState,
  simulatorElapsedSeconds,
  simulatorRemainingSeconds,
} from '../src/lib/simulator';
import { formatAiHttpError } from '../src/lib/aiErrors';

describe('Timed exam simulator helpers', () => {
  test('answer counts always add up to the question count', () => {
    assert.deepEqual(normalizeSimulatorCounts(30, 20, 20), { correct: 20, wrong: 10, blank: 0 });
    assert.deepEqual(normalizeSimulatorCounts(30, 40, 5), { correct: 30, wrong: 0, blank: 0 });
    assert.deepEqual(normalizeSimulatorCounts(30, -3, -4), { correct: 0, wrong: 0, blank: 30 });
    assert.deepEqual(normalizeSimulatorCounts(30, 7, 5), { correct: 7, wrong: 5, blank: 18 });
  });

  test('deadline countdown is wall-clock based and never negative', () => {
    const now = 1_700_000_000_000;
    assert.equal(simulatorRemainingSeconds(now + 12_400, now), 13);
    assert.equal(simulatorRemainingSeconds(now + 400, now), 1);
    assert.equal(simulatorRemainingSeconds(now - 5_000, now), 0);
    assert.equal(simulatorElapsedSeconds(now + 900_000, 900, now + 120_000), 120);
    assert.equal(simulatorElapsedSeconds(now + 900_000, 900, now + 1_200_000), 900);
  });

  test('persisted simulator state is validated and clamped on restore', () => {
    const valid = sanitizeSimulatorState({
      subject: 'bio',
      questionCount: 500,
      allocatedMinutes: 999,
      startedAt: 1000,
      deadlineAt: 2000,
      correct: 99,
      wrong: 99,
    });
    assert.ok(valid);
    assert.equal(valid!.questionCount, 100);
    assert.equal(valid!.allocatedMinutes, 240);
    assert.equal(valid!.correct, 99);
    assert.equal(valid!.wrong, 1);

    assert.equal(sanitizeSimulatorState(null), null);
    assert.equal(sanitizeSimulatorState({ subject: 'bio', startedAt: 2000, deadlineAt: 1000 }), null);
    assert.equal(sanitizeSimulatorState({ subject: '', startedAt: 1000, deadlineAt: 2000 }), null);
  });
});

describe('AI HTTP error mapping', () => {
  test('maps auth, model, rate-limit and server failures to Persian with status', () => {
    assert.match(formatAiHttpError(401, 'Google Gemini'), /کلید یا دسترسی Google Gemini/);
    assert.match(formatAiHttpError(403, 'OpenRouter'), /\(403\)/);
    assert.match(formatAiHttpError(404, 'Google Gemini'), /\(404\)/);
    assert.match(formatAiHttpError(429, 'OpenRouter'), /\(429\)/);
    assert.match(formatAiHttpError(503, 'Google Gemini'), /\(503\)/);
  });

  test('keeps provider detail for bad requests and generic failures', () => {
    const bad = formatAiHttpError(400, 'Google Gemini', 'API key not valid');
    assert.match(bad, /\(400\)/);
    assert.match(bad, /API key not valid/);
    assert.equal(formatAiHttpError(418, 'Test', ''), 'خطای Test (418)');
  });
});
