import {
  ALL_BUSINESSES,
  BASE_OFFLINE_EFFICIENCY,
  BUSINESS_SALE_REFUND_RATE,
  MAX_MANAGER_OFFLINE_BONUS,
  MAX_OFFLINE_SECONDS,
  MIN_OFFLINE_SECONDS,
  ORIGINAL_MANAGERS,
  ORIGINAL_UPGRADES,
  PRESTIGE_BONUS_PER_POINT,
  PRESTIGE_THRESHOLD,
  getManagerForBusiness,
} from './catalog';
import {
  CORPORATE_TAX_RATE,
  INVESTMENT_INSTRUMENTS,
  SMALL_BUSINESS_TAX_FREE_PROFIT_PER_SEC,
} from './financeCatalog';
import {
  BRANCH_SALE_REFUND_RATE,
  COUNTRY_MARKETS,
  getMarketById,
} from './globalCatalog';
import { COMPENSATION_POLICIES } from './hrCatalog';
import {
  COMPETITOR_PROFILES,
  PRICING_STANCE_CONFIG,
  STRATEGIC_MA_TARGETS,
  getCompetitorDifficultyConfig,
  getCompetitorProfileById,
  getStrategicMaTargetById,
} from './competitorCatalog';
import {
  LEGACY_SEAL_BONUS_PCT,
  MASTERY_TIERS,
  getMasteryTierById,
} from './masteryCatalog';
import { getNextRankForXp, getRankForXp } from './progressionCatalog';
import { BASE_RP_PER_SEC, RESEARCH_NODES } from './researchCatalog';
import type {
  AchievementDefinition,
  BusinessDefinition,
  BusinessFinancialReport,
  CompetitorDifficultyConfig,
  CompetitorRankingEntry,
  CompetitorState,
  CountryMarketDefinition,
  DepartmentId,
  EmployeeRecord,
  EmpireMasterySummary,
  ExecutiveRoleCode,
  GameState,
  GlobalExpansionSummary,
  HRModifiersSummary,
  MarketBranchRecord,
  MarketFinancialSummary,
  MasteryRequirementCheck,
  MasteryTierEvaluation,
  ObjectiveDefinition,
  OfflineEarningsSummary,
  PlayerRankDefinition,
  PricingStance,
  ResearchModifiersSummary,
  ResearchNodeDefinition,
} from '../types/game';
import type { EmpireSyncSnapshot } from '../types/multiplayer';

/**
 * Computes exact cost for purchasing `quantity` units starting from `owned` units.
 */
export function calculateBulkCost(
  baseCost: number,
  growthRate: number,
  owned: number,
  quantity: number
): number {
  if (!Number.isFinite(baseCost) || !Number.isFinite(growthRate) || quantity <= 0) {
    return 0;
  }
  const safeOwned = Math.max(0, Math.floor(owned));
  const safeQty = Math.floor(quantity);
  if (safeQty === 1) {
    return Math.round(baseCost * Math.pow(growthRate, safeOwned) * 100) / 100;
  }
  if (Math.abs(growthRate - 1) < 1e-9) {
    return Math.round(baseCost * safeQty * 100) / 100;
  }
  const firstUnitCost = baseCost * Math.pow(growthRate, safeOwned);
  const total = firstUnitCost * ((Math.pow(growthRate, safeQty) - 1) / (growthRate - 1));
  return Math.round(total * 100) / 100;
}

/**
 * Computes the maximum integer quantity affordable given current cash (capped at 1000 per buy).
 */
export function calculateMaxAffordableQuantity(
  baseCost: number,
  growthRate: number,
  owned: number,
  cash: number,
  maxCap: number = 1000
): number {
  if (!Number.isFinite(cash) || cash <= 0 || !Number.isFinite(baseCost) || baseCost <= 0) {
    return 0;
  }
  let low = 0;
  let high = maxCap;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    const cost = calculateBulkCost(baseCost, growthRate, owned, mid);
    if (cost <= cash + 1e-6 && Number.isFinite(cost)) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  return low;
}

export function calculateSellRefund(
  baseCost: number,
  growthRate: number,
  owned: number,
  sellQuantity: number
): number {
  if (sellQuantity <= 0 || owned <= 0 || sellQuantity > owned) {
    return 0;
  }
  const remaining = owned - sellQuantity;
  const originalCostSlice = calculateBulkCost(baseCost, growthRate, remaining, sellQuantity);
  return Math.round(originalCostSlice * BUSINESS_SALE_REFUND_RATE * 100) / 100;
}

export function calculateBusinessLevelCost(business: BusinessDefinition, currentLevel: number): number {
  const safeLevel = Math.max(1, Math.floor(currentLevel));
  return Math.round(business.baseCost * 12 * Math.pow(1.45, safeLevel - 1) * 100) / 100;
}

export function calculateBusinessExpansionCost(
  business: BusinessDefinition,
  currentExpansion: number
): number {
  const safeExp = Math.max(0, Math.floor(currentExpansion));
  return Math.round(business.baseCost * 25 * Math.pow(1.8, safeExp) * 100) / 100;
}

export function calculateStaffAssignCost(
  business: BusinessDefinition,
  currentStaff: number
): number {
  const safeStaff = Math.max(0, Math.floor(currentStaff));
  return Math.round(business.baseCost * 5 * Math.pow(1.25, safeStaff) * 100) / 100;
}

export function isBusinessUnlocked(business: BusinessDefinition, state: GameState): boolean {
  const owned = state.businesses[business.id]?.owned ?? 0;
  if (owned > 0) return true;

  const req = business.unlockRequirements;
  if (state.lifetimeEarnings + 1e-6 < req.minLifetimeEarnings) {
    return false;
  }
  if (req.requiredBusinessId) {
    const reqOwned = state.businesses[req.requiredBusinessId]?.owned ?? 0;
    if (reqOwned < (req.requiredBusinessOwned ?? 1)) {
      return false;
    }
  }
  return true;
}

export function getPrestigeMultiplier(prestigePoints: number): number {
  const safePoints =
    Number.isFinite(prestigePoints) && prestigePoints > 0 ? Math.floor(prestigePoints) : 0;
  return 1 + safePoints * PRESTIGE_BONUS_PER_POINT;
}

export function calculateClaimablePrestigePoints(runEarnings: number): number {
  if (!Number.isFinite(runEarnings) || runEarnings < PRESTIGE_THRESHOLD) {
    return 0;
  }
  return Math.floor(Math.sqrt(runEarnings / PRESTIGE_THRESHOLD));
}

export function calculateNextPrestigeThreshold(currentClaimablePoints: number): number {
  const nextPoint = Math.max(1, Math.floor(currentClaimablePoints) + 1);
  return nextPoint * nextPoint * PRESTIGE_THRESHOLD;
}

export function calculateRankSummary(state: GameState): {
  currentRank: PlayerRankDefinition;
  nextRank: PlayerRankDefinition | null;
  xp: number;
  progressPct: number;
  incomeBonusMultiplier: number;
  rpPerSecBonus: number;
} {
  const xp = state.progression?.xp ?? 0;
  const currentRank = getRankForXp(xp);
  const nextRank = getNextRankForXp(xp);
  const progressPct = nextRank
    ? Math.max(
        0,
        Math.min(
          100,
          ((xp - currentRank.minXp) / Math.max(1, nextRank.minXp - currentRank.minXp)) * 100
        )
      )
    : 100;

  return {
    currentRank,
    nextRank,
    xp,
    progressPct,
    incomeBonusMultiplier: 1 + currentRank.incomeBonusPct / 100,
    rpPerSecBonus: currentRank.rpPerSecBonus,
  };
}

