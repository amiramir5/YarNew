import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthlyPeriods } from '../src/lib/monthlyPeriods';

test('four fixed ranges cover every day of short, leap and long months', () => {
  for (const length of [29, 30, 31]) {
    const periods = monthlyPeriods(Array(length).fill(7200), length);
    assert.deepEqual(periods.map(p => [p.start, p.end]), [[1,7],[8,14],[15,21],[22,length]]);
    assert.deepEqual(periods.map(p => p.averageHours), [2,2,2,2]);
    assert.equal(periods.reduce((total,p) => total + p.seconds, 0), length * 7200);
  }
});

test('averages include idle days, exclude future days and preserve missing values', () => {
  const periods = monthlyPeriods([...Array(7).fill(0), 10800, 0], 31);
  assert.deepEqual(periods.map(p => p.averageHours), [0, 1.5, null, null]);
  assert.equal(periods[1].seconds, 10800);
  assert.equal(monthlyPeriods([...Array(21).fill(0), 3600], 30)[3].averageHours, 1);
});
