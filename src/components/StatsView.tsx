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
  calculateTotalGrossRevenuePerSec,
  calculateTotalLiabilities,
  calculateTotalOperatingCostPerSec,
  calculateTotalTaxPerSec,
  formatCurrency,
  formatDuration,
  formatRate,
  getPrestigeMultiplier,
} from '../game/formulas';
import { COUNTRY_MARKETS } from '../game/globalCatalog';
import { MAX_EMPLOYEES } from '../game/hrCatalog';
import type { GameState } from '../types/game';

interface StatsViewProps {
  state: GameState;
}

export function StatsView({ state }: StatsViewProps) {
  const grossRevenue = calculateTotalGrossRevenuePerSec(state);
  const operatingCosts = calculateTotalOperatingCostPerSec(state);
  const preTaxProfit = calculatePreTaxProfitPerSec(state);
  const hrMods = calculateHRModifiers(state);
  const taxPerSec = calculateTotalTaxPerSec(state);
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

  const totalUnits = Object.values(state.businesses).reduce(
    (sum, b) => sum + b.owned,
    0
  );
  const activeBusinesses = ALL_BUSINESSES.filter(
    (b) => (state.businesses[b.id]?.owned ?? 0) > 0
  );
  const hiredManagers = ORIGINAL_MANAGERS.filter((m) => state.managers[m.id]).length;
  const boughtUpgrades = ORIGINAL_UPGRADES.filter((u) => state.upgrades[u.id]).length;

  const metrics = [
    { label: 'Current Cash', value: formatCurrency(state.cash), accent: 'text-emerald-400' },
    { label: 'Treasury Bank Balance', value: formatCurrency(state.finance.bankBalance), accent: 'text-blue-400' },
    { label: 'Net Worth', value: formatCurrency(netWorth), accent: 'text-amber-400' },
    { label: 'Outstanding Liabilities', value: formatCurrency(totalLiabilities), accent: totalLiabilities > 0 ? 'text-rose-400' : 'text-white' },
    { label: 'Net Cash Flow / sec', value: formatRate(incomePerSec), accent: incomePerSec >= 0 ? 'text-emerald-400' : 'text-rose-400' },
    { label: 'Gross Revenue / sec', value: formatRate(grossRevenue), accent: 'text-white' },
    { label: 'Operating Costs / sec', value: `-${formatRate(operatingCosts)}`, accent: 'text-rose-400' },
    { label: 'HR Payroll / sec', value: `-${formatRate(hrMods.payrollPerSec)}`, accent: hrMods.payrollPerSec > 0 ? 'text-rose-400' : 'text-slate-300' },
    { label: 'Corporate Tax / sec', value: `-${formatRate(taxPerSec)}`, accent: 'text-amber-400' },
    { label: 'Markets Entered', value: `${globalSummary.unlockedMarketsCount} / ${COUNTRY_MARKETS.length}`, accent: 'text-blue-400' },
    { label: 'International Branches', value: `${globalSummary.totalBranchesCount}`, accent: 'text-white' },
    { label: 'Global Profit / sec', value: formatRate(globalSummary.branchNetProfitPerSec), accent: globalSummary.branchNetProfitPerSec >= 0 ? 'text-emerald-400' : 'text-rose-400' },
    { label: 'Workforce Headcount', value: `${hrMods.headcount} / ${MAX_EMPLOYEES}`, accent: 'text-blue-400' },
    { label: 'Avg. Team Morale', value: hrMods.headcount === 0 ? '—' : `${hrMods.averageMorale.toFixed(0)}%`, accent: 'text-amber-400' },
    { label: 'Economic Phase', value: state.finance.macro.phase, accent: 'text-blue-400' },
    { label: 'Click Value', value: formatCurrency(clickValue), accent: 'text-white' },
    { label: 'Run Earnings', value: formatCurrency(state.runEarnings), accent: 'text-white' },
    { label: 'Lifetime Earnings', value: formatCurrency(state.lifetimeEarnings), accent: 'text-amber-400' },
    { label: 'Total Manual Clicks', value: state.totalClicks.toLocaleString(), accent: 'text-white' },
    { label: 'Business Units Owned', value: totalUnits.toLocaleString(), accent: 'text-white' },
    { label: 'Businesses Active', value: `${activeBusinesses.length} / ${ALL_BUSINESSES.length}`, accent: 'text-white' },
    { label: 'Managers Hired', value: `${hiredManagers} / ${ORIGINAL_MANAGERS.length}`, accent: 'text-white' },
    { label: 'Global Upgrades', value: `${boughtUpgrades} / ${ORIGINAL_UPGRADES.length}`, accent: 'text-white' },
    { label: 'Corporate Rank', value: `Rank ${rankSummary.currentRank.rank} · ${rankSummary.currentRank.title}`, accent: 'text-blue-400' },
    { label: 'Total Corporate XP', value: `${Math.floor(rankSummary.xp).toLocaleString()} XP`, accent: 'text-amber-400' },
    { label: 'Research Points', value: `${state.research.researchPoints.toFixed(1)} RP (+${researchMods.rpPerSec.toFixed(2)}/s)`, accent: 'text-blue-400' },
    { label: 'Technologies Researched', value: `${researchMods.unlockedCount} / ${researchMods.totalNodes}`, accent: 'text-emerald-400' },
    { label: 'Market Standings', value: `#${marketCompetition.playerEntry.rank} / ${marketCompetition.rankings.length} (${marketCompetition.playerEntry.marketSharePct.toFixed(1)}%)`, accent: 'text-amber-400' },
    { label: 'AI Difficulty', value: marketCompetition.difficultyConfig.name, accent: 'text-blue-400' },
    { label: 'Prestige Points', value: `${state.prestigePoints} (${prestigeMult.toFixed(2)}x)`, accent: 'text-amber-400' },
    { label: 'Offline Efficiency', value: `${Math.round(offlineEff * 100)}%`, accent: 'text-blue-400' },
    { label: 'Time Played', value: formatDuration(state.playTimeSeconds), accent: 'text-white' },
  ];

  const sortedOwned = [...activeBusinesses]
    .map((biz) => ({
      biz,
      owned: state.businesses[biz.id]?.owned ?? 0,
      income: calculateBusinessIncomePerSec(biz, state),
    }))
    .sort((a, b) => b.income - a.income)
    .slice(0, 12);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Statistics</h1>
        <p className="text-sm text-slate-400 mt-0.5">
          Live financial and operational metrics calculated directly from your empire state
        </p>
      </div>

      <section
        data-testid="stats-grid"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
      >
        {metrics.map((m) => (
          <div
            key={m.label}
            className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4 space-y-1"
          >
            <p className="text-xs text-slate-400">{m.label}</p>
            <p className={`font-mono-num text-xl font-bold ${m.accent}`}>{m.value}</p>
          </div>
        ))}
      </section>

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
              return (
                <div key={biz.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-200 font-medium">
                      {biz.name}{' '}
                      <span className="text-slate-500">
                        ({owned} · {biz.industry})
                      </span>
                    </span>
                    <span className="font-mono-num text-slate-300">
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
}