export function calculateResearchModifiers(state: GameState): ResearchModifiersSummary {
  const unlocked = state.research?.unlockedNodes ?? {};
  const rankSummary = calculateRankSummary(state);

  let unlockedCount = 0;
  let revenueMultiplier = 1;
  let operatingCostReduction = 0;
  let managerBonusMultiplier = 1;
  let offlineEfficiencyBonus = 0;
  let bankYieldMultiplier = 1;
  let taxRateReduction = 0;
  let borrowingLimitBonus = 0;
  let dividendYieldMultiplier = 1;
  let clickMultiplier = 1;
  let rpPerSecBonus = 0;
  let hrProductivityBonus = 0;
  let globalDemandBonus = 0;
  let globalCostReduction = 0;
  let globalTaxReduction = 0;
  let expansionCostDiscount = 0;

  for (const node of RESEARCH_NODES) {
    if (!unlocked[node.id]) continue;
    unlockedCount += 1;
    const fx = node.effects;
    if (fx.revenueMultiplier) revenueMultiplier *= fx.revenueMultiplier;
    if (fx.operatingCostReduction) operatingCostReduction += fx.operatingCostReduction;
    if (fx.managerBonusMultiplier) managerBonusMultiplier *= fx.managerBonusMultiplier;
    if (fx.offlineEfficiencyBonus) offlineEfficiencyBonus += fx.offlineEfficiencyBonus;
    if (fx.bankYieldMultiplier) bankYieldMultiplier *= fx.bankYieldMultiplier;
    if (fx.taxRateReduction) taxRateReduction += fx.taxRateReduction;
    if (fx.borrowingLimitBonus) borrowingLimitBonus += fx.borrowingLimitBonus;
    if (fx.dividendYieldMultiplier) dividendYieldMultiplier *= fx.dividendYieldMultiplier;
    if (fx.clickMultiplier) clickMultiplier *= fx.clickMultiplier;
    if (fx.rpPerSecBonus) rpPerSecBonus += fx.rpPerSecBonus;
    if (fx.hrProductivityBonus) hrProductivityBonus += fx.hrProductivityBonus;
    if (fx.globalDemandBonus) globalDemandBonus += fx.globalDemandBonus;
    if (fx.globalCostReduction) globalCostReduction += fx.globalCostReduction;
    if (fx.globalTaxReduction) globalTaxReduction += fx.globalTaxReduction;
    if (fx.expansionCostDiscount) expansionCostDiscount += fx.expansionCostDiscount;
  }

  let hrRpBonus = 0;
  for (const emp of state.hr?.employees ?? []) {
    const prod = calculateEmployeeProductivity(emp);
    if (emp.isExecutive && emp.executiveCode === 'CTO') {
      hrRpBonus += 0.6 * prod;
    } else if (emp.department === 'research') {
      hrRpBonus += 0.35 * prod;
    }
  }

  const rpPerSec =
    Math.round((BASE_RP_PER_SEC + rankSummary.rpPerSecBonus + rpPerSecBonus + hrRpBonus) * 100) /
    100;

  return {
    unlockedCount,
    totalNodes: RESEARCH_NODES.length,
    rpPerSec,
    revenueMultiplier,
    operatingCostReduction: Math.min(0.55, operatingCostReduction),
    managerBonusMultiplier,
    offlineEfficiencyBonus: Math.min(0.35, offlineEfficiencyBonus),
    bankYieldMultiplier,
    taxRateReduction: Math.min(0.3, taxRateReduction),
    borrowingLimitBonus,
    dividendYieldMultiplier,
    clickMultiplier,
    hrProductivityBonus,
    globalDemandBonus,
    globalCostReduction: Math.min(0.45, globalCostReduction),
    globalTaxReduction: Math.min(0.35, globalTaxReduction),
    expansionCostDiscount: Math.min(0.4, expansionCostDiscount),
  };
}

export function isResearchPrerequisitesMet(
  node: ResearchNodeDefinition,
  state: GameState
): boolean {
  const unlocked = state.research?.unlockedNodes ?? {};
  return node.prerequisiteIds.every((reqId) => Boolean(unlocked[reqId]));
}

export function evaluateAchievementProgress(
  achievement: AchievementDefinition,
  state: GameState
): { current: number; target: number; completed: boolean; claimed: boolean } {
  const claimed = Boolean(state.progression?.achievementsClaimed?.[achievement.id]);
  let current = 0;
  switch (achievement.metric) {
    case 'total_clicks':
      current = state.totalClicks;
      break;
    case 'lifetime_earnings':
      current = state.lifetimeEarnings;
      break;
    case 'total_units':
      current = Object.values(state.businesses).reduce((sum, b) => sum + b.owned, 0);
      break;
    case 'distinct_businesses':
      current = Object.values(state.businesses).filter((b) => b.owned > 0).length;
      break;
    case 'employees_hired':
      current = state.hr?.employees?.length ?? 0;
      break;
    case 'executives_hired':
      current = (state.hr?.employees ?? []).filter((e) => e.isExecutive).length;
      break;
    case 'markets_entered':
      current = Object.values(state.global?.markets ?? {}).filter((m) => m.unlocked).length;
      break;
    case 'branches_active':
      current = state.global?.branches?.length ?? 0;
      break;
    case 'research_unlocked':
      current = Object.values(state.research?.unlockedNodes ?? {}).filter(Boolean).length;
      break;
    case 'bank_balance':
      current = state.finance?.bankBalance ?? 0;
      break;
    case 'prestige_count':
      current = state.prestigeCount;
      break;
  }

  return {
    current: Math.min(achievement.target, current),
    target: achievement.target,
    completed: current + 1e-6 >= achievement.target,
    claimed,
  };
}

export function evaluateObjectiveProgress(
  objective: ObjectiveDefinition,
  state: GameState
): { current: number; target: number; completed: boolean; claimed: boolean } {
  const prog = state.progression;
  const claimed =
    objective.cadence === 'mission'
      ? Boolean(prog?.missionsClaimed?.[objective.id])
      : objective.cadence === 'daily'
        ? Boolean(prog?.dailyClaimed?.[objective.id])
        : Boolean(prog?.weeklyClaimed?.[objective.id]);

  const totalUnits = Object.values(state.businesses).reduce((sum, b) => sum + b.owned, 0);
  const employees = state.hr?.employees?.length ?? 0;
  const marketsEntered = Object.values(state.global?.markets ?? {}).filter((m) => m.unlocked).length;
  const branchesActive = state.global?.branches?.length ?? 0;
  const researchUnlocked = Object.values(state.research?.unlockedNodes ?? {}).filter(Boolean).length;

  let current = 0;

  if (objective.cadence === 'mission') {
    switch (objective.metric) {
      case 'units_owned':
        current = totalUnits;
        break;
      case 'loans_or_bank':
        current =
          (state.finance?.loans?.length ?? 0) > 0
            ? objective.target
            : (state.finance?.bankBalance ?? 0);
        break;
      case 'employees_hired':
        current = employees;
        break;
      case 'research_unlocked':
        current = researchUnlocked;
        break;
      case 'branches_active':
        current = branchesActive;
        break;
      case 'markets_entered':
        current = marketsEntered;
        break;
      case 'clicks':
        current = state.totalClicks;
        break;
      case 'earnings':
        current = state.lifetimeEarnings;
        break;
      case 'prestige_count':
        current = state.prestigeCount;
        break;
    }
  } else {
    const baseline =
      objective.cadence === 'daily' ? prog?.dailyBaseline : prog?.weeklyBaseline;
    switch (objective.metric) {
      case 'clicks':
        current = Math.max(0, state.totalClicks - (baseline?.clicks ?? 0));
        break;
      case 'earnings':
        current = Math.max(0, state.lifetimeEarnings - (baseline?.lifetimeEarnings ?? 0));
        break;
      case 'units_owned':
        current = Math.max(0, totalUnits - (baseline?.totalUnits ?? 0));
        break;
      case 'employees_hired':
        current = Math.max(0, employees - (baseline?.employeesHired ?? 0));
        break;
      case 'markets_entered':
        current = Math.max(0, marketsEntered - (baseline?.marketsEntered ?? 0));
        break;
      case 'branches_active':
        current = Math.max(0, branchesActive - (baseline?.branchesActive ?? 0));
        break;
      case 'research_unlocked':
        current = Math.max(0, researchUnlocked - (baseline?.researchUnlocked ?? 0));
        break;
      default:
        current = 0;
    }
  }

  return {
    current: Math.min(objective.target, current),
    target: objective.target,
    completed: current + 1e-6 >= objective.target,
    claimed,
  };
}

