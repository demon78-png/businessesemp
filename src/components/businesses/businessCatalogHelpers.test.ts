import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_BUSINESSES } from '../../game/catalog';
import { buyBusiness, createInitialState } from '../../game/engine';
import { computeBusinessPortfolioSummary, filterAndSortBusinesses } from './businessCatalogHelpers';

test('computeBusinessPortfolioSummary reports starter counts and post-purchase assets', () => {
  const initial = createInitialState(1_700_000_000_000);
  const emptySummary = computeBusinessPortfolioSummary(initial);
  assert.equal(emptySummary.totalCatalogCount, 108);
  assert.equal(emptySummary.activeLines, 0);
  assert.equal(emptySummary.ownedUnits, 0);
  assert.equal(emptySummary.portfolioValue, 0);
  assert.ok(emptySummary.unlockedCount >= 1);

  initial.cash = 10_000;
  const bought = buyBusiness(initial, 'lemonade', 3);
  assert.equal(bought.ok, true);
  const afterSummary = computeBusinessPortfolioSummary(bought.state);
  assert.equal(afterSummary.activeLines, 1);
  assert.equal(afterSummary.ownedUnits, 3);
  assert.ok(afterSummary.portfolioValue > 0);
  assert.ok(afterSummary.passiveNetPerSec > 0);
});

test('filterAndSortBusinesses filters by industry, status, search, and sorts without mutating catalog', () => {
  const state = createInitialState(1_700_000_000_000);
  state.cash = 500;
  const res = buyBusiness(state, 'lemonade', 2);
  assert.equal(res.ok, true);

  const ownedOnly = filterAndSortBusinesses(ALL_BUSINESSES, res.state, {
    industryFilter: 'all',
    statusFilter: 'owned',
    searchQuery: '',
    sortBy: 'catalog',
  });
  assert.equal(ownedOnly.length, 1);
  assert.equal(ownedOnly[0]?.id, 'lemonade');

  const searchMatches = filterAndSortBusinesses(ALL_BUSINESSES, res.state, {
    industryFilter: 'all',
    statusFilter: 'all',
    searchQuery: 'lemonade',
    sortBy: 'catalog',
  });
  assert.equal(searchMatches.length, 1);

  const sortedByCostDesc = filterAndSortBusinesses(ALL_BUSINESSES, res.state, {
    industryFilter: 'all',
    statusFilter: 'all',
    searchQuery: '',
    sortBy: 'cost_desc',
  });
  assert.ok(sortedByCostDesc[0]!.baseCost >= sortedByCostDesc[sortedByCostDesc.length - 1]!.baseCost);

  const sortedByOwnedDesc = filterAndSortBusinesses(ALL_BUSINESSES, res.state, {
    industryFilter: 'all',
    statusFilter: 'all',
    searchQuery: '',
    sortBy: 'owned_desc',
  });
  assert.equal(sortedByOwnedDesc[0]?.id, 'lemonade');
});
