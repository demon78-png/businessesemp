import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCompactCount, formatMultiplier } from './formulas';
import { buyBusiness, createInitialState } from './engine';
import { ALL_BUSINESSES } from './catalog';
import {
  buildHistoryChartSeries,
  calculateBusinessIncomeDistribution,
  calculateCashFlowWaterfall,
  calculateIndustryBreakdown,
  calculatePortfolioEfficiencySummary,
} from './analytics';

test('calculateIndustryBreakdown returns empty array for fresh empire', () => {
  const state = createInitialState(1_700_000_000_000);
  const slices = calculateIndustryBreakdown(state);
  assert.equal(slices.length, 0);
});

test('calculateIndustryBreakdown aggregates multiple industries and sums to ~100%', () => {
  let state = createInitialState(1_700_000_000_000);
  state = {
    ...state,
    cash: 1_000_000,
    lifetimeEarnings: 1_000_000,
  };

  const r1 = buyBusiness(state, 'lemonade', 3);
  assert.equal(r1.ok, true);
  state = r1.state;

  const r2 = buyBusiness(state, 'newspaper', 2);
  assert.equal(r2.ok, true);
  state = r2.state;

  const slices = calculateIndustryBreakdown(state);
  assert.ok(slices.length >= 2);
  const totalShare = slices.reduce((sum, s) => sum + s.sharePct, 0);
  assert.ok(Math.abs(totalShare - 100) < 0.01, `Expected 100%, got ${totalShare}`);
  assert.ok(slices[0].incomePerSec >= slices[1].incomePerSec);
});

test('calculateCashFlowWaterfall maintains accounting identity gross - costs = net', () => {
  let state = createInitialState(1_700_000_000_000);
  state = {
    ...state,
    cash: 500_000,
    lifetimeEarnings: 500_000,
  };
  const bought = buyBusiness(state, 'lemonade', 5);
  assert.equal(bought.ok, true);
  state = bought.state;

  const items = calculateCashFlowWaterfall(state);
  assert.equal(items.length, 5);
  const gross = items.find((i) => i.id === 'gross')!.amountPerSec;
  const operating = items.find((i) => i.id === 'operating')!.amountPerSec;
  const payroll = items.find((i) => i.id === 'payroll')!.amountPerSec;
  const taxes = items.find((i) => i.id === 'taxes')!.amountPerSec;
  const net = items.find((i) => i.id === 'net')!.amountPerSec;

  assert.ok(gross > 0);
  assert.ok(Math.abs(gross + operating + payroll + taxes - net) < 1e-6);
});

test('calculatePortfolioEfficiencySummary tracks active industries count and margins', () => {
  let state = createInitialState(1_700_000_000_000);
  state = {
    ...state,
    cash: 100_000,
    lifetimeEarnings: 100_000,
  };
  const bought = buyBusiness(state, 'lemonade', 1);
  state = bought.state;

  const eff = calculatePortfolioEfficiencySummary(state);
  assert.equal(eff.activeIndustriesCount, 1);
  assert.equal(eff.totalIndustriesCount, 10);
  assert.ok(eff.grossMarginPct > 0 && eff.grossMarginPct <= 100);
});

test('buildHistoryChartSeries handles empty, single-point, and multi-point snapshots cleanly', () => {
  const empty = buildHistoryChartSeries([]);
  assert.equal(empty.points.length, 0);
  assert.equal(empty.netWorthPolyline, '');

  const single = buildHistoryChartSeries([
    {
      timestamp: 1000,
      cash: 50,
      bankBalance: 0,
      netWorth: 150,
      grossRevenuePerSec: 20,
      operatingCostPerSec: 5,
      taxPerSec: 3,
      netProfitPerSec: 12,
    },
  ]);
  assert.equal(single.points.length, 2);
  assert.equal(single.startNetWorth, 150);
  assert.equal(single.latestNetWorth, 150);
  assert.equal(single.netWorthDelta, 0);
  assert.ok(single.netWorthPolyline.includes(','));

  const multi = buildHistoryChartSeries([
    {
      timestamp: 1000,
      cash: 100,
      bankBalance: 0,
      netWorth: 500,
      grossRevenuePerSec: 16,
      operatingCostPerSec: 4,
      taxPerSec: 2,
      netProfitPerSec: 10,
    },
    {
      timestamp: 2000,
      cash: 250,
      bankBalance: 100,
      netWorth: 1_200,
      grossRevenuePerSec: 60,
      operatingCostPerSec: 12,
      taxPerSec: 8,
      netProfitPerSec: 40,
    },
    {
      timestamp: 3000,
      cash: 400,
      bankBalance: 200,
      netWorth: 2_500,
      grossRevenuePerSec: 120,
      operatingCostPerSec: 20,
      taxPerSec: 15,
      netProfitPerSec: 85,
    },
  ]);
  assert.equal(multi.points.length, 3);
  assert.equal(multi.startNetWorth, 500);
  assert.equal(multi.latestNetWorth, 2_500);
  assert.equal(multi.peakNetWorth, 2_500);
  assert.equal(multi.netWorthDelta, 2_000);
  assert.equal(multi.latestNetFlow, 85);
  assert.equal(multi.peakNetFlow, 85);
  assert.ok(multi.netWorthArea.length > multi.netWorthPolyline.length);
  assert.ok(multi.points[0].x < multi.points[2].x);
});

test('calculateBusinessIncomeDistribution tracks all owned businesses and consolidates >10 for donut', () => {
  const emptyState = createInitialState(1_700_000_000_000);
  const emptyDist = calculateBusinessIncomeDistribution(emptyState);
  assert.equal(emptyDist.entries.length, 0);
  assert.equal(emptyDist.donutEntries.length, 0);
  assert.equal(emptyDist.totalIncomePerSec, 0);

  let state = {
    ...emptyState,
    cash: 1e12,
    lifetimeEarnings: 1e12,
  };

  // Buy 12 distinct starter/mid businesses across the catalog
  const sampleBiz = ALL_BUSINESSES.slice(0, 12);
  for (const biz of sampleBiz) {
    const res = buyBusiness(state, biz.id, 1);
    assert.equal(res.ok, true, `Failed to buy ${biz.id}: ${res.error}`);
    state = res.state;
  }

  const dist = calculateBusinessIncomeDistribution(state);
  assert.equal(dist.ownedBusinessCount, 12);
  assert.equal(dist.entries.length, 12);
  assert.equal(dist.totalUnits, 12);
  assert.equal(dist.donutEntries.length, 10);
  assert.equal(dist.donutEntries[9].businessId, '__other__');

  const totalShare = dist.entries.reduce((sum, e) => sum + e.sharePct, 0);
  const donutShare = dist.donutEntries.reduce((sum, e) => sum + e.sharePct, 0);
  assert.ok(Math.abs(totalShare - 100) < 0.01, `Expected 100% total share, got ${totalShare}`);
  assert.ok(Math.abs(donutShare - 100) < 0.01, `Expected 100% donut share, got ${donutShare}`);
  assert.ok(dist.entries[0].incomePerSec >= dist.entries[11].incomePerSec);
});

test('formatCompactCount and formatMultiplier keep large progression values concise', () => {
  assert.equal(formatCompactCount(0), '0');
  assert.equal(formatCompactCount(9500), '9,500');
  assert.equal(formatCompactCount(1500, 1_000), '1.5K');
  assert.equal(formatCompactCount(138_146_807), '138.15M');
  assert.equal(formatCompactCount(1_381_468_205), '1.38B');
  assert.equal(formatMultiplier(1), '1.00x');
  assert.equal(formatMultiplier(34_536_702.75), '34.54Mx');
});
