import React, { useMemo } from 'react';
import {
  buildHistoryChartSeries,
  calculateCashFlowWaterfall,
  calculateIndustryBreakdown,
  calculatePortfolioEfficiencySummary,
} from '../game/analytics';
import { ALL_BUSINESSES, ORIGINAL_MANAGERS, ORIGINAL_UPGRADES } from '../game/catalog';
import {
  calculateBusinessIncomePerSec,
  calculateClickValue,
  calculateGlobalExpansionSummary,
  calculateHRModifiers,
  calculateMarketCompetitionSummary,
  calculateNetCashFlowPerSec,
  calculateNetWorth,
  calculateOfflineEfficiency,
  calculatePreTaxProfitPerSec,
  calculateRankSummary,
  calculateResearchModifiers,
  calculateTotalLiabilities,
  formatCurrency,
  formatDuration,
  formatRate,
  getPrestigeMultiplier,
} from '../game/formulas';
import { COUNTRY_MARKETS } from '../game/globalCatalog';
import { MAX_EMPLOYEES } from '../game/hrCatalog';
import type { GameState } from '../types/game';
import { BusinessIcon, getIndustryVisualStyle } from './BusinessIcon';

interface StatsViewProps {
  state: GameState;
}

function buildDonutArcs(
  slices: readonly { sharePct: number; color: string; industryId: string; industryName: string }[],
  radius: number
) {
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return slices.map((slice) => {
    const length = Math.max(0, (slice.sharePct / 100) * circumference);
    const segment = {
      ...slice,
      dashArray: `${length.toFixed(2)} ${(circumference - length).toFixed(2)}`,
      dashOffset: -offset,
    };
    offset += length;
    return segment;
  });
}

