import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  VERIFIED_MODELS_CATALOG,
  testApprovedToolExecution,
  testProviderFailover,
  runAiFullDiagnostics,
} from '../src/lib/aiDiagnostics';

describe('AI Diagnostic Engine & Model Catalog (Milestone 3.3)', () => {
  it('verified models catalog includes gemini-4-hydrogen with free and paid tier details', () => {
    const hydrogen = VERIFIED_MODELS_CATALOG.find((m) => m.id === 'gemini-4-hydrogen');
    assert.ok(hydrogen, 'gemini-4-hydrogen must be present in catalog');
    assert.equal(hydrogen?.recommended, true);
    assert.equal(hydrogen?.tier, 'free_and_paid');
    assert.ok(hydrogen?.freeTierLimits.includes('۱۵ درخواست/دقیقه'));
    assert.ok(hydrogen?.paidPricing.includes('۱.۵۰ دلار'));
    assert.ok(hydrogen?.thinkingSupport.includes('low, medium, high, xhigh'));
  });

  it('catalog provides complete transparent model and pricing metadata for all entries', () => {
    for (const model of VERIFIED_MODELS_CATALOG) {
      assert.ok(model.id.length > 0);
      assert.ok(model.displayName.length > 0);
      assert.ok(['free_and_paid', 'free_only', 'paid_only'].includes(model.tier));
      assert.ok(model.freeTierLimits.length > 0);
      assert.ok(model.paidPricing.length > 0);
      assert.ok(model.notes.length > 0);
    }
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
      model: 'gemini-4-hydrogen',
    });

    assert.equal(report.provider, 'gemini');
    assert.equal(report.model, 'gemini-4-hydrogen');
    assert.equal(report.allPassed, false, 'Diagnostics must not claim allPassed when key is empty');
    assert.equal(report.results.length, 7, 'Must execute all 7 diagnostic steps');

    const conn = report.results.find((r) => r.id === 'connectivity');
    assert.equal(conn?.passed, false);
    assert.ok(conn?.message.includes('کلید دسترسی'));
  });
});