export function calculateEmployeeProductivity(emp: EmployeeRecord): number {
  const skillFactor = 0.5 + Math.max(1, Math.min(100, emp.skill)) / 100;
  const moraleFactor = 0.5 + Math.max(0, Math.min(100, emp.morale)) / 100;
  const rankFactor = 1 + (Math.max(1, emp.rank) - 1) * 0.25;
  const trainingFactor = 1 + Math.max(0, emp.trainingLevel) * 0.08;
  const expFactor = 1 + Math.min(20, Math.max(0, emp.experience)) * 0.02;
  return Math.round(skillFactor * moraleFactor * rankFactor * trainingFactor * expFactor * 1000) / 1000;
}

export function calculateEmployeeEffectiveSalaryPerSec(
  emp: EmployeeRecord,
  state: GameState
): number {
  const policy = state.hr?.policy ?? 'standard';
  const mult = COMPENSATION_POLICIES[policy]?.salaryMultiplier ?? 1;
  return Math.round(emp.baseSalaryPerSec * mult * 100) / 100;
}

export function calculateHRModifiers(state: GameState): HRModifiersSummary {
  const counts: Record<DepartmentId, number> = {
    executive: 0,
    finance: 0,
    operations: 0,
    technology: 0,
    marketing: 0,
    sales: 0,
    research: 0,
  };

  const employees = state.hr?.employees ?? [];
  if (employees.length === 0) {
    return {
      headcount: 0,
      executiveCount: 0,
      averageMorale: 100,
      averageSkill: 0,
      payrollPerSec: 0,
      globalRevenueMultiplier: 1,
      operatingCostReduction: 0,
      taxRateReduction: 0,
      bankYieldBonusMultiplier: 1,
      clickSynergyBonus: 0,
      departmentCounts: counts,
    };
  }

  let totalMorale = 0;
  let totalSkill = 0;
  let payrollPerSec = 0;
  let executiveCount = 0;
  let globalRevBonus = 0;
  let costReduction = 0;
  let taxReduction = 0;
  let bankYieldBonus = 0;
  let clickBonus = 0;

  const researchMods = calculateResearchModifiers(state);
  const hrProdMult = 1 + researchMods.hrProductivityBonus;

  for (const emp of employees) {
    counts[emp.department] = (counts[emp.department] ?? 0) + 1;
    if (emp.isExecutive) executiveCount += 1;
    totalMorale += emp.morale;
    totalSkill += emp.skill;
    payrollPerSec += calculateEmployeeEffectiveSalaryPerSec(emp, state);

    const prod = calculateEmployeeProductivity(emp) * hrProdMult;
    const assigned = Boolean(emp.assignedBusinessId);

    if (emp.isExecutive && emp.executiveCode) {
      if (emp.executiveCode === 'CEO') {
        globalRevBonus += (assigned ? 0.06 : 0.12) * prod;
      } else if (emp.executiveCode === 'COO') {
        globalRevBonus += (assigned ? 0.04 : 0.08) * prod;
      } else if (emp.executiveCode === 'CMO') {
        globalRevBonus += (assigned ? 0.035 : 0.07) * prod;
      } else if (emp.executiveCode === 'CFO') {
        taxReduction += 0.08 * prod;
        bankYieldBonus += 0.12 * prod;
      } else if (emp.executiveCode === 'CTO') {
        costReduction += 0.06 * prod;
      }
      continue;
    }

    if (emp.department === 'operations') {
      globalRevBonus += (assigned ? 0.015 : 0.05) * prod;
    } else if (emp.department === 'marketing') {
      globalRevBonus += (assigned ? 0.02 : 0.06) * prod;
    } else if (emp.department === 'sales') {
      globalRevBonus += (assigned ? 0.015 : 0.05) * prod;
      clickBonus += 0.08 * prod;
    } else if (emp.department === 'research') {
      globalRevBonus += (assigned ? 0.015 : 0.05) * prod;
    } else if (emp.department === 'finance') {
      taxReduction += 0.045 * prod;
      bankYieldBonus += 0.08 * prod;
    } else if (emp.department === 'technology') {
      costReduction += 0.04 * prod;
    }
  }

  return {
    headcount: employees.length,
    executiveCount,
    averageMorale: Math.round((totalMorale / employees.length) * 10) / 10,
    averageSkill: Math.round((totalSkill / employees.length) * 10) / 10,
    payrollPerSec: Math.round(payrollPerSec * 100) / 100,
    globalRevenueMultiplier: 1 + globalRevBonus,
    operatingCostReduction: Math.min(0.35, costReduction),
    taxRateReduction: Math.min(0.45, taxReduction),
    bankYieldBonusMultiplier: 1 + bankYieldBonus,
    clickSynergyBonus: clickBonus,
    departmentCounts: counts,
  };
}

export function calculateAssignedBusinessHRMultiplier(
  state: GameState,
  businessId: string
): number {
  const employees = state.hr?.employees ?? [];
  const hrProdMult = 1 + calculateResearchModifiers(state).hrProductivityBonus;
  let bonus = 0;
  for (const emp of employees) {
    if (emp.assignedBusinessId === businessId) {
      bonus += 0.2 * calculateEmployeeProductivity(emp) * hrProdMult;
    }
  }
  return 1 + bonus;
}

export function calculatePlayerMaBonus(state: GameState): {
  targetCount: number;
  rivalCount: number;
  totalAcquisitions: number;
  revenueBonusPct: number;
  revenueBonusMultiplier: number;
  estimatedMaAssetValue: number;
} {
  const targetIds = state.competitors?.playerAcquiredTargets ?? [];
  const rivalIds = state.competitors?.acquiredRivalIds ?? [];

  let targetBonusPct = 0;
  let targetAssetValue = 0;
  const seenTargets = new Set<string>();
  for (const id of targetIds) {
    if (seenTargets.has(id)) continue;
    const def = getStrategicMaTargetById(id);
    if (def) {
      seenTargets.add(id);
      targetBonusPct += def.revenueBonusPct;
      targetAssetValue += def.valuation * 0.55;
    }
  }

  const uniqueRivals = new Set(rivalIds);
  const rivalBonusPct = uniqueRivals.size * 12;
  const revenueBonusPct = targetBonusPct + rivalBonusPct;

  return {
    targetCount: seenTargets.size,
    rivalCount: uniqueRivals.size,
    totalAcquisitions: seenTargets.size + uniqueRivals.size,
    revenueBonusPct,
    revenueBonusMultiplier: 1 + revenueBonusPct / 100,
    estimatedMaAssetValue: Math.round((targetAssetValue + uniqueRivals.size * 50_000) * 100) / 100,
  };
}

export function calculateLegacyMasteryMultiplier(state: GameState): {
  claimedSealsCount: number;
  legacyMultiplier: number;
} {
  const claimedIds = state.progression?.claimedMasteryTiers ?? [];
  let seals = 0;
  const seen = new Set<string>();
  for (const id of claimedIds) {
    if (seen.has(id)) continue;
    const def = getMasteryTierById(id);
    if (def) {
      seen.add(id);
      seals += def.sealsReward;
    }
  }
  return {
    claimedSealsCount: seals,
    legacyMultiplier: 1 + (seals * LEGACY_SEAL_BONUS_PCT) / 100,
  };
}

