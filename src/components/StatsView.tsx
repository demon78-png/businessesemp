import React, { useId, useMemo } from 'react';
import {
  Activity,
  BarChart3,
  Building2,
  Percent,
  Wallet,
} from 'lucide-react';
import {
  buildHistoryChartSeries,
  calculateBusinessIncomeDistribution,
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
import { BusinessIncomeDistributionCard } from './stats/BusinessIncomeDistributionCard';
import {
  EmptyState,
  MetricCard,
  NumberDisplay,
  PageHeader,
  SectionCard,
  StatusBadge,
} from './ui';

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

function formatClockLabel(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

export const StatsView = React.memo(function StatsView({ state }: StatsViewProps) {
  const gradId = useId();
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
  const businessDistribution = useMemo(
    () => calculateBusinessIncomeDistribution(state),
    [state]
  );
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

  const businessRows = activeBusinesses.map((biz) => ({
    biz,
    owned: state.businesses[biz.id]?.owned ?? 0,
    income: calculateBusinessIncomePerSec(biz, state),
  }));

  // Compute revenue share strictly against positive domestic business income so percentages stay 0-100%
  const totalDomesticBizIncome = businessRows.reduce(
    (sum, row) => sum + Math.max(0, row.income),
    0
  );

  const sortedOwned = [...businessRows]
    .sort((a, b) => b.income - a.income)
    .slice(0, 10);

  const donutRadius = 56;
  const donutSegments = buildDonutArcs(industrySlices, donutRadius);

  const firstTimestamp =
    historySeries.points.length > 0 ? formatClockLabel(historySeries.points[0].timestamp) : '';
  const latestTimestamp =
    historySeries.points.length > 0
      ? formatClockLabel(historySeries.points[historySeries.points.length - 1].timestamp)
      : '';

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Header */}
      <PageHeader
        title="Executive Analytics"
        subtitle="Portfolio revenue mix, cash-flow margins, and operational efficiency across your empire."
        actions={
          <StatusBadge
            label={`Run Playtime: ${formatDuration(state.playTimeSeconds)}`}
            tone="neutral"
          />
        }
      />

      {/* Top 4 Executive Summary Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <MetricCard
          label="Net Worth"
          tone="gold"
          icon={<Wallet className="w-4 h-4" />}
          value={<NumberDisplay value={netWorth} inspectable />}
        />
        <MetricCard
          label="Net Cash Flow"
          tone={incomePerSec >= 0 ? 'positive' : 'negative'}
          icon={<Activity className="w-4 h-4" />}
          value={<NumberDisplay value={incomePerSec} kind="rate" inspectable />}
        />
        <MetricCard
          label="Net Profit Margin"
          tone="blue"
          icon={<Percent className="w-4 h-4" />}
          value={`${efficiency.netMarginPct.toFixed(1)}%`}
        />
        <MetricCard
          label="Industries Active"
          tone="neutral"
          icon={<Building2 className="w-4 h-4" />}
          value={`${efficiency.activeIndustriesCount} / ${efficiency.totalIndustriesCount}`}
        />
      </section>

      {/* Primary Visual Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Industry Revenue Breakdown Donut */}
        <SectionCard
          testId="analytics-industry-chart"
          title="Revenue by Industry"
          description="Share of active business net profit across sectors"
          action={
            <span className="font-mono-num text-xs text-[var(--text-secondary)]">
              {activeBusinesses.length} Active Lines
            </span>
          }
          className="lg:col-span-6 flex flex-col justify-between"
        >
          {industrySlices.length === 0 ? (
            <EmptyState
              icon={<BarChart3 className="w-5 h-5" />}
              title="No Active Revenue Lines"
              description="Acquire your first business unit to chart industry diversification."
            />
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
                    className="fill-[var(--text-secondary)] text-[10px]"
                  >
                    SECTORS
                  </text>
                  <text
                    x="80"
                    y="95"
                    textAnchor="middle"
                    className="fill-[var(--text-primary)] text-[18px] font-bold font-mono-num"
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
                      <span className="text-[var(--text-primary)] truncate">
                        {slice.industryName}
                      </span>
                    </span>
                    <span className="font-mono-num text-[var(--text-secondary)] shrink-0">
                      {slice.sharePct.toFixed(1)}% · {formatRate(slice.incomePerSec)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </SectionCard>

        {/* Cash Flow Waterfall */}
        <SectionCard
          testId="analytics-waterfall-chart"
          title="Cash Flow Waterfall"
          description="Gross output to net profit per second"
          action={
            <StatusBadge
              label={`Gross Margin ${efficiency.grossMarginPct.toFixed(1)}%`}
              tone="info"
            />
          }
          className="lg:col-span-6 flex flex-col justify-between"
          contentClassName="space-y-3.5"
        >
          {waterfall.map((item) => (
            <div key={item.id} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--text-secondary)] font-medium">{item.label}</span>
                <span
                  className={`font-mono-num font-semibold ${
                    item.kind === 'outflow'
                      ? item.amountPerSec < 0
                        ? 'text-[var(--status-negative)]'
                        : 'text-[var(--text-secondary)]'
                      : item.id === 'net'
                        ? item.amountPerSec >= 0
                          ? 'text-[var(--status-positive)]'
                          : 'text-[var(--status-negative)]'
                        : 'text-[var(--accent-blue)]'
                  }`}
                >
                  {item.amountPerSec < 0
                    ? `-${formatRate(Math.abs(item.amountPerSec))}`
                    : formatRate(item.amountPerSec)}
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-[var(--bg-secondary)] overflow-hidden">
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
        </SectionCard>
      </div>

      {/* Recharts Income Distribution Across All Owned Businesses */}
      <BusinessIncomeDistributionCard distribution={businessDistribution} />

      {/* Historical Net Worth & Cash Flow Trajectory */}
      <SectionCard
        testId="analytics-history-chart"
        title="Net Worth & Cash Flow Trajectory"
        description={`Live historical ledger across the last ${state.finance.history.length} recorded empire snapshots`}
        action={
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num">
            <span className="inline-flex items-center gap-1.5 text-[var(--accent-gold)]">
              <span className="w-2.5 h-0.5 bg-[var(--accent-gold)] inline-block" aria-hidden="true" />
              <span>Peak Worth: {formatCurrency(historySeries.peakNetWorth)}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[var(--accent-blue)]">
              <span className="w-2.5 h-0.5 bg-[var(--accent-blue)] inline-block" aria-hidden="true" />
              <span>Peak Flow: {formatRate(historySeries.peakNetFlow)}</span>
            </span>
            <span
              className={
                historySeries.netWorthDelta >= 0
                  ? 'text-[var(--status-positive)]'
                  : 'text-[var(--status-negative)]'
              }
            >
              Run Growth: {historySeries.netWorthDelta >= 0 ? '+' : ''}
              {formatCurrency(historySeries.netWorthDelta)}
            </span>
          </div>
        }
      >
        {historySeries.points.length === 0 ? (
          <EmptyState
            icon={<Activity className="w-5 h-5" />}
            title="Awaiting First Snapshots"
            description="Financial snapshots record automatically every few seconds as your empire operates."
          />
        ) : (
          <div className="space-y-2">
            <div className="w-full overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3">
              <div className="flex items-center justify-between text-[11px] font-mono-num text-[var(--text-secondary)] mb-1">
                <span>Start: {formatCurrency(historySeries.startNetWorth)}</span>
                <span>Latest: {formatCurrency(historySeries.latestNetWorth)}</span>
              </div>
              <svg
                viewBox="0 0 640 170"
                className="w-full h-40 sm:h-44 select-none"
                role="img"
                aria-label="Empire Net Worth and Net Cash Flow historical trajectory chart"
              >
                <defs>
                  <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#D6AD55" stopOpacity="0.34" />
                    <stop offset="100%" stopColor="#D6AD55" stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                <line x1="8" y1="45" x2="632" y2="45" stroke="#26374D" strokeDasharray="3 4" />
                <line x1="8" y1="90" x2="632" y2="90" stroke="#26374D" strokeDasharray="3 4" />
                <line x1="8" y1="135" x2="632" y2="135" stroke="#26374D" strokeDasharray="3 4" />
                <polygon points={historySeries.netWorthArea} fill={`url(#${gradId})`} />
                <polyline
                  fill="none"
                  stroke="#38A9F4"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="5 3"
                  points={historySeries.netFlowPolyline}
                />
                <polyline
                  fill="none"
                  stroke="#D6AD55"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={historySeries.netWorthPolyline}
                />
              </svg>
              <div className="flex items-center justify-between text-[11px] font-mono-num text-[var(--text-secondary)] mt-1">
                <span>{firstTimestamp || 'Start'}</span>
                <span>{latestTimestamp || 'Now'}</span>
              </div>
            </div>
          </div>
        )}
      </SectionCard>

      {/* Structured 3-Section Operational Tables */}
      <section
        data-testid="stats-grid"
        className="grid grid-cols-1 lg:grid-cols-3 gap-6"
      >
        <SectionCard
          title="Balance Sheet & Earnings"
          contentClassName="divide-y divide-[var(--border-subtle)] text-xs"
        >
          <dl className="divide-y divide-[var(--border-subtle)]">
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-[var(--text-secondary)]">Liquid Cash</dt>
              <dd className="font-mono-num font-semibold text-[var(--status-positive)]">
                <NumberDisplay value={state.cash} inspectable />
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-[var(--text-secondary)]">Treasury Bank Balance</dt>
              <dd className="font-mono-num font-semibold text-[var(--accent-blue)]">
                <NumberDisplay value={state.finance.bankBalance} inspectable />
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-[var(--text-secondary)]">Outstanding Liabilities</dt>
              <dd
                className={`font-mono-num font-semibold ${
                  totalLiabilities > 0 ? 'text-[var(--status-negative)]' : 'text-[var(--text-primary)]'
                }`}
              >
                <NumberDisplay value={totalLiabilities} inspectable />
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-[var(--text-secondary)]">Run Earnings</dt>
              <dd className="font-mono-num font-semibold text-[var(--text-primary)]">
                <NumberDisplay value={state.runEarnings} inspectable />
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-[var(--text-secondary)]">Lifetime Earnings</dt>
              <dd className="font-mono-num font-semibold text-[var(--accent-gold)]">
                <NumberDisplay value={state.lifetimeEarnings} inspectable />
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-[var(--text-secondary)]">Economic Phase</dt>
              <dd className="font-mono-num font-semibold text-[var(--accent-blue)]">
                {state.finance.macro.phase}
              </dd>
            </div>
          </dl>
        </SectionCard>

        <SectionCard title="Operations & Global Footprint">
          <dl className="divide-y divide-[var(--border-subtle)] text-xs">
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-[var(--text-secondary)]">Business Units Owned</dt>
              <dd className="font-mono-num font-semibold text-[var(--text-primary)]">
                {totalUnits.toLocaleString()}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-[var(--text-secondary)]">Businesses Active</dt>
              <dd className="font-mono-num font-semibold text-[var(--text-primary)]">
                {activeBusinesses.length} / {ALL_BUSINESSES.length}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-[var(--text-secondary)]">Managers &amp; Upgrades</dt>
              <dd className="font-mono-num font-semibold text-[var(--text-primary)]">
                {hiredManagers}/{ORIGINAL_MANAGERS.length} Mgr · {boughtUpgrades}/{ORIGINAL_UPGRADES.length} Upg
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-[var(--text-secondary)]">Workforce Headcount</dt>
              <dd className="font-mono-num font-semibold text-[var(--accent-blue)]">
                {hrMods.headcount} / {MAX_EMPLOYEES} ({hrMods.headcount === 0 ? '—' : `${hrMods.averageMorale.toFixed(0)}% morale`})
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-[var(--text-secondary)]">Markets &amp; Branches</dt>
              <dd className="font-mono-num font-semibold text-[var(--text-primary)]">
                {globalSummary.unlockedMarketsCount}/{COUNTRY_MARKETS.length} Mkts · {globalSummary.totalBranchesCount} Br
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-[var(--text-secondary)]">Global Branch Profit</dt>
              <dd
                className={`font-mono-num font-semibold ${
                  globalSummary.branchNetProfitPerSec >= 0
                    ? 'text-[var(--status-positive)]'
                    : 'text-[var(--status-negative)]'
                }`}
              >
                {formatRate(globalSummary.branchNetProfitPerSec)}
              </dd>
            </div>
          </dl>
        </SectionCard>

        <SectionCard title="R&D, Rivalry & Progression">
          <dl className="divide-y divide-[var(--border-subtle)] text-xs">
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-[var(--text-secondary)]">Corporate Rank</dt>
              <dd className="font-mono-num font-semibold text-[var(--accent-blue)]">
                Rank {rankSummary.currentRank.rank} · {rankSummary.currentRank.title}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-[var(--text-secondary)]">Corporate XP</dt>
              <dd className="font-mono-num font-semibold text-[var(--accent-gold)]">
                {Math.floor(rankSummary.xp).toLocaleString()} XP
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-[var(--text-secondary)]">Research Progress</dt>
              <dd className="font-mono-num font-semibold text-[var(--status-positive)]">
                {researchMods.unlockedCount}/{researchMods.totalNodes} ({state.research.researchPoints.toFixed(1)} RP)
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-[var(--text-secondary)]">Market Standing</dt>
              <dd className="font-mono-num font-semibold text-[var(--accent-gold)]">
                #{marketCompetition.playerEntry.rank}/{marketCompetition.rankings.length} ({marketCompetition.playerEntry.marketSharePct.toFixed(1)}%)
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-[var(--text-secondary)]">Prestige &amp; Click Power</dt>
              <dd className="font-mono-num font-semibold text-[var(--accent-gold)]">
                {state.prestigePoints} pts ({prestigeMult.toFixed(2)}x) · {formatCurrency(clickValue)}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-[var(--text-secondary)]">Offline Efficiency</dt>
              <dd className="font-mono-num font-semibold text-[var(--accent-blue)]">
                {Math.round(offlineEff * 100)}% ({state.totalClicks.toLocaleString()} clicks)
              </dd>
            </div>
          </dl>
        </SectionCard>
      </section>

      {/* Top Revenue Contributors */}
      <SectionCard
        title="Top Revenue Contributors"
        description="Share of domestic business operating profit (0% to 100%)"
        action={
          <span className="font-mono-num text-xs text-[var(--text-secondary)]">
            Empire Net Total: {formatRate(incomePerSec)}
          </span>
        }
      >
        {sortedOwned.length === 0 ? (
          <EmptyState
            icon={<Building2 className="w-5 h-5" />}
            title="No Businesses Owned Yet"
            description="Purchase at least one business to view live revenue share across your portfolio."
          />
        ) : (
          <div className="space-y-3">
            {sortedOwned.map(({ biz, owned, income }) => {
              const sharePct =
                totalDomesticBizIncome > 0
                  ? Math.max(0, Math.min(100, (Math.max(0, income) / totalDomesticBizIncome) * 100))
                  : 0;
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
                      <span className="text-[var(--text-primary)] font-medium truncate">
                        {biz.name}{' '}
                        <span className="text-[var(--text-secondary)]">
                          ({owned} · {biz.industry})
                        </span>
                      </span>
                    </div>
                    <span className="font-mono-num text-[var(--text-primary)] shrink-0">
                      {formatRate(income)} · {sharePct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[var(--bg-secondary)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--status-positive)] transition-all duration-300"
                      style={{ width: `${sharePct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>
    </div>
  );
});
