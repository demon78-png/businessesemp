import test from 'node:test';
import assert from 'node:assert/strict';
import { buyBusiness, createInitialState, performClick } from '../../game/engine';
import { computeDashboardSummary, STARTER_OPERATIONS } from './dashboardSummary';

test('computeDashboardSummary returns zeroed starter metrics for fresh empire state', () => {
  const state = createInitialState(1_700_000_000_000);
  const summary = computeDashboardSummary(state);

  assert.equal(summary.cash, 0);
  assert.equal(summary.bankBalance, 0);
  assert.equal(summary.investmentsValue, 0);
  assert.equal(summary.ownedUnitsCount, 0);
  assert.equal(summary.distinctBusinessesOwned, 0);
  assert.equal(summary.rank, 1);
  assert.equal(summary.prestigeMultiplier, 1);
  assert.equal(summary.claimablePrestige, 0);
  assert.equal(summary.hiredManagersCount, 0);
  assert.equal(summary.totalOriginalManagers, 9);
  assert.equal(STARTER_OPERATIONS.length, 4);
});

test('computeDashboardSummary reflects real revenue, expenses, and owned units after purchases', () => {
  let state = createInitialState(1_700_000_000_000);
  state.cash = 10_000;
  for (let i = 0; i < 5; i++) {
    state = performClick(state).state;
  }
  const bought = buyBusiness(state, 'lemonade', 3);
  assert.equal(bought.ok, true);

  const summary = computeDashboardSummary(bought.state);
  assert.equal(summary.ownedUnitsCount, 3);
  assert.equal(summary.distinctBusinessesOwned, 1);
  assert.ok(summary.grossRevenuePerSec > 0);
  assert.ok(summary.netProfitPerSec > 0);
  assert.ok(summary.netWorth > 0);
  assert.ok(summary.affordableUpgradesCount >= 1);
});
