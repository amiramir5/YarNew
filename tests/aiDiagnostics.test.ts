import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  VERIFIED_MODELS_CATALOG,
  testApprovedToolExecution,
  testProviderFailover,
  runAiFullDiagnostics,
} from '../src/lib/aiDiagnostics';

describe('AI Diagnostic Engine & Model Catalog (Milestone 3.3)', () => {
  it('does not publish a static model catalog with unverified prices and quotas', () => {
    assert.deepEqual(VERIFIED_MODELS_CATALOG, []);
  });

  it('testApprovedToolExecution successfully executes a safe read-only tool in isolated sandbox', async () => {
    // Mock localStorage for storage read
    (globalThis as any).window = {};
    (globalThis as any).localStorage = {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    };

    const res = await testApprovedToolExecution();
    assert.equal(res.id, 'approved_tool_exec');
    assert.equal(res.passed, true);
    assert.ok(res.details, 'Tool execution must return valid snapshot details');
    assert.ok(res.durationMs >= 0);
  });

  it('testProviderFailover correctly evaluates autoRotation state', async () => {
    const res = await testProviderFailover();
    assert.equal(res.id, 'provider_failover');
    assert.equal(res.passed, true);
  });

  it('runAiFullDiagnostics reports meaningful error when API key is missing rather than false success', async () => {
    const report = await runAiFullDiagnostics({
      provider: 'gemini',
      apiKey: '',
      model: 'gemini-3.5-flash-lite',
    });

    assert.equal(report.provider, 'gemini');
    assert.equal(report.model, 'gemini-3.5-flash-lite');
    assert.equal(report.allPassed, false, 'Diagnostics must not claim allPassed when key is empty');
    assert.equal(report.results.length, 7, 'Must execute all 7 diagnostic steps');

    const conn = report.results.find((r) => r.id === 'connectivity');
    assert.equal(conn?.passed, false);
    assert.ok(conn?.message.includes('کلید دسترسی'));
  });
});