export function getGlobalIncomeMultiplier(state: GameState): number {
  const rankSummary = calculateRankSummary(state);
  const researchMods = calculateResearchModifiers(state);
  const maBonus = calculatePlayerMaBonus(state);
  const legacy = calculateLegacyMasteryMultiplier(state);
  let mult =
    getPrestigeMultiplier(state.prestigePoints) *
    rankSummary.incomeBonusMultiplier *
    researchMods.revenueMultiplier *
    maBonus.revenueBonusMultiplier *
    legacy.legacyMultiplier;
  for (const upgrade of ORIGINAL_UPGRADES) {
    if (upgrade.kind === 'global_multiplier' && state.upgrades[upgrade.id]) {
      mult *= upgrade.value;
    }
  }
  return mult;
}

export function getBusinessMultiplier(state: GameState, businessId: string): number {
  let mult = getGlobalIncomeMultiplier(state);
  const researchMods = calculateResearchModifiers(state);

  const manager = getManagerForBusiness(businessId);
  if (manager && state.managers[manager.id]) {
    const effectiveMgrMult = 1 + (manager.incomeMultiplier - 1) * researchMods.managerBonusMultiplier;
    mult *= effectiveMgrMult;
  }

  for (const upgrade of ORIGINAL_UPGRADES) {
    if (
      upgrade.kind === 'business_multiplier' &&
      upgrade.targetBusinessId === businessId &&
      state.upgrades[upgrade.id]
    ) {
      mult *= upgrade.value;
    }
  }

  return mult;
}

export function getBusinessFinancialReport(
  business: BusinessDefinition,
  state: GameState
): BusinessFinancialReport {
  const pState = state.businesses[business.id];
  const owned = pState?.owned ?? 0;
  const level = pState?.level ?? 1;
  const expansionLevel = pState?.expansionLevel ?? 0;
  const reputation = pState?.reputation ?? 50;
  const assignedStaff = pState?.assignedStaff ?? 0;
  const isShutdown = Boolean(pState?.isShutdown);
  const totalInvested = pState?.totalInvested ?? 0;
  const estimatedSaleValue = calculateSellRefund(
    business.baseCost,
    business.costGrowthRate,
    owned,
    owned
  );

  if (owned <= 0 || isShutdown) {
    return {
      businessId: business.id,
      owned,
      level,
      expansionLevel,
      reputation,
      assignedStaff,
      isShutdown,
      grossRevenuePerSec: 0,
      operatingCostPerSec: 0,
      netProfitPerSec: 0,
      roiPerHourPct: 0,
      totalInvested,
      estimatedSaleValue,
    };
  }

  const globalAndMgrMult = getBusinessMultiplier(state, business.id);
  const levelMult = 1 + (level - 1) * 0.15;
  const expansionRevMult = 1 + expansionLevel * 0.25;
  const staffRevMult = 1 + assignedStaff * 0.08;
  const reputationMult = 0.75 + reputation / 200;
  const demandMult = state.finance?.macro?.demandMultiplier ?? 1;
  const inflationMult = state.finance?.macro?.inflationMultiplier ?? 1;
  const hrMods = calculateHRModifiers(state);
  const assignedHrMult = calculateAssignedBusinessHRMultiplier(state, business.id);
  const playerPricingStance = state.competitors?.playerPricingStance ?? 'balanced';
  const playerPricingMargin =
    PRICING_STANCE_CONFIG[playerPricingStance]?.marginMultiplier ?? 1;

  let pathRevMult = 1;
  let pathExpMult = 1;
  for (const upg of business.upgradePath) {
    if (pState?.upgrades[upg.id]) {
      pathRevMult *= upg.revenueMultiplier;
      pathExpMult *= upg.expenseMultiplier;
    }
  }

  const grossRevenuePerSec =
    business.baseGrossRevenuePerSec *
    owned *
    globalAndMgrMult *
    levelMult *
    expansionRevMult *
    staffRevMult *
    reputationMult *
    pathRevMult *
    demandMult *
    hrMods.globalRevenueMultiplier *
    assignedHrMult *
    playerPricingMargin;

  const researchMods = calculateResearchModifiers(state);
  const expansionExpMult = 1 + expansionLevel * 0.1;
  const staffExpMult = 1 + assignedStaff * 0.04;
  const operatingCostPerSec =
    business.baseOperatingCostPerSec *
    owned *
    globalAndMgrMult *
    expansionExpMult *
    staffExpMult *
    pathExpMult *
    inflationMult *
    (1 - hrMods.operatingCostReduction) *
    (1 - researchMods.operatingCostReduction);

  const netProfitPerSec = Math.max(0, grossRevenuePerSec - operatingCostPerSec);
  const capitalBasis =
    totalInvested > 0
      ? totalInvested
      : calculateBulkCost(business.baseCost, business.costGrowthRate, 0, owned);
  const roiPerHourPct = capitalBasis > 0 ? ((netProfitPerSec * 3600) / capitalBasis) * 100 : 0;

  return {
    businessId: business.id,
    owned,
    level,
    expansionLevel,
    reputation,
    assignedStaff,
    isShutdown,
    grossRevenuePerSec,
    operatingCostPerSec,
    netProfitPerSec,
    roiPerHourPct,
    totalInvested: capitalBasis,
    estimatedSaleValue,
  };
}

export function calculateBusinessIncomePerSec(
  business: BusinessDefinition,
  state: GameState
): number {
  return getBusinessFinancialReport(business, state).netProfitPerSec;
}

export function calculateUnitNetIncomePerSec(
  business: BusinessDefinition,
  state: GameState
): number {
  const pState = state.businesses[business.id];
  if (pState?.isShutdown) return 0;
  const level = pState?.level ?? 1;
  const expansionLevel = pState?.expansionLevel ?? 0;
  const reputation = pState?.reputation ?? 50;
  const assignedStaff = pState?.assignedStaff ?? 0;
  const demandMult = state.finance?.macro?.demandMultiplier ?? 1;
  const inflationMult = state.finance?.macro?.inflationMultiplier ?? 1;
  const hrMods = calculateHRModifiers(state);
  const assignedHrMult = calculateAssignedBusinessHRMultiplier(state, business.id);
  const playerPricingStance = state.competitors?.playerPricingStance ?? 'balanced';
  const playerPricingMargin =
    PRICING_STANCE_CONFIG[playerPricingStance]?.marginMultiplier ?? 1;

  const globalAndMgrMult = getBusinessMultiplier(state, business.id);
  const levelMult = 1 + (level - 1) * 0.15;
  const expansionRevMult = 1 + expansionLevel * 0.25;
  const staffRevMult = 1 + assignedStaff * 0.08;
  const reputationMult = 0.75 + reputation / 200;

  let pathRevMult = 1;
  let pathExpMult = 1;
  for (const upg of business.upgradePath) {
    if (pState?.upgrades[upg.id]) {
      pathRevMult *= upg.revenueMultiplier;
      pathExpMult *= upg.expenseMultiplier;
    }
  }

  const unitGross =
    business.baseGrossRevenuePerSec *
    globalAndMgrMult *
    levelMult *
    expansionRevMult *
    staffRevMult *
    reputationMult *
    pathRevMult *
    demandMult *
    hrMods.globalRevenueMultiplier *
    assignedHrMult *
    playerPricingMargin;

  const researchMods = calculateResearchModifiers(state);
  const unitExp =
    business.baseOperatingCostPerSec *
    globalAndMgrMult *
    (1 + expansionLevel * 0.1) *
    (1 + assignedStaff * 0.04) *
    pathExpMult *
    inflationMult *
    (1 - hrMods.operatingCostReduction) *
    (1 - researchMods.operatingCostReduction);

  return Math.max(0, unitGross - unitExp);
}

