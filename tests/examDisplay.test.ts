import {test} from 'node:test';
import assert from 'node:assert/strict';
import {examTicks, simulatorInteger} from '../src/lib/examDisplay';

test('exam axes show zero but reserve negative space only for a negative result', () => {
  for (const max of [0, 7.3, 28, 100]) {
    const ticks = examTicks([{min:0,max}]);
    assert.equal(ticks[0], 0);
    assert.ok(ticks.at(-1)! >= max && ticks.at(-1)! <= 100);
    assert.ok(ticks.length >= 3 && new Set(ticks).size === ticks.length);
  }
  const ticks = examTicks([{min:-100/3,max:40}]);
  assert.ok(ticks[0] <= -100/3 && ticks.includes(0));
});

test('simulator accepts mixed digit scripts as integers and rejects malformed drafts', () => {
  assert.equal(simulatorInteger('۲٤0',1,240),240);
  assert.equal(simulatorInteger('۵',5,100),5);
  for (const value of ['', '۱۲.۵', '۳e۱', '۵a', '-۵','۴', '۱۰۱']) assert.equal(simulatorInteger(value,5,100),null);
});
