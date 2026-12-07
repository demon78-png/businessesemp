import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatExactCurrency,
  formatExactRate,
  isAbbreviatedValue,
} from './numberFormatting';

test('formatExactCurrency renders exact dollars and cents without K/M/B abbreviation', () => {
  assert.equal(formatExactCurrency(0), '$0.00');
  assert.equal(formatExactCurrency(1250.5), '$1,250.50');
  assert.equal(formatExactCurrency(1_450_000), '$1,450,000.00');
  assert.equal(formatExactCurrency(-420.75), '-$420.75');
  assert.equal(formatExactCurrency(Number.NaN), '$0.00');
});

test('formatExactRate appends per-second suffix', () => {
  assert.equal(formatExactRate(2500.25), '$2,500.25/s');
});

test('isAbbreviatedValue detects when compact format differs from exact value', () => {
  assert.equal(isAbbreviatedValue(25.5), false);
  assert.equal(isAbbreviatedValue(1_500_000), true);
});