export function areMarketUnlockRequirementsMet(
  market: CountryMarketDefinition,
  state: GameState
): { met: boolean; reason?: string } {
  const req = market.unlockRequirement;
  if (state.lifetimeEarnings + 1e-6 < req.minLifetimeEarnings) {
    return {
      met: false,
      reason: `Requires ${formatCurrency(req.minLifetimeEarnings)} lifetime earnings`,
    };
  }
  const branchCount = state.global?.branches?.length ?? 0;
  if (req.minTotalBranches && branchCount < req.minTotalBranches) {
    return {
      met: false,
      reason: `Requires ${req.minTotalBranches} active international branch(es)`,
    };
  }
  if (req.requiredMarketId && !state.global?.markets?.[req.requiredMarketId]?.unlocked) {
    const reqMarket = getMarketById(req.requiredMarketId);
    return {
      met: false,
      reason: `Requires entering ${reqMarket?.name ?? req.requiredMarketId} first`,
    };
  }
  return { met: true };
}

export function calculateMarketLicenseCost(
  market: CountryMarketDefinition,
  state?: GameState
): number {
  const discount = state ? calculateResearchModifiers(state).expansionCostDiscount : 0;
  return Math.round(market.licenseCost * (1 - discount) * 100) / 100;
}

export function calculateBranchOpenCost(
  market: CountryMarketDefinition,
  business: BusinessDefinition,
  existingBranchesInMarket: number,
  expansionCostDiscount: number = 0
): number {
  const safeExisting = Math.max(0, Math.floor(existingBranchesInMarket));
  const raw = (market.branchBaseCost + business.baseCost * 15) * (1 + safeExisting * 0.2);
  return Math.round(raw * (1 - expansionCostDiscount) * 100) / 100;
}

export function calculateBranchUpgradeCost(
  market: CountryMarketDefinition,
  business: BusinessDefinition,
  currentTier: number,
  expansionCostDiscount: number = 0
): number {
  const safeTier = Math.max(1, Math.floor(currentTier));
  const raw = (market.branchBaseCost + business.baseCost * 15) * Math.pow(1.65, safeTier);
  return Math.round(raw * (1 - expansionCostDiscount) * 100) / 100;
}

export function calculateBranchCloseRefund(branch: MarketBranchRecord): number {
  return Math.round(Math.max(0, branch.totalInvested) * BRANCH_SALE_REFUND_RATE * 100) / 100;
}

export function calculateBranchFinancialReport(
  branch: MarketBranchRecord,
  state: GameState
): {
  grossRevenuePerSec: number;
  operatingCostPerSec: number;
  preTaxProfitPerSec: number;
  taxPerSec: number;
  netProfitPerSec: number;
} {
  const market = getMarketById(branch.marketId);
  const business = ALL_BUSINESSES.find((b) => b.id === branch.businessId);
  const marketState = state.global?.markets?.[branch.marketId];
  if (!market || !business || !marketState?.unlocked) {
    return {
      grossRevenuePerSec: 0,
      operatingCostPerSec: 0,
      preTaxProfitPerSec: 0,
      taxPerSec: 0,
      netProfitPerSec: 0,
    };
  }

  const bizReport = getBusinessFinancialReport(business, state);
  if (bizReport.owned <= 0 || bizReport.isShutdown) {
    return {
      grossRevenuePerSec: 0,
      operatingCostPerSec: 0,
      preTaxProfitPerSec: 0,
      taxPerSec: 0,
      netProfitPerSec: 0,
    };
  }

  const hrMods = calculateHRModifiers(state);
  const researchMods = calculateResearchModifiers(state);
  const tierScale = 0.45 * Math.max(1, branch.tier);
  const grossRevenuePerSec =
    bizReport.grossRevenuePerSec *
    tierScale *
    market.baseDemandMultiplier *
    marketState.demandShift *
    (1 + researchMods.globalDemandBonus);
  const operatingCostPerSec =
    bizReport.operatingCostPerSec *
    tierScale *
    market.operatingCostMultiplier *
    (1 - researchMods.globalCostReduction);
  const preTaxProfitPerSec = grossRevenuePerSec - operatingCostPerSec;
  const taxRelief = Math.max(
    0.35,
    1 - hrMods.taxRateReduction - researchMods.taxRateReduction - researchMods.globalTaxReduction
  );
  const taxPerSec =
    preTaxProfitPerSec > 0
      ? preTaxProfitPerSec * CORPORATE_TAX_RATE * market.taxMultiplier * taxRelief
      : 0;
  const netProfitPerSec = preTaxProfitPerSec - taxPerSec;

  return {
    grossRevenuePerSec,
    operatingCostPerSec,
    preTaxProfitPerSec,
    taxPerSec,
    netProfitPerSec,
  };
}

export function calculateGlobalExpansionSummary(state: GameState): GlobalExpansionSummary {
  const byMarket: Record<string, MarketFinancialSummary> = {};
  for (const m of COUNTRY_MARKETS) {
    byMarket[m.id] = {
      marketId: m.id,
      branchCount: 0,
      grossRevenuePerSec: 0,
      operatingCostPerSec: 0,
      netProfitPerSec: 0,
      taxPerSec: 0,
    };
  }

  const marketsMap = state.global?.markets ?? {};
  const unlockedMarketsCount = Object.values(marketsMap).filter((m) => m.unlocked).length;
  const branches = state.global?.branches ?? [];

  let branchGrossRevenuePerSec = 0;
  let branchOperatingCostPerSec = 0;
  let branchPreTaxProfitPerSec = 0;
  let branchTaxPerSec = 0;
  let branchNetProfitPerSec = 0;
  let branchAssetValue = 0;

  for (const branch of branches) {
    const rep = calculateBranchFinancialReport(branch, state);
    branchGrossRevenuePerSec += rep.grossRevenuePerSec;
    branchOperatingCostPerSec += rep.operatingCostPerSec;
    branchPreTaxProfitPerSec += rep.preTaxProfitPerSec;
    branchTaxPerSec += rep.taxPerSec;
    branchNetProfitPerSec += rep.netProfitPerSec;
    branchAssetValue += calculateBranchCloseRefund(branch);

    const mSum = byMarket[branch.marketId];
    if (mSum) {
      mSum.branchCount += 1;
      mSum.grossRevenuePerSec += rep.grossRevenuePerSec;
      mSum.operatingCostPerSec += rep.operatingCostPerSec;
      mSum.taxPerSec += rep.taxPerSec;
      mSum.netProfitPerSec += rep.netProfitPerSec;
    }
  }

  return {
    unlockedMarketsCount,
    totalBranchesCount: branches.length,
    branchGrossRevenuePerSec,
    branchOperatingCostPerSec,
    branchPreTaxProfitPerSec,
    branchTaxPerSec,
    branchNetProfitPerSec,
    branchAssetValue: Math.round(branchAssetValue * 100) / 100,
    byMarket,
  };
}

export function calculateDomesticPreTaxProfitPerSec(state: GameState): number {
  let total = 0;
  for (const business of ALL_BUSINESSES) {
    if ((state.businesses[business.id]?.owned ?? 0) > 0) {
      total += calculateBusinessIncomePerSec(business, state);
    }
  }
  return total;
}

export function calculateTotalGrossRevenuePerSec(state: GameState): number {
  let total = 0;
  for (const business of ALL_BUSINESSES) {
    if ((state.businesses[business.id]?.owned ?? 0) > 0) {
      total += getBusinessFinancialReport(business, state).grossRevenuePerSec;
    }
  }
  return total + calculateGlobalExpansionSummary(state).branchGrossRevenuePerSec;
}