export const StatsView = React.memo(function StatsView({ state }: StatsViewProps) {
  const preTaxProfit = calculatePreTaxProfitPerSec(state);
  const hrMods = calculateHRModifiers(state);
  const globalSummary = calculateGlobalExpansionSummary(state);
  const incomePerSec = calculateNetCashFlowPerSec(state);
  const clickValue = calculateClickValue(state);
  const prestigeMult = getPrestigeMultiplier(state.prestigePoints);
  const offlineEff = calculateOfflineEfficiency(state);
  const netWorth = calculateNetWorth(state);
  const totalLiabilities = calculateTotalLiabilities(state);
  const rankSummary = calculateRankSummary(state);
  const researchMods = calculateResearchModifiers(state);
  const marketCompetition = calculateMarketCompetitionSummary(state);

  const industrySlices = useMemo(() => calculateIndustryBreakdown(state), [state]);

  const waterfall = useMemo(() => calculateCashFlowWaterfall(state), [state]);
  const efficiency = useMemo(() => calculatePortfolioEfficiencySummary(state), [state]);
  const historySeries = useMemo(
    () => buildHistoryChartSeries(state.finance.history, 640, 170),
    [state.finance.history]
  );

  const totalUnits = Object.values(state.businesses).reduce(
    (sum, b) => sum + b.owned,
    0
  );
  const activeBusinesses = ALL_BUSINESSES.filter(
    (b) => (state.businesses[b.id]?.owned ?? 0) > 0
  );
  const hiredManagers = ORIGINAL_MANAGERS.filter((m) => state.managers[m.id]).length;
  const boughtUpgrades = ORIGINAL_UPGRADES.filter((u) => state.upgrades[u.id]).length;

  const sortedOwned = [...activeBusinesses]
    .map((biz) => ({
      biz,
      owned: state.businesses[biz.id]?.owned ?? 0,
      income: calculateBusinessIncomePerSec(biz, state),
    }))
    .sort((a, b) => b.income - a.income)
    .slice(0, 10);

  const donutRadius = 56;
  const donutSegments = buildDonutArcs(industrySlices, donutRadius);

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Executive Analytics
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Portfolio revenue mix, cash-flow margins, and operational efficiency across your empire
          </p>
        </div>
        <span className="font-mono-num text-xs text-slate-400">
          Run Playtime: <strong className="text-slate-200">{formatDuration(state.playTimeSeconds)}</strong>
        </span>
      </div>

      {/* Top 4 Executive Summary Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4">
          <p className="text-xs text-slate-400">Net Worth</p>
          <p className="font-mono-num text-xl font-bold text-amber-400 mt-1">
            {formatCurrency(netWorth)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4">
          <p className="text-xs text-slate-400">Net Cash Flow</p>
          <p
            className={`font-mono-num text-xl font-bold mt-1 ${
              incomePerSec >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatRate(incomePerSec)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4">
          <p className="text-xs text-slate-400">Net Profit Margin</p>
          <p className="font-mono-num text-xl font-bold text-blue-400 mt-1">
            {efficiency.netMarginPct.toFixed(1)}%
          </p>
        </div>
        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4">
          <p className="text-xs text-slate-400">Industries Active</p>
          <p className="font-mono-num text-xl font-bold text-white mt-1">
            {efficiency.activeIndustriesCount} / {efficiency.totalIndustriesCount}
          </p>
        </div>
      </section>

      {/* Primary Visual Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Industry Revenue Breakdown Donut */}
        <section
          data-testid="analytics-industry-chart"
          className="lg:col-span-6 rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 flex flex-col justify-between gap-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Revenue by Industry
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Share of active business net profit across sectors
              </p>
            </div>
            <span className="font-mono-num text-xs text-slate-400">
              {activeBusinesses.length} Active Lines
            </span>
          </div>

          {industrySlices.length === 0 ? (
            <div className="py-10 text-center space-y-1.5">
              <p className="text-sm font-semibold text-slate-200">No Active Revenue Lines</p>
              <p className="text-xs text-slate-400">
                Acquire your first business unit to chart industry diversification.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
              <div className="sm:col-span-5 flex items-center justify-center">
                <svg
                  viewBox="0 0 160 160"
                  className="w-40 h-40 select-none"
                  role="img"
                  aria-label="Industry revenue distribution donut chart"
                >
                  <circle
                    cx="80"
                    cy="80"
                    r={donutRadius}
                    fill="none"
                    stroke="#1E293B"
                    strokeWidth="20"
                  />
                  <g transform="rotate(-90 80 80)">
                    {donutSegments.map((seg) => (
                      <circle
                        key={seg.industryId}
                        cx="80"
                        cy="80"
                        r={donutRadius}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="20"
                        strokeDasharray={seg.dashArray}
                        strokeDashoffset={seg.dashOffset}
                      />
                    ))}
                  </g>
                  <text
                    x="80"
                    y="75"
                    textAnchor="middle"
                    className="fill-slate-400 text-[10px]"
                  >
                    SECTORS
                  </text>
                  <text
                    x="80"
                    y="95"
                    textAnchor="middle"
                    className="fill-white text-[18px] font-bold font-mono-num"
                  >
                    {industrySlices.length}
                  </text>
                </svg>
              </div>

              <div className="sm:col-span-7 space-y-2.5">
                {industrySlices.slice(0, 6).map((slice) => (
                  <div
                    key={slice.industryId}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: slice.color }}
                        aria-hidden="true"
                      />
                      <span className="text-slate-200 truncate">{slice.industryName}</span>
                    </span>
                    <span className="font-mono-num text-slate-300 shrink-0">
                      {slice.sharePct.toFixed(1)}% · {formatRate(slice.incomePerSec)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Cash Flow Waterfall */}
        <section
          data-testid="analytics-waterfall-chart"
          className="lg:col-span-6 rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 flex flex-col justify-between gap-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Cash Flow Waterfall
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Per-second reconciliation from gross output to net profit
              </p>
            </div>
            <span className="font-mono-num text-xs text-blue-400">
              Gross Margin {efficiency.grossMarginPct.toFixed(1)}%
            </span>
          </div>

          <div className="space-y-3.5">
            {waterfall.map((item) => (
              <div key={item.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-medium">{item.label}</span>
                  <span
                    className={`font-mono-num font-semibold ${
                      item.kind === 'outflow'
                        ? item.amountPerSec < 0
                          ? 'text-rose-400'
                          : 'text-slate-400'
                        : item.id === 'net'
                          ? item.amountPerSec >= 0
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                          : 'text-sky-300'
                    }`}
                  >
                    {item.amountPerSec < 0
                      ? `-${formatRate(Math.abs(item.amountPerSec))}`
                      : formatRate(item.amountPerSec)}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-slate-800/90 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.max(item.amountPerSec !== 0 ? 2 : 0, item.pctOfGross))}%`,
                      backgroundColor: item.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Historical Net Worth & Cash Flow Trajectory */}
      <section
        data-testid="analytics-history-chart"
        className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Net Worth &amp; Cash Flow Trajectory
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Live historical ledger across the last {state.finance.history.length} recorded empire snapshots
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs font-mono-num">
            <span className="inline-flex items-center gap-1.5 text-amber-300">
              <span className="w-2.5 h-0.5 bg-amber-400 inline-block" aria-hidden="true" />
              <span>Peak Worth: {formatCurrency(historySeries.peakNetWorth)}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-blue-300">
              <span className="w-2.5 h-0.5 bg-blue-400 inline-block" aria-hidden="true" />
              <span>Peak Flow: {formatRate(historySeries.peakNetFlow)}</span>
            </span>
            <span
              className={
                historySeries.netWorthDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }
            >
              Run Growth: {historySeries.netWorthDelta >= 0 ? '+' : ''}
              {formatCurrency(historySeries.netWorthDelta)}
            </span>
          </div>
        </div>

        {historySeries.points.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            Financial snapshots record automatically every few seconds as your empire operates.
          </div>
        ) : (
          <div className="w-full overflow-hidden rounded-lg border border-slate-800/80 bg-[#0A1222] p-3">
            <svg
              viewBox="0 0 640 170"
              className="w-full h-40 sm:h-44 select-none"
              role="img"
              aria-label="Empire Net Worth and Net Cash Flow historical trajectory chart"
            >
              <defs>
                <linearGradient id="netWorthAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#FBBF24" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              <line x1="8" y1="45" x2="632" y2="45" stroke="#1E293B" strokeDasharray="3 4" />
              <line x1="8" y1="90" x2="632" y2="90" stroke="#1E293B" strokeDasharray="3 4" />
              <line x1="8" y1="135" x2="632" y2="135" stroke="#1E293B" strokeDasharray="3 4" />
              <polygon points={historySeries.netWorthArea} fill="url(#netWorthAreaGrad)" />
              <polyline
                fill="none"
                stroke="#60A5FA"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="5 3"
                points={historySeries.netFlowPolyline}
              />
              <polyline
                fill="none"
                stroke="#FBBF24"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={historySeries.netWorthPolyline}
              />
            </svg>
          </div>
        )}
      </section>

      {/* Structured 3-Section Operational Tables (replaces 32-box clutter) */}
      <section
        data-testid="stats-grid"
        className="grid grid-cols-1 lg:grid-cols-3 gap-6"
      >
        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 space-y-3">
          <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-300">
            Balance Sheet & Earnings
          </h2>
          <dl className="divide-y divide-slate-800/80 text-xs">
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-400">Liquid Cash</dt>
              <dd className="font-mono-num font-semibold text-emerald-400">{formatCurrency(state.cash)}</dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-400">Treasury Bank Balance</dt>
              <dd className="font-mono-num font-semibold text-blue-400">{formatCurrency(state.finance.bankBalance)}</dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-400">Outstanding Liabilities</dt>
              <dd className={`font-mono-num font-semibold ${totalLiabilities > 0 ? 'text-rose-400' : 'text-slate-200'}`}>
                {formatCurrency(totalLiabilities)}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-400">Run Earnings</dt>
              <dd className="font-mono-num font-semibold text-white">{formatCurrency(state.runEarnings)}</dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-400">Lifetime Earnings</dt>
              <dd className="font-mono-num font-semibold text-amber-400">{formatCurrency(state.lifetimeEarnings)}</dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-400">Economic Phase</dt>
              <dd className="font-mono-num font-semibold text-blue-300">{state.finance.macro.phase}</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 space-y-3">
          <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-300">
            Operations & Global Footprint
          </h2>
          <dl className="divide-y divide-slate-800/80 text-xs">
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-400">Business Units Owned</dt>
              <dd className="font-mono-num font-semibold text-white">{totalUnits.toLocaleString()}</dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-400">Businesses Active</dt>
              <dd className="font-mono-num font-semibold text-white">{activeBusinesses.length} / {ALL_BUSINESSES.length}</dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-400">Managers & Upgrades</dt>
              <dd className="font-mono-num font-semibold text-slate-200">
                {hiredManagers}/{ORIGINAL_MANAGERS.length} Mgr · {boughtUpgrades}/{ORIGINAL_UPGRADES.length} Upg
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-400">Workforce Headcount</dt>
              <dd className="font-mono-num font-semibold text-blue-400">
                {hrMods.headcount} / {MAX_EMPLOYEES} ({hrMods.headcount === 0 ? '—' : `${hrMods.averageMorale.toFixed(0)}% morale`})
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-400">Markets & Branches</dt>
              <dd className="font-mono-num font-semibold text-white">
                {globalSummary.unlockedMarketsCount}/{COUNTRY_MARKETS.length} Mkts · {globalSummary.totalBranchesCount} Br
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-400">Global Branch Profit</dt>
              <dd className={`font-mono-num font-semibold ${globalSummary.branchNetProfitPerSec >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {formatRate(globalSummary.branchNetProfitPerSec)}
              </dd>
            </div>
          </dl>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 space-y-3">
          <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-300">
            R&D, Rivalry & Progression
          </h2>
          <dl className="divide-y divide-slate-800/80 text-xs">
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-400">Corporate Rank</dt>
              <dd className="font-mono-num font-semibold text-blue-400">
                Rank {rankSummary.currentRank.rank} · {rankSummary.currentRank.title}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-400">Corporate XP</dt>
              <dd className="font-mono-num font-semibold text-amber-400">
                {Math.floor(rankSummary.xp).toLocaleString()} XP
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-400">Research Progress</dt>
              <dd className="font-mono-num font-semibold text-emerald-400">
                {researchMods.unlockedCount}/{researchMods.totalNodes} ({state.research.researchPoints.toFixed(1)} RP)
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-400">Market Standing</dt>
              <dd className="font-mono-num font-semibold text-amber-300">
                #{marketCompetition.playerEntry.rank}/{marketCompetition.rankings.length} ({marketCompetition.playerEntry.marketSharePct.toFixed(1)}%)
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-400">Prestige & Click Power</dt>
              <dd className="font-mono-num font-semibold text-amber-400">
                {state.prestigePoints} pts ({prestigeMult.toFixed(2)}x) · {formatCurrency(clickValue)}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-400">Offline Efficiency</dt>
              <dd className="font-mono-num font-semibold text-blue-400">
                {Math.round(offlineEff * 100)}% ({state.totalClicks.toLocaleString()} clicks)
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Top Revenue Contributors */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-white">
            Top Revenue Contributors
          </h2>
          <span className="font-mono-num text-xs text-slate-400">
            Net Total: {formatRate(incomePerSec)}
          </span>
        </div>

        {sortedOwned.length === 0 ? (
          <p className="text-sm text-slate-400">
            Purchase at least one business to view live revenue share across your portfolio.
          </p>
        ) : (
          <div className="space-y-3">
            {sortedOwned.map(({ biz, owned, income }) => {
              const sharePct = preTaxProfit > 0 ? (income / preTaxProfit) * 100 : 0;
              const style = getIndustryVisualStyle(biz.industryId);
              return (
                <div key={biz.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 ${style.frameClass} ${style.iconClass}`}
                      >
                        <BusinessIcon iconKey={biz.iconKey} className="w-3.5 h-3.5" />
                      </span>
                      <span className="text-slate-200 font-medium truncate">
                        {biz.name}{' '}
                        <span className="text-slate-500">
                          ({owned} · {biz.industry})
                        </span>
                      </span>
                    </div>
                    <span className="font-mono-num text-slate-300 shrink-0">
                      {formatRate(income)} · {sharePct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${Math.min(100, sharePct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
});
