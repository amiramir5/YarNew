import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blendLoop, fillBrown } from '../src/lib/focusAudio';

test('brown noise stays centered, low and strongly correlated at common sample rates', () => {
  for (const rate of [44100, 48000]) {
    let seed = 123;
    const samples = new Float32Array(rate * 5);
    fillBrown(samples, rate, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
    const power = samples.reduce((a,x) => a+x*x, 0);
    const rms = Math.sqrt(power / samples.length);
    const correlation = samples.reduce((a,x,i) => a+x*(samples[i-1] || 0), 0) / power;
    assert.ok(Math.abs(samples.reduce((a,x) => a+x, 0)/samples.length) < .01);
    assert.ok(rms > .05 && rms < .08);
    assert.ok(correlation > .99 && correlation < .999);
    assert.ok(samples.every(x => Math.abs(x) < .5));
  }
});

test('crossfade leads into the loop start without a step', () => {
  const samples = new Float32Array(4000).fill(.2).fill(-.2, 2000);
  blendLoop(samples, 1000);
  assert.ok(Math.abs(samples[3999] - samples[1000]) < .001);
  assert.equal(samples[3000], samples[2999]);
});