export function calculateTotalOperatingCostPerSec(state: GameState): number {
  let total = 0;
  for (const business of ALL_BUSINESSES) {
    if ((state.businesses[business.id]?.owned ?? 0) > 0) {
      total += getBusinessFinancialReport(business, state).operatingCostPerSec;
    }
  }
  return total + calculateGlobalExpansionSummary(state).branchOperatingCostPerSec;
}

export function calculatePreTaxProfitPerSec(state: GameState): number {
  return (
    calculateDomesticPreTaxProfitPerSec(state) +
    calculateGlobalExpansionSummary(state).branchPreTaxProfitPerSec
  );
}

export function calculatePayrollPerSec(state: GameState): number {
  return calculateHRModifiers(state).payrollPerSec;
}

export function calculateTaxPerSec(
  preTaxProfitPerSec: number,
  taxRateReduction: number = 0
): number {
  if (!Number.isFinite(preTaxProfitPerSec) || preTaxProfitPerSec <= SMALL_BUSINESS_TAX_FREE_PROFIT_PER_SEC) {
    return 0;
  }
  const taxable = preTaxProfitPerSec - SMALL_BUSINESS_TAX_FREE_PROFIT_PER_SEC;
  const effectiveRate = CORPORATE_TAX_RATE * Math.max(0.35, 1 - taxRateReduction);
  return taxable * effectiveRate;
}

export function calculateTotalTaxPerSec(state: GameState): number {
  const domesticPreTax = calculateDomesticPreTaxProfitPerSec(state);
  const hrMods = calculateHRModifiers(state);
  const researchMods = calculateResearchModifiers(state);
  const domesticTaxable = Math.max(0, domesticPreTax - hrMods.payrollPerSec);
  const domesticTax = calculateTaxPerSec(
    domesticTaxable,
    hrMods.taxRateReduction + researchMods.taxRateReduction
  );
  const globalTax = calculateGlobalExpansionSummary(state).branchTaxPerSec;
  return domesticTax + globalTax;
}

export function calculateNetCashFlowPerSec(state: GameState): number {
  const domesticPreTax = calculateDomesticPreTaxProfitPerSec(state);
  const globalSummary = calculateGlobalExpansionSummary(state);
  const hrMods = calculateHRModifiers(state);
  const totalTax = calculateTotalTaxPerSec(state);
  return (
    domesticPreTax +
    globalSummary.branchPreTaxProfitPerSec -
    hrMods.payrollPerSec -
    totalTax
  );
}

export function calculateTotalIncomePerSec(state: GameState): number {
  return Math.max(0, calculateNetCashFlowPerSec(state));
}

export function calculateInvestmentPortfolioValue(state: GameState): number {
  if (!state.finance?.investments) return 0;
  let total = 0;
  for (const def of INVESTMENT_INSTRUMENTS) {
    const holding = state.finance.investments[def.id];
    if (holding && holding.units > 0) {
      total += holding.units * holding.currentPrice;
    }
  }
  return Math.round(total * 100) / 100;
}

export function calculateBusinessAssetsValue(state: GameState): number {
  let total = 0;
  for (const business of ALL_BUSINESSES) {
    const owned = state.businesses[business.id]?.owned ?? 0;
    if (owned > 0) {
      total += calculateSellRefund(business.baseCost, business.costGrowthRate, owned, owned);
    }
  }
  return Math.round(total * 100) / 100;
}

export function calculateTotalLiabilities(state: GameState): number {
  if (!state.finance?.loans) return 0;
  const total = state.finance.loans.reduce(
    (sum, loan) => sum + Math.max(0, loan.remainingBalance),
    0
  );
  return Math.round(total * 100) / 100;
}

export function calculateTotalAssets(state: GameState): number {
  const bank = state.finance?.bankBalance ?? 0;
  const investments = calculateInvestmentPortfolioValue(state);
  const businessAssets = calculateBusinessAssetsValue(state);
  const branchAssets = calculateGlobalExpansionSummary(state).branchAssetValue;
  const maAssets = calculatePlayerMaBonus(state).estimatedMaAssetValue;
  return Math.round((state.cash + bank + investments + businessAssets + branchAssets + maAssets) * 100) / 100;
}

export function calculateNetWorth(state: GameState): number {
  return Math.round((calculateTotalAssets(state) - calculateTotalLiabilities(state)) * 100) / 100;
}

export function calculateBorrowingLimit(state: GameState): number {
  const assets = calculateTotalAssets(state);
  const researchMods = calculateResearchModifiers(state);
  return Math.max(
    10_000,
    Math.round(assets * 0.6 * (1 + researchMods.borrowingLimitBonus) * 100) / 100
  );
}

export function calculateClickValue(state: GameState): number {
  let flatBase = 1;
  let clickMultiplier = 1;
  let incomePctBonus = 0;

  for (const upgrade of ORIGINAL_UPGRADES) {
    if (!state.upgrades[upgrade.id]) continue;
    if (upgrade.kind === 'click_flat') {
      flatBase += upgrade.value;
    } else if (upgrade.kind === 'click_multiplier') {
      clickMultiplier *= upgrade.value;
    } else if (upgrade.kind === 'click_income_pct') {
      incomePctBonus += upgrade.value;
    }
  }

  const prestigeMult = getPrestigeMultiplier(state.prestigePoints);
  const rankSummary = calculateRankSummary(state);
  const researchMods = calculateResearchModifiers(state);
  const passiveIncome = calculateTotalIncomePerSec(state);
  const hrMods = calculateHRModifiers(state);
  const directClick =
    flatBase *
    clickMultiplier *
    prestigeMult *
    rankSummary.incomeBonusMultiplier *
    researchMods.clickMultiplier *
    (1 + hrMods.clickSynergyBonus);
  const synergyClick = passiveIncome * incomePctBonus;

  return Math.round((directClick + synergyClick) * 100) / 100;
}

export function calculateOfflineEfficiency(state: GameState): number {
  let bonus = 0;
  for (const manager of ORIGINAL_MANAGERS) {
    if (state.managers[manager.id]) {
      bonus += manager.offlineBonus;
    }
  }
  const researchBonus = calculateResearchModifiers(state).offlineEfficiencyBonus;
  return Math.min(
    0.95,
    BASE_OFFLINE_EFFICIENCY + Math.min(MAX_MANAGER_OFFLINE_BONUS, bonus) + researchBonus
  );
}

export function calculateOfflineEarnings(
  state: GameState,
  nowMs: number
): OfflineEarningsSummary {
  if (
    !Number.isFinite(nowMs) ||
    !Number.isFinite(state.lastSavedAt) ||
    state.lastSavedAt <= 0 ||
    nowMs <= state.lastSavedAt
  ) {
    return {
      valid: false,
      elapsedSeconds: 0,
      cappedSeconds: 0,
      efficiency: BASE_OFFLINE_EFFICIENCY,
      incomePerSec: 0,
      amount: 0,
    };
  }

  if (
    Number.isFinite(state.lastOfflineClaimAt) &&
    state.lastOfflineClaimAt >= state.lastSavedAt &&
    nowMs - state.lastOfflineClaimAt < MIN_OFFLINE_SECONDS * 1000
  ) {
    return {
      valid: false,
      elapsedSeconds: 0,
      cappedSeconds: 0,
      efficiency: calculateOfflineEfficiency(state),
      incomePerSec: calculateTotalIncomePerSec(state),
      amount: 0,
    };
  }

  const elapsedSeconds = (nowMs - state.lastSavedAt) / 1000;
  const incomePerSec = calculateTotalIncomePerSec(state);
  const efficiency = calculateOfflineEfficiency(state);

  if (elapsedSeconds < MIN_OFFLINE_SECONDS || incomePerSec <= 0) {
    return {
      valid: false,
      elapsedSeconds,
      cappedSeconds: 0,
      efficiency,
      incomePerSec,
      amount: 0,
    };
  }

  const cappedSeconds = Math.min(elapsedSeconds, MAX_OFFLINE_SECONDS);
  const amount = Math.round(incomePerSec * cappedSeconds * efficiency * 100) / 100;

  return {
    valid: amount > 0,
    elapsedSeconds,
    cappedSeconds,
    efficiency,
    incomePerSec,
    amount,
  };
}

