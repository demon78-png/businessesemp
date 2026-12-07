import { ORIGINAL_BUSINESSES, ORIGINAL_MANAGERS, ORIGINAL_UPGRADES, PRESTIGE_THRESHOLD } from '../../game/catalog';
import {
  calculateBusinessAssetsValue,
  calculateClaimablePrestigePoints,
  calculateClickValue,
  calculateGlobalExpansionSummary,
  calculateHRModifiers,
  calculateInvestmentPortfolioValue,
  calculateMarketCompetitionSummary,
  calculateNetCashFlowPerSec,
  calculateNetWorth,
  calculateRankSummary,
  calculateResearchModifiers,
  calculateTotalAssets,
  calculateTotalGrossRevenuePerSec,
  calculateTotalLiabilities,
  calculateTotalOperatingCostPerSec,
  calculateTotalTaxPerSec,
  evaluateAchievementProgress,
  evaluateObjectiveProgress,
  getPrestigeMultiplier,
} from '../../game/formulas';
import {
  ACHIEVEMENTS,
  CAREER_MISSIONS,
  DAILY_OBJECTIVES,
  WEEKLY_OBJECTIVES,
} from '../../game/progressionCatalog';
import type { GameState } from '../../types/game';

export interface DashboardSummary {
  netWorth: number;
  totalAssets: number;
  totalLiabilities: number;
  cash: number;
  bankBalance: number;
  investmentsValue: number;
  grossRevenuePerSec: number;
  totalExpensesPerSec: number;
  netProfitPerSec: number;
  clickValue: number;
  rank: number;
  rankTitle: string;
  rankProgressPct: number;
  xp: number;
  prestigePoints: number;
  prestigeMultiplier: number;
  claimablePrestige: number;
  prestigeProgressPct: number;
  ownedUnitsCount: number;
  distinctBusinessesOwned: number;
  businessAssetsValue: number;
  unlockedMarketsCount: number;
  activeBranchesCount: number;
  hrHeadcount: number;
  executiveCount: number;
  averageMorale: number;
  hrRevenueMultiplier: number;
  hiredManagersCount: number;
  totalOriginalManagers: number;
  competitionRank: number;
  competitionTotalEntries: number;
  marketSharePct: number;
  macroPhase: string;
  researchPoints: number;
  unlockedResearchCount: number;
  totalResearchNodes: number;
  affordableUpgradesCount: number;
  claimableRewardsCount: number;
  overdueLoansCount: number;
}

export function computeDashboardSummary(state: GameState): DashboardSummary {
  const rankSummary = calculateRankSummary(state);
  const hrMods = calculateHRModifiers(state);
  const researchMods = calculateResearchModifiers(state);
  const globalSummary = calculateGlobalExpansionSummary(state);
  const compSummary = calculateMarketCompetitionSummary(state);

  const grossRevenuePerSec = calculateTotalGrossRevenuePerSec(state);
  const businessOperatingCosts = calculateTotalOperatingCostPerSec(state);
  const branchOperatingCosts = globalSummary.branchOperatingCostPerSec;
  const taxPerSec = calculateTotalTaxPerSec(state);
  const totalExpensesPerSec =
    businessOperatingCosts + branchOperatingCosts + hrMods.payrollPerSec + taxPerSec;
  const netProfitPerSec = calculateNetCashFlowPerSec(state);

  const ownedBusinesses = Object.values(state.businesses);
  const ownedUnitsCount = ownedBusinesses.reduce((sum, b) => sum + b.owned, 0);
  const distinctBusinessesOwned = ownedBusinesses.filter((b) => b.owned > 0).length;
  const hiredManagersCount = Object.values(state.managers).filter(Boolean).length;

  let affordableUpgradesCount = 0;
  for (const upg of ORIGINAL_UPGRADES) {
    if (state.upgrades[upg.id]) continue;
    const reqMet = upg.requiredBusinessId
      ? (state.businesses[upg.requiredBusinessId]?.owned ?? 0) >=
        (upg.requiredBusinessOwned ?? 1)
      : true;
    if (reqMet && state.cash + 1e-6 >= upg.cost) {
      affordableUpgradesCount += 1;
    }
  }

  let claimableRewardsCount = 0;
  for (const ach of ACHIEVEMENTS) {
    const ev = evaluateAchievementProgress(ach, state);
    if (ev.completed && !ev.claimed) claimableRewardsCount += 1;
  }
  for (const obj of [...CAREER_MISSIONS, ...DAILY_OBJECTIVES, ...WEEKLY_OBJECTIVES]) {
    const ev = evaluateObjectiveProgress(obj, state);
    if (ev.completed && !ev.claimed) claimableRewardsCount += 1;
  }

  const overdueLoansCount = (state.finance?.loans ?? []).filter(
    (l) => l.missedPayments > 0
  ).length;

  return {
    netWorth: calculateNetWorth(state),
    totalAssets: calculateTotalAssets(state),
    totalLiabilities: calculateTotalLiabilities(state),
    cash: state.cash,
    bankBalance: state.finance?.bankBalance ?? 0,
    investmentsValue: calculateInvestmentPortfolioValue(state),
    grossRevenuePerSec,
    totalExpensesPerSec,
    netProfitPerSec,
    clickValue: calculateClickValue(state),
    rank: rankSummary.currentRank.rank,
    rankTitle: rankSummary.currentRank.title,
    rankProgressPct: rankSummary.progressPct,
    xp: rankSummary.xp,
    prestigePoints: state.prestigePoints,
    prestigeMultiplier: getPrestigeMultiplier(state.prestigePoints),
    claimablePrestige: calculateClaimablePrestigePoints(state.runEarnings),
    prestigeProgressPct: Math.min(100, (state.runEarnings / PRESTIGE_THRESHOLD) * 100),
    ownedUnitsCount,
    distinctBusinessesOwned,
    businessAssetsValue: calculateBusinessAssetsValue(state),
    unlockedMarketsCount: globalSummary.unlockedMarketsCount,
    activeBranchesCount: globalSummary.totalBranchesCount,
    hrHeadcount: hrMods.headcount,
    executiveCount: hrMods.executiveCount,
    averageMorale: hrMods.averageMorale,
    hrRevenueMultiplier: hrMods.globalRevenueMultiplier,
    hiredManagersCount,
    totalOriginalManagers: ORIGINAL_MANAGERS.length,
    competitionRank: compSummary.playerEntry.rank,
    competitionTotalEntries: compSummary.rankings.length,
    marketSharePct: compSummary.playerEntry.marketSharePct,
    macroPhase: state.finance?.macro?.phase ?? 'Recovery',
    researchPoints: state.research?.researchPoints ?? 0,
    unlockedResearchCount: researchMods.unlockedCount,
    totalResearchNodes: researchMods.totalNodes,
    affordableUpgradesCount,
    claimableRewardsCount,
    overdueLoansCount,
  };
}

export const STARTER_OPERATIONS = ORIGINAL_BUSINESSES.slice(0, 4);