export function formatCurrency(amount: number): string {
  if (!Number.isFinite(amount)) {
    return '$0.00';
  }
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  if (abs < 1_000) {
    return `${sign}$${abs.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  if (abs < 1_000_000) {
    return `${sign}$${abs.toLocaleString('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })}`;
  }

  const suffixes = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
  const tier = Math.min(suffixes.length - 1, Math.floor(Math.log10(abs) / 3));
  const scaled = abs / Math.pow(10, tier * 3);
  return `${sign}$${scaled.toFixed(2)}${suffixes[tier]}`;
}

export function formatRate(perSec: number): string {
  return `${formatCurrency(perSec)}/s`;
}

const COMPACT_COUNT_SUFFIXES = [
  '',
  'K',
  'M',
  'B',
  'T',
  'Qa',
  'Qi',
  'Sx',
  'Sp',
  'Oc',
  'No',
  'Dc',
] as const;

export function formatCompactCount(
  value: number,
  compactFrom: number = 10_000
): string {
  if (!Number.isFinite(value)) {
    return '0';
  }
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (abs < compactFrom) {
    return `${sign}${Math.floor(abs).toLocaleString('en-US')}`;
  }
  const tier = Math.min(
    COMPACT_COUNT_SUFFIXES.length - 1,
    Math.floor(Math.log10(abs) / 3)
  );
  const scaled = abs / Math.pow(10, tier * 3);
  const formatted = scaled.toFixed(2).replace(/\.?0+$/, '');
  return `${sign}${formatted}${COMPACT_COUNT_SUFFIXES[tier]}`;
}

export function formatMultiplier(multiplier: number): string {
  if (!Number.isFinite(multiplier)) {
    return '1.00x';
  }
  if (Math.abs(multiplier) < 10_000) {
    return `${multiplier.toFixed(2)}x`;
  }
  return `${formatCompactCount(multiplier, 10_000)}x`;
}

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours > 0) {
    return `${hours}h ${minutes}m ${seconds}s`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  }
  return `${seconds}s`;
}

// =========================================================================
// MILESTONE 7 — AI COMPETITOR FORMULAS & MARKET SHARE RANKINGS
// =========================================================================

export function calculateCompetitorUnitCost(
  baseUnitCost: number,
  unitsOwned: number
): number {
  const safeUnits = Math.max(0, Math.floor(unitsOwned));
  return Math.round(baseUnitCost * Math.pow(1.11, Math.min(85, safeUnits)) * 100) / 100;
}

export function calculateCompetitorHireCost(employees: number): number {
  const safeEmp = Math.max(0, Math.floor(employees));
  return Math.round(45 * Math.pow(1.12, Math.min(75, safeEmp)) * 100) / 100;
}

export function calculateCompetitorResearchCost(
  researchLevel: number,
  difficultyConfig: CompetitorDifficultyConfig
): number {
  const safeLvl = Math.max(0, Math.floor(researchLevel));
  return (
    Math.round(
      260 * Math.pow(1.65, safeLvl) * difficultyConfig.researchCostMultiplier * 100
    ) / 100
  );
}

export function calculateCompetitorMarketEntryCost(marketsUnlocked: number): number {
  const safeMkts = Math.max(1, Math.floor(marketsUnlocked));
  return Math.round(850 * Math.pow(1.55, safeMkts - 1) * 100) / 100;
}

export function calculateCompetitorAcquisitionCost(
  comp: CompetitorState,
  difficultyConfig: CompetitorDifficultyConfig
): number {
  const base = Math.max(
    1_600,
    comp.netWorth * 0.42 + (comp.acquisitions + 1) * 1_400
  );
  return Math.round(base * difficultyConfig.acquisitionThresholdMultiplier * 100) / 100;
}

export function calculateCompetitorRevenuePerSec(
  comp: CompetitorState,
  difficultyConfig: CompetitorDifficultyConfig,
  macroDemandMultiplier: number
): number {
  const profile = getCompetitorProfileById(comp.id);
  if (!profile || comp.unitsOwned <= 0) return 0;
  const researchBonus = 1 + comp.researchLevel * 0.08;
  const staffBonus = 1 + Math.min(200, comp.employees) * 0.015;
  const globalBonus = 1 + Math.max(0, comp.marketsUnlocked - 1) * 0.1;
  const acquisitionBonus = 1 + comp.acquisitions * 0.15;
  const raw =
    profile.baseRevenuePerUnit *
    comp.unitsOwned *
    difficultyConfig.operatingEfficiencyMultiplier *
    difficultyConfig.growthMultiplier *
    researchBonus *
    staffBonus *
    globalBonus *
    acquisitionBonus *
    comp.priceMultiplier *
    macroDemandMultiplier;
  return Math.round(raw * 100) / 100;
}

export function calculateCompetitorNetWorth(comp: CompetitorState): number {
  const profile = getCompetitorProfileById(comp.id);
  const unitVal = profile ? profile.baseUnitCost * 1.4 : 25;
  const assetValue =
    comp.unitsOwned * unitVal * (1 + comp.researchLevel * 0.08) +
    comp.acquisitions * 1_600 +
    Math.max(0, comp.marketsUnlocked - 1) * 650;
  return Math.round((comp.cash + assetValue) * 100) / 100;
}

export function calculateRivalBuyoutCost(rival: CompetitorState): number {
  const rivalWorth = calculateCompetitorNetWorth(rival);
  return Math.max(
    25_000,
    Math.round((rivalWorth * 2.25 + rival.revenuePerSec * 120) * 100) / 100
  );
}

export function calculateMarketCompetitionSummary(state: GameState): {
  difficultyConfig: CompetitorDifficultyConfig;
  playerPricingStance: PricingStance;
  totalMarketRevenuePerSec: number;
  playerEntry: CompetitorRankingEntry;
  rankings: CompetitorRankingEntry[];
} {
  const compState = state.competitors;
  const difficultyConfig = getCompetitorDifficultyConfig(
    compState?.difficulty ?? 'standard'
  );
  const playerPricingStance: PricingStance =
    compState?.playerPricingStance ?? 'balanced';

  const playerGrossRev = calculateTotalGrossRevenuePerSec(state);
  const playerNetWorth = calculateNetWorth(state);
  const playerUnits = Object.values(state.businesses).reduce(
    (sum, b) => sum + b.owned,
    0
  );
  const playerEmployees =
    (state.hr?.employees?.length ?? 0) +
    Object.values(state.businesses).reduce((sum, b) => sum + b.assignedStaff, 0);
  const playerResearch = Object.values(state.research?.unlockedNodes ?? {}).filter(
    Boolean
  ).length;
  const playerMarkets = Object.values(state.global?.markets ?? {}).filter(
    (m) => m.unlocked
  ).length;
  const playerAcqCount = calculatePlayerMaBonus(state).totalAcquisitions;

  const playerVolume =
    (playerGrossRev + (playerUnits > 0 ? 0.5 : 0)) *
    (PRICING_STANCE_CONFIG[playerPricingStance]?.shareWeightMultiplier ?? 1);

  const rivals = compState?.rivals ?? [];
  const rivalVolumes = rivals.map((r) => {
    const acquired = Boolean(r.acquiredByPlayer);
    const rev = acquired
      ? 0
      : calculateCompetitorRevenuePerSec(
          r,
          difficultyConfig,
          state.finance?.macro?.demandMultiplier ?? 1
        );
    const weight =
      PRICING_STANCE_CONFIG[r.pricingStance]?.shareWeightMultiplier ?? 1;
    return { rival: r, rev, volume: acquired ? 0 : rev * weight, acquired };
  });

  const totalVolume = Math.max(
    1,
    playerVolume + rivalVolumes.reduce((sum, rv) => sum + rv.volume, 0)
  );
  const totalMarketRevenuePerSec =
    playerGrossRev + rivalVolumes.reduce((sum, rv) => sum + rv.rev, 0);

  const rawEntries: Omit<CompetitorRankingEntry, 'rank'>[] = [
    {
      id: 'player',
      name: 'Your Empire',
      isPlayer: true,
      archetype: 'Player Conglomerate',
      netWorth: playerNetWorth,
      revenuePerSec: Math.round(playerGrossRev * 100) / 100,
      unitsOwned: playerUnits,
      employees: playerEmployees,
      researchLevel: playerResearch,
      marketsUnlocked: Math.max(1, playerMarkets),
      acquisitions: playerAcqCount,
      pricingStance: playerPricingStance,
      marketSharePct: Math.round((playerVolume / totalVolume) * 1000) / 10,
      acquiredByPlayer: false,
    },
    ...rivalVolumes.map(({ rival, rev, volume, acquired }) => {
      const profile =
        getCompetitorProfileById(rival.id) ?? COMPETITOR_PROFILES[0];
      return {
        id: rival.id,
        name: profile.name,
        isPlayer: false,
        archetype: profile.archetype,
        netWorth: acquired ? 0 : calculateCompetitorNetWorth(rival),
        revenuePerSec: rev,
        unitsOwned: rival.unitsOwned,
        employees: rival.employees,
        researchLevel: rival.researchLevel,
        marketsUnlocked: rival.marketsUnlocked,
        acquisitions: rival.acquisitions,
        pricingStance: rival.pricingStance,
        marketSharePct: acquired ? 0 : Math.round((volume / totalVolume) * 1000) / 10,
        acquiredByPlayer: acquired,
      };
    }),
  ];

  const rankings: CompetitorRankingEntry[] = rawEntries
    .sort((a, b) => {
      if (Boolean(a.acquiredByPlayer) !== Boolean(b.acquiredByPlayer)) {
        return a.acquiredByPlayer ? 1 : -1;
      }
      if (Math.abs(b.netWorth - a.netWorth) > 0.01) {
        return b.netWorth - a.netWorth;
      }
      return b.revenuePerSec - a.revenuePerSec;
    })
    .map((entry, idx) => ({
      ...entry,
      rank: idx + 1,
    }));

  const playerEntry = rankings.find((r) => r.isPlayer) ?? rankings[0];

  return {
    difficultyConfig,
    playerPricingStance,
    totalMarketRevenuePerSec: Math.round(totalMarketRevenuePerSec * 100) / 100,
    playerEntry,
    rankings,
  };
}

export function calculateMasterySummary(state: GameState): EmpireMasterySummary {
  const compSummary = calculateMarketCompetitionSummary(state);
  const netWorth = compSummary.playerEntry.netWorth;
  const globalSummary = calculateGlobalExpansionSummary(state);
  const researchCount = Object.values(state.research?.unlockedNodes ?? {}).filter(Boolean).length;
  const rankSummary = calculateRankSummary(state);
  const maBonus = calculatePlayerMaBonus(state);

  const execRoles = new Set<ExecutiveRoleCode>();
  for (const emp of state.hr?.employees ?? []) {
    if (emp.isExecutive && emp.executiveCode) {
      execRoles.add(emp.executiveCode);
    }
  }

  const claimedSet = new Set(state.progression?.claimedMasteryTiers ?? []);

  const tierEvaluations: MasteryTierEvaluation[] = MASTERY_TIERS.map((def) => {
    let checks: MasteryRequirementCheck[] = [];
    if (def.id === 'tier_market_contender') {
      const rank1 = compSummary.playerEntry.rank === 1 && compSummary.playerEntry.unitsOwned > 0;
      const worth10m = netWorth >= 10_000_000;
      checks = [
        {
          label: 'Hold #1 Global Rank OR reach $10.00M Net Worth',
          met: rank1 || worth10m,
        },
      ];
    } else if (def.id === 'tier_global_hegemon') {
      checks = [
        {
          label: `Unlock all ${COUNTRY_MARKETS.length} global markets (${globalSummary.unlockedMarketsCount}/${COUNTRY_MARKETS.length})`,
          met: globalSummary.unlockedMarketsCount >= COUNTRY_MARKETS.length,
        },
        {
          label: `Operate 10+ active branches (${globalSummary.totalBranchesCount}/10)`,
          met: globalSummary.totalBranchesCount >= 10,
        },
      ];
    } else if (def.id === 'tier_industrial_sovereign') {
      checks = [
        {
          label: `Unlock 12+ R&D tech nodes (${researchCount}/12)`,
          met: researchCount >= 12,
        },
        {
          label: `Staff all 5 C-Suite roles (${execRoles.size}/5)`,
          met: execRoles.size >= 5,
        },
        {
          label: `Reach Corporate Rank 8+ (Rank ${rankSummary.currentRank.rank}/8)`,
          met: rankSummary.currentRank.rank >= 8,
        },
      ];
    } else {
      checks = [
        {
          label: `Acquire 1+ AI Rival Conglomerate (${maBonus.rivalCount}/1)`,
          met: maBonus.rivalCount >= 1,
        },
        {
          label: `Control 35%+ Global Market Share (${compSummary.playerEntry.marketSharePct.toFixed(1)}%)`,
          met: compSummary.playerEntry.marketSharePct >= 35,
        },
        {
          label: 'Reach $50.00M+ Net Worth OR 3+ Prestige Points',
          met: netWorth >= 50_000_000 || state.prestigePoints >= 3,
        },
      ];
    }

    const metCount = checks.filter((c) => c.met).length;
    const unlocked = checks.length > 0 && metCount === checks.length;
    const claimed = claimedSet.has(def.id);

    return {
      definition: def,
      unlocked,
      claimed,
      progressPct: checks.length > 0 ? Math.round((metCount / checks.length) * 100) : 0,
      checks,
    };
  });

  const legacy = calculateLegacyMasteryMultiplier(state);
  const supremeTier = tierEvaluations.find((t) => t.definition.id === 'tier_supreme_conglomerate');

  return {
    tiers: tierEvaluations,
    unlockedCount: tierEvaluations.filter((t) => t.unlocked || t.claimed).length,
    claimedCount: tierEvaluations.filter((t) => t.claimed).length,
    claimedSealsCount: legacy.claimedSealsCount,
    legacyMultiplier: legacy.legacyMultiplier,
    isSupremeVictoryUnlocked: Boolean(supremeTier?.unlocked || supremeTier?.claimed),
  };
}

export function buildEmpireSyncSnapshot(state: GameState): EmpireSyncSnapshot {
  const netWorth = calculateNetWorth(state);
  const incomePerSec = calculateTotalIncomePerSec(state);
  const businessesOwnedCount = Object.values(state.businesses).reduce(
    (sum, b) => sum + b.owned,
    0
  );
  const rankSummary = calculateRankSummary(state);

  return {
    cash: Math.round(state.cash * 100) / 100,
    bankBalance: Math.round(state.finance.bankBalance * 100) / 100,
    netWorth: Math.round(netWorth * 100) / 100,
    incomePerSec: Math.round(incomePerSec * 100) / 100,
    runEarnings: Math.round(state.runEarnings * 100) / 100,
    lifetimeEarnings: Math.round(state.lifetimeEarnings * 100) / 100,
    totalClicks: Math.floor(state.totalClicks),
    businessesOwnedCount: Math.floor(businessesOwnedCount),
    prestigePoints: Math.floor(state.prestigePoints),
    rankXp: Math.floor(rankSummary.xp),
    playTimeSeconds: Math.round(state.playTimeSeconds * 100) / 100,
  };
}
