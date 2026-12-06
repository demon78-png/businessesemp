import {
  ALL_BUSINESSES,
  MAX_BUSINESS_EXPANSION,
  MAX_BUSINESS_LEVEL,
  MAX_BUSINESS_STAFF,
  ORIGINAL_MANAGERS,
  ORIGINAL_UPGRADES,
  getBusinessById,
  getManagerById,
  getUpgradeById,
} from './catalog';
import {
  BANK_YIELD_PER_MIN,
  ECONOMY_STEP_SECONDS,
  HISTORY_STEP_SECONDS,
  INVESTMENT_INSTRUMENTS,
  MACRO_PHASES,
  MAX_ACTIVE_LOANS,
  MAX_FINANCIAL_SNAPSHOTS,
  MAX_TRANSACTION_HISTORY,
  getInvestmentById,
  getLoanOfferById,
  getMacroPhaseConfig,
} from './financeCatalog';
import {
  COUNTRY_MARKETS,
  GLOBAL_TICK_SECONDS,
  MAX_BRANCH_TIER,
  deriveConditionLabel,
  getMarketById,
} from './globalCatalog';
import {
  COMPENSATION_POLICIES,
  HR_TICK_SECONDS,
  MAX_EMPLOYEES,
  MAX_EMPLOYEE_RANK,
  MAX_EMPLOYEE_TRAINING,
  RANK_TITLES,
  REVIEW_COOLDOWN_MS,
  generateCandidatePool,
  getDepartmentById,
} from './hrCatalog';
import {
  ACQUISITION_TARGET_COMPANIES,
  COMPETITOR_PROFILES,
  MAX_COMPETITOR_ACTIVITY_LOG,
  MAX_COMPETITOR_MARKETS,
  MAX_COMPETITOR_RESEARCH_LEVEL,
  PRICING_STANCE_CONFIG,
  STRATEGIC_MA_TARGETS,
  getCompetitorDifficultyConfig,
  getCompetitorProfileById,
  getStrategicMaTargetById,
} from './competitorCatalog';
import { getMasteryTierById } from './masteryCatalog';
import {
  DAILY_CYCLE_MS,
  WEEKLY_CYCLE_MS,
  getAchievementById,
  getObjectiveById,
  getRankForXp,
} from './progressionCatalog';
import {
  getResearchGrantById,
  getResearchNodeById,
} from './researchCatalog';
import {
  areMarketUnlockRequirementsMet,
  calculateBorrowingLimit,
  calculateBranchCloseRefund,
  calculateBranchOpenCost,
  calculateBranchUpgradeCost,
  calculateBulkCost,
  calculateBusinessExpansionCost,
  calculateBusinessLevelCost,
  calculateClaimablePrestigePoints,
  calculateClickValue,
  calculateCompetitorAcquisitionCost,
  calculateCompetitorHireCost,
  calculateCompetitorMarketEntryCost,
  calculateCompetitorNetWorth,
  calculateCompetitorResearchCost,
  calculateCompetitorRevenuePerSec,
  calculateCompetitorUnitCost,
  calculateDomesticPreTaxProfitPerSec,
  calculateEmployeeProductivity,
  calculateGlobalExpansionSummary,
  calculateHRModifiers,
  calculateMarketLicenseCost,
  calculateMasterySummary,
  calculateNetWorth,
  calculateOfflineEarnings,
  calculatePreTaxProfitPerSec,
  calculateResearchModifiers,
  calculateRivalBuyoutCost,
  calculateSellRefund,
  calculateStaffAssignCost,
  calculateTotalGrossRevenuePerSec,
  calculateTotalLiabilities,
  calculateTotalOperatingCostPerSec,
  calculateTotalTaxPerSec,
  evaluateAchievementProgress,
  evaluateObjectiveProgress,
  isBusinessUnlocked,
  isResearchPrerequisitesMet,
} from './formulas';
import type {
  ActionResult,
  CompensationPolicy,
  CompetitorActivityEntry,
  CompetitorDifficultyId,
  CompetitorState,
  CompetitorsState,
  DepartmentId,
  EmployeeRecord,
  FinanceState,
  FinancialSnapshot,
  GameState,
  GlobalState,
  HRState,
  InvestmentHolding,
  LoanRecord,
  MarketBranchRecord,
  PlayerBusinessState,
  PlayerMarketState,
  PricingStance,
  ProgressionBaseline,
  ProgressionState,
  ResearchState,
  TransactionCategory,
  TransactionRecord,
} from '../types/game';

let txSeq = 1;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function appendTransaction(
  transactions: readonly TransactionRecord[],
  category: TransactionCategory,
  amount: number,
  description: string,
  relatedEntityId: string | null = null,
  timestamp: number = Date.now()
): TransactionRecord[] {
  const entry: TransactionRecord = {
    id: `tx_${timestamp}_${txSeq++}`,
    category,
    amount: round2(amount),
    timestamp,
    description,
    relatedEntityId,
  };
  return [entry, ...transactions].slice(0, MAX_TRANSACTION_HISTORY);
}

export function createInitialFinanceState(nowMs: number = Date.now()): FinanceState {
  const investments: Record<string, InvestmentHolding> = {};
  for (const inst of INVESTMENT_INSTRUMENTS) {
    investments[inst.id] = {
      instrumentId: inst.id,
      units: 0,
      avgCostPerUnit: 0,
      currentPrice: inst.basePrice,
      previousPrice: inst.basePrice,
      totalDividendsEarned: 0,
    };
  }

  const recovery = MACRO_PHASES[0];

  return {
    bankBalance: 0,
    bankYieldRatePerMin: BANK_YIELD_PER_MIN,
    totalInterestEarned: 0,
    totalTaxesPaid: 0,
    totalDividendsReceived: 0,
    loans: [],
    investments,
    transactions: [],
    history: [
      {
        timestamp: nowMs,
        cash: 0,
        bankBalance: 0,
        netWorth: 0,
        grossRevenuePerSec: 0,
        operatingCostPerSec: 0,
        taxPerSec: 0,
        netProfitPerSec: 0,
      },
    ],
    macro: {
      phase: recovery.phase,
      phaseElapsedSeconds: 0,
      phaseDurationSeconds: recovery.durationSeconds,
      demandMultiplier: recovery.demandMultiplier,
      inflationMultiplier: recovery.inflationMultiplier,
      cycleCount: 0,
    },
    economyTickAccumulator: 0,
    historyTickAccumulator: 0,
  };
}

export function createDefaultBusinessState(businessId: string): PlayerBusinessState {
  return {
    businessId,
    owned: 0,
    level: 1,
    expansionLevel: 0,
    reputation: 50,
    assignedStaff: 0,
    isShutdown: false,
    upgrades: {},
    totalInvested: 0,
  };
}

export function createInitialHRState(): HRState {
  return {
    employees: [],
    candidates: generateCandidatePool(0),
    policy: 'standard',
    totalPayrollPaid: 0,
    candidatePoolSeed: 0,
    hrTickAccumulator: 0,
  };
}

export function createInitialGlobalState(nowMs: number = Date.now()): GlobalState {
  const markets: Record<string, PlayerMarketState> = {};
  for (const m of COUNTRY_MARKETS) {
    const isStarter = m.id === 'market_usa';
    const initialShift = Math.round((1 + m.growthPotential * 0.5) * 1000) / 1000;
    markets[m.id] = {
      marketId: m.id,
      unlocked: isStarter,
      unlockedAt: isStarter ? nowMs : null,
      demandShift: initialShift,
      conditionLabel: deriveConditionLabel(initialShift),
    };
  }
  return {
    markets,
    branches: [],
    globalTickAccumulator: 0,
    cycleCount: 0,
  };
}

export function createInitialResearchState(initialRp: number = 0): ResearchState {
  const safeRp = Math.max(0, round2(initialRp));
  return {
    researchPoints: safeRp,
    totalResearchPointsEarned: safeRp,
    unlockedNodes: {},
  };
}

export function createBaselineFromState(state: {
  totalClicks: number;
  lifetimeEarnings: number;
  businesses: Record<string, PlayerBusinessState>;
  hr: HRState;
  global: GlobalState;
  research: ResearchState;
}): ProgressionBaseline {
  return {
    clicks: state.totalClicks,
    lifetimeEarnings: state.lifetimeEarnings,
    totalUnits: Object.values(state.businesses).reduce((sum, b) => sum + b.owned, 0),
    employeesHired: state.hr.employees.length,
    marketsEntered: Object.values(state.global.markets).filter((m) => m.unlocked).length,
    branchesActive: state.global.branches.length,
    researchUnlocked: Object.values(state.research.unlockedNodes).filter(Boolean).length,
  };
}

export function createInitialProgressionState(nowMs: number = Date.now()): ProgressionState {
  const emptyBaseline: ProgressionBaseline = {
    clicks: 0,
    lifetimeEarnings: 0,
    totalUnits: 0,
    employeesHired: 0,
    marketsEntered: 1,
    branchesActive: 0,
    researchUnlocked: 0,
  };
  return {
    xp: 0,
    achievementsClaimed: {},
    missionsClaimed: {},
    dailyClaimed: {},
    weeklyClaimed: {},
    dailyCycleStartAt: nowMs,
    weeklyCycleStartAt: nowMs,
    dailyBaseline: { ...emptyBaseline },
    weeklyBaseline: { ...emptyBaseline },
    claimedMasteryTiers: [],
    victoryAcknowledged: false,
  };
}

export function createInitialCompetitorsState(
  difficulty: CompetitorDifficultyId = 'standard',
  nowMs: number = Date.now()
): CompetitorsState {
  const diffCfg = getCompetitorDifficultyConfig(difficulty);
  const baseResearch = difficulty === 'tycoon' ? 2 : difficulty === 'hard' ? 1 : 0;

  const rivals: CompetitorState[] = COMPETITOR_PROFILES.map((profile, idx) => {
    const unitsOwned = Math.max(1, diffCfg.initialUnitsOffset + (idx % 2));
    const draft: CompetitorState = {
      id: profile.id,
      cash: round2(diffCfg.startingCapital * (0.9 + (idx % 3) * 0.1)),
      netWorth: 0,
      revenuePerSec: 0,
      unitsOwned,
      employees: unitsOwned,
      researchLevel: baseResearch,
      marketsUnlocked: 1,
      pricingStance: 'balanced',
      priceMultiplier: 1.0,
      acquisitions: 0,
      acquiredEntities: [],
      decisionAccumulator: (idx * diffCfg.decisionIntervalSeconds) / COMPETITOR_PROFILES.length,
      lastActionType: 'init',
      lastActionSummary: `Established headquarters in ${profile.headquarters} (${unitsOwned} units).`,
      lastActionAt: nowMs,
      acquiredByPlayer: false,
    };
    draft.revenuePerSec = calculateCompetitorRevenuePerSec(draft, diffCfg, 1);
    draft.netWorth = calculateCompetitorNetWorth(draft);
    return draft;
  });

  return {
    difficulty,
    playerPricingStance: 'balanced',
    rivals,
    activityLog: [],
    cycleCount: 0,
    playerAcquiredTargets: [],
    acquiredRivalIds: [],
  };
}

export function createInitialState(nowMs: number = Date.now()): GameState {
  const businesses: GameState['businesses'] = {};
  for (const b of ALL_BUSINESSES) {
    businesses[b.id] = createDefaultBusinessState(b.id);
  }

  const upgrades: GameState['upgrades'] = {};
  for (const u of ORIGINAL_UPGRADES) {
    upgrades[u.id] = false;
  }

  const managers: GameState['managers'] = {};
  for (const m of ORIGINAL_MANAGERS) {
    managers[m.id] = false;
  }

  return {
    version: 2,
    cash: 0,
    runEarnings: 0,
    lifetimeEarnings: 0,
    totalClicks: 0,
    playTimeSeconds: 0,
    prestigePoints: 0,
    prestigeCount: 0,
    businesses,
    upgrades,
    managers,
    finance: createInitialFinanceState(nowMs),
    hr: createInitialHRState(),
    global: createInitialGlobalState(nowMs),
    research: createInitialResearchState(0),
    progression: createInitialProgressionState(nowMs),
    competitors: createInitialCompetitorsState('standard', nowMs),
    settings: {
      particlesEnabled: true,
      soundEnabled: true,
    },
    createdAt: nowMs,
    lastSavedAt: nowMs,
    lastOfflineClaimAt: nowMs,
  };
}

export function performClick(state: GameState): { state: GameState; earned: number } {
  const earned = calculateClickValue(state);
  return {
    earned,
    state: {
      ...state,
      cash: round2(state.cash + earned),
      runEarnings: round2(state.runEarnings + earned),
      lifetimeEarnings: round2(state.lifetimeEarnings + earned),
      totalClicks: state.totalClicks + 1,
      progression: {
        ...state.progression,
        xp: state.progression.xp + 1,
      },
    },
  };
}

function advanceEconomyCycle(
  state: GameState,
  dtSeconds: number,
  nowMs: number
): GameState {
  let cash = state.cash;
  let runEarnings = state.runEarnings;
  let lifetimeEarnings = state.lifetimeEarnings;
  let finance = state.finance;

  // 1. Advance macroeconomic phase
  let nextPhaseElapsed = finance.macro.phaseElapsedSeconds + dtSeconds;
  let macro = finance.macro;
  if (nextPhaseElapsed >= macro.phaseDurationSeconds) {
    const idx = MACRO_PHASES.findIndex((p) => p.phase === macro.phase);
    const nextCfg = MACRO_PHASES[(idx + 1) % MACRO_PHASES.length];
    macro = {
      phase: nextCfg.phase,
      phaseElapsedSeconds: nextPhaseElapsed - macro.phaseDurationSeconds,
      phaseDurationSeconds: nextCfg.durationSeconds,
      demandMultiplier: nextCfg.demandMultiplier,
      inflationMultiplier: nextCfg.inflationMultiplier,
      cycleCount: macro.cycleCount + (idx + 1 >= MACRO_PHASES.length ? 1 : 0),
    };
  } else {
    macro = { ...macro, phaseElapsedSeconds: nextPhaseElapsed };
  }

  // 2. Process loan repayment schedule
  let transactions = finance.transactions;
  const updatedLoans: LoanRecord[] = [];
  for (const loan of finance.loans) {
    let secondsUntilDue = loan.secondsUntilNextDue - dtSeconds;
    let remainingBalance = loan.remainingBalance;
    let paidInstallments = loan.paidInstallments;
    let missedPayments = loan.missedPayments;

    while (secondsUntilDue <= 0 && remainingBalance > 0.01) {
      secondsUntilDue += loan.intervalSeconds;
      const due = Math.min(remainingBalance, loan.installmentAmount);
      if (cash + 1e-6 >= due) {
        cash = Math.max(0, round2(cash - due));
        remainingBalance = Math.max(0, round2(remainingBalance - due));
        paidInstallments += 1;
        transactions = appendTransaction(
          transactions,
          'loan',
          -due,
          `Installment #${paidInstallments} for ${loan.name}`,
          loan.id,
          nowMs
        );
      } else if (finance.bankBalance + 1e-6 >= due) {
        finance = {
          ...finance,
          bankBalance: Math.max(0, round2(finance.bankBalance - due)),
        };
        remainingBalance = Math.max(0, round2(remainingBalance - due));
        paidInstallments += 1;
        transactions = appendTransaction(
          transactions,
          'loan',
          -due,
          `Installment #${paidInstallments} for ${loan.name} (from Bank)`,
          loan.id,
          nowMs
        );
      } else {
        missedPayments += 1;
        const penalty = round2(remainingBalance * 0.02);
        remainingBalance = round2(remainingBalance + penalty);
        transactions = appendTransaction(
          transactions,
          'loan',
          0,
          `Missed payment on ${loan.name}: +$${penalty.toFixed(2)} late fee`,
          loan.id,
          nowMs
        );
      }
    }

    if (remainingBalance > 0.01) {
      updatedLoans.push({
        ...loan,
        remainingBalance,
        paidInstallments,
        missedPayments,
        secondsUntilNextDue: secondsUntilDue,
      });
    }
  }

  // 3. Periodic 10s economy step: bank interest, investment prices & dividends
  let economyAcc = finance.economyTickAccumulator + dtSeconds;
  let bankBalance = finance.bankBalance;
  let totalInterestEarned = finance.totalInterestEarned;
  let totalDividendsReceived = finance.totalDividendsReceived;
  let investments = finance.investments;

  while (economyAcc >= ECONOMY_STEP_SECONDS) {
    economyAcc -= ECONOMY_STEP_SECONDS;
    const hrMods = calculateHRModifiers(state);
    const researchMods = calculateResearchModifiers(state);

    // Bank interest for 10s (1/6th of a minute), enhanced by CFO / Finance team and Finance R&D
    if (bankBalance > 0) {
      const effectiveYieldPerMin =
        finance.bankYieldRatePerMin *
        hrMods.bankYieldBonusMultiplier *
        researchMods.bankYieldMultiplier;
      const interest = round2(bankBalance * (effectiveYieldPerMin / 6));
      if (interest >= 0.01) {
        bankBalance = round2(bankBalance + interest);
        totalInterestEarned = round2(totalInterestEarned + interest);
        runEarnings = round2(runEarnings + interest);
        lifetimeEarnings = round2(lifetimeEarnings + interest);
        transactions = appendTransaction(
          transactions,
          'dividend',
          interest,
          'Treasury bank interest payout',
          'bank',
          nowMs
        );
      }
    }

    // Investment price movement & dividends
    const macroCfg = getMacroPhaseConfig(macro.phase);
    const nextInvestments: Record<string, InvestmentHolding> = { ...investments };
    let cycleDivTotal = 0;

    for (const def of INVESTMENT_INSTRUMENTS) {
      const cur = nextInvestments[def.id] ?? {
        instrumentId: def.id,
        units: 0,
        avgCostPerUnit: 0,
        currentPrice: def.basePrice,
        previousPrice: def.basePrice,
        totalDividendsEarned: 0,
      };
      // Deterministic pseudo-random oscillation + macro drift
      const seedWave = Math.sin(
        (state.playTimeSeconds + def.basePrice) * 0.37 + macro.cycleCount * 1.7
      );
      const pctMove = macroCfg.marketDrift + seedWave * def.volatility;
      const clampedMove = Math.max(-0.12, Math.min(0.14, pctMove));
      const newPrice = Math.max(
        round2(def.basePrice * 0.25),
        round2(cur.currentPrice * (1 + clampedMove))
      );

      let divPayout = 0;
      if (cur.units > 0) {
        divPayout = round2(
          cur.units * newPrice * def.dividendYieldPerCycle * researchMods.dividendYieldMultiplier
        );
        if (divPayout >= 0.01) {
          cycleDivTotal = round2(cycleDivTotal + divPayout);
        } else {
          divPayout = 0;
        }
      }

      nextInvestments[def.id] = {
        ...cur,
        previousPrice: cur.currentPrice,
        currentPrice: newPrice,
        totalDividendsEarned: round2(cur.totalDividendsEarned + divPayout),
      };
    }

    investments = nextInvestments;
    if (cycleDivTotal > 0) {
      cash = round2(cash + cycleDivTotal);
      runEarnings = round2(runEarnings + cycleDivTotal);
      lifetimeEarnings = round2(lifetimeEarnings + cycleDivTotal);
      totalDividendsReceived = round2(totalDividendsReceived + cycleDivTotal);
      transactions = appendTransaction(
        transactions,
        'dividend',
        cycleDivTotal,
        'Investment dividend distribution',
        null,
        nowMs
      );
    }
  }

  // 4. HR Morale & Experience cycle every 10s
  let hr = state.hr;
  let hrAcc = hr.hrTickAccumulator + dtSeconds;
  if (hrAcc >= HR_TICK_SECONDS) {
    hrAcc -= HR_TICK_SECONDS;
    if (hr.employees.length > 0) {
      const policyCfg = COMPENSATION_POLICIES[hr.policy];
      const hasCeo = hr.employees.some((e) => e.isExecutive && e.executiveCode === 'CEO');
      const ceoBuffer = hasCeo ? 0.25 : 0;
      const moraleDelta = policyCfg.moraleDeltaPerCycle + ceoBuffer;
      hr = {
        ...hr,
        hrTickAccumulator: hrAcc,
        employees: hr.employees.map((emp) => ({
          ...emp,
          morale: Math.max(5, Math.min(100, Math.round((emp.morale + moraleDelta) * 10) / 10)),
          experience: Math.round((emp.experience + 0.02) * 100) / 100,
        })),
      };
    } else {
      hr = { ...hr, hrTickAccumulator: hrAcc };
    }
  } else {
    hr = { ...hr, hrTickAccumulator: hrAcc };
  }

  // 5. Global market demand conditions update every 15s
  let global = state.global;
  let globalAcc = global.globalTickAccumulator + dtSeconds;
  if (globalAcc >= GLOBAL_TICK_SECONDS) {
    globalAcc -= GLOBAL_TICK_SECONDS;
    const nextCycle = global.cycleCount + 1;
    const nextMarkets: Record<string, PlayerMarketState> = { ...global.markets };
    for (const def of COUNTRY_MARKETS) {
      const prevMarket = nextMarkets[def.id];
      const wave = Math.sin(nextCycle * 0.65 + def.mapX * 0.03 + def.mapY * 0.02);
      const rawShift = 1 + def.growthPotential * 0.8 + wave * 0.08;
      const demandShift = Math.max(0.88, Math.min(1.2, Math.round(rawShift * 1000) / 1000));
      nextMarkets[def.id] = {
        marketId: def.id,
        unlocked: prevMarket?.unlocked ?? def.id === 'market_usa',
        unlockedAt: prevMarket?.unlockedAt ?? null,
        demandShift,
        conditionLabel: deriveConditionLabel(demandShift),
      };
    }
    global = {
      ...global,
      markets: nextMarkets,
      globalTickAccumulator: globalAcc,
      cycleCount: nextCycle,
    };
  } else {
    global = { ...global, globalTickAccumulator: globalAcc };
  }

  // 6. Financial snapshot history every 5s
  let historyAcc = finance.historyTickAccumulator + dtSeconds;
  let history = finance.history;
  const intermediateState: GameState = {
    ...state,
    cash,
    runEarnings,
    lifetimeEarnings,
    hr,
    global,
    finance: {
      ...finance,
      bankBalance,
      totalInterestEarned,
      totalDividendsReceived,
      loans: updatedLoans,
      investments,
      transactions,
      macro,
      economyTickAccumulator: economyAcc,
      historyTickAccumulator: historyAcc,
    },
  };

  if (historyAcc >= HISTORY_STEP_SECONDS) {
    historyAcc -= HISTORY_STEP_SECONDS;
    const gross = calculateTotalGrossRevenuePerSec(intermediateState);
    const expenses = calculateTotalOperatingCostPerSec(intermediateState);
    const preTax = calculatePreTaxProfitPerSec(intermediateState);
    const hrModsSnap = calculateHRModifiers(intermediateState);
    const tax = calculateTotalTaxPerSec(intermediateState);
    const netProfit = preTax - hrModsSnap.payrollPerSec - tax;
    const snapshot: FinancialSnapshot = {
      timestamp: nowMs,
      cash: round2(cash),
      bankBalance: round2(bankBalance),
      netWorth: calculateNetWorth(intermediateState),
      grossRevenuePerSec: round2(gross),
      operatingCostPerSec: round2(expenses + hrModsSnap.payrollPerSec),
      taxPerSec: round2(tax),
      netProfitPerSec: round2(netProfit),
    };
    history = [...history, snapshot].slice(-MAX_FINANCIAL_SNAPSHOTS);
  }

  return {
    ...intermediateState,
    finance: {
      ...intermediateState.finance,
      history,
      historyTickAccumulator: historyAcc,
    },
  };
}

export function tickSimulation(
  state: GameState,
  dtSeconds: number,
  nowMs: number = Date.now()
): GameState {
  if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) {
    return state;
  }
  const clampedDt = Math.min(dtSeconds, 1);
  const domesticPreTax = calculateDomesticPreTaxProfitPerSec(state);
  const globalSummary = calculateGlobalExpansionSummary(state);
  const combinedPreTax = domesticPreTax + globalSummary.branchPreTaxProfitPerSec;
  const hrMods = calculateHRModifiers(state);
  const payrollPerSec = hrMods.payrollPerSec;
  const taxPerSec = calculateTotalTaxPerSec(state);
  const netCashFlowPerSec = combinedPreTax - payrollPerSec - taxPerSec;
  const cashDelta = netCashFlowPerSec * clampedDt;
  const payrollShortfall = payrollPerSec > 0 && state.cash + cashDelta < -1e-6;
  const nextCash = Math.max(0, state.cash + cashDelta);
  const earned = Math.max(0, cashDelta);
  const taxPaid = taxPerSec * clampedDt;
  const payrollPaid = Math.min(
    state.cash + Math.max(0, combinedPreTax * clampedDt),
    payrollPerSec * clampedDt
  );

  let nextHr = {
    ...state.hr,
    totalPayrollPaid: state.hr.totalPayrollPaid + Math.max(0, payrollPaid),
  };

  if (payrollShortfall && nextHr.employees.length > 0) {
    const penalty = 0.5 * clampedDt;
    nextHr = {
      ...nextHr,
      employees: nextHr.employees.map((emp) => ({
        ...emp,
        morale: Math.max(5, Math.round((emp.morale - penalty) * 100) / 100),
      })),
    };
  }

  const researchMods = calculateResearchModifiers(state);
  const rpGained = Math.max(0, researchMods.rpPerSec * clampedDt);
  const xpGained = (0.25 + (earned > 0 ? 0.25 : 0)) * clampedDt;

  let nextProgression = {
    ...state.progression,
    xp: state.progression.xp + xpGained,
  };
  if (nowMs >= nextProgression.dailyCycleStartAt + DAILY_CYCLE_MS) {
    nextProgression = {
      ...nextProgression,
      dailyCycleStartAt: nowMs,
      dailyClaimed: {},
      dailyBaseline: createBaselineFromState(state),
    };
  }
  if (nowMs >= nextProgression.weeklyCycleStartAt + WEEKLY_CYCLE_MS) {
    nextProgression = {
      ...nextProgression,
      weeklyCycleStartAt: nowMs,
      weeklyClaimed: {},
      weeklyBaseline: createBaselineFromState(state),
    };
  }

  const baseUpdated: GameState = {
    ...state,
    cash: nextCash,
    runEarnings: state.runEarnings + earned,
    lifetimeEarnings: state.lifetimeEarnings + earned,
    playTimeSeconds: state.playTimeSeconds + clampedDt,
    hr: nextHr,
    research: {
      ...state.research,
      researchPoints: state.research.researchPoints + rpGained,
      totalResearchPointsEarned: state.research.totalResearchPointsEarned + rpGained,
    },
    progression: nextProgression,
    finance: {
      ...state.finance,
      totalTaxesPaid: state.finance.totalTaxesPaid + taxPaid,
    },
  };

  const afterEconomy = advanceEconomyCycle(baseUpdated, clampedDt, nowMs);
  return advanceCompetitors(afterEconomy, clampedDt, nowMs);
}

// =========================================================================
// BANKING, LOANS & INVESTMENTS
// =========================================================================

export function depositToBank(
  state: GameState,
  amount: number,
  nowMs: number = Date.now()
): ActionResult {
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, state, error: 'Deposit amount must be positive.' };
  }
  const rounded = round2(amount);
  if (rounded <= 0 || state.cash + 1e-6 < rounded) {
    return { ok: false, state, error: 'Insufficient cash for deposit.' };
  }

  return {
    ok: true,
    state: {
      ...state,
      cash: Math.max(0, round2(state.cash - rounded)),
      finance: {
        ...state.finance,
        bankBalance: round2(state.finance.bankBalance + rounded),
        transactions: appendTransaction(
          state.finance.transactions,
          'bank_transfer',
          -rounded,
          `Deposited $${rounded.toLocaleString()} into Corporate Treasury`,
          'bank',
          nowMs
        ),
      },
    },
  };
}

export function withdrawFromBank(
  state: GameState,
  amount: number,
  nowMs: number = Date.now()
): ActionResult {
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, state, error: 'Withdrawal amount must be positive.' };
  }
  const rounded = round2(amount);
  if (rounded <= 0 || state.finance.bankBalance + 1e-6 < rounded) {
    return { ok: false, state, error: 'Insufficient treasury bank balance.' };
  }

  return {
    ok: true,
    state: {
      ...state,
      cash: round2(state.cash + rounded),
      finance: {
        ...state.finance,
        bankBalance: Math.max(0, round2(state.finance.bankBalance - rounded)),
        transactions: appendTransaction(
          state.finance.transactions,
          'bank_transfer',
          rounded,
          `Withdrew $${rounded.toLocaleString()} from Corporate Treasury`,
          'bank',
          nowMs
        ),
      },
    },
  };
}

export function takeLoan(
  state: GameState,
  offerId: string,
  principal: number,
  nowMs: number = Date.now()
): ActionResult {
  const offer = getLoanOfferById(offerId);
  if (!offer) {
    return { ok: false, state, error: 'Unknown loan product.' };
  }
  if (state.finance.loans.length >= MAX_ACTIVE_LOANS) {
    return {
      ok: false,
      state,
      error: `Maximum of ${MAX_ACTIVE_LOANS} active loans allowed simultaneously.`,
    };
  }
  if (state.finance.loans.some((l) => l.missedPayments > 0)) {
    return {
      ok: false,
      state,
      error: 'Resolve overdue loans before borrowing additional capital.',
    };
  }
  const cleanPrincipal = round2(principal);
  if (
    !Number.isFinite(cleanPrincipal) ||
    cleanPrincipal < offer.minPrincipal ||
    cleanPrincipal > offer.maxPrincipal
  ) {
    return {
      ok: false,
      state,
      error: `Principal must be between $${offer.minPrincipal.toLocaleString()} and $${offer.maxPrincipal.toLocaleString()}.`,
    };
  }

  const limit = calculateBorrowingLimit(state);
  const currentDebt = calculateTotalLiabilities(state);
  if (currentDebt + cleanPrincipal > limit + 1e-6) {
    return {
      ok: false,
      state,
      error: `Exceeds borrowing limit ($${Math.floor(limit - currentDebt).toLocaleString()} remaining capacity).`,
    };
  }

  const totalOwed = round2(cleanPrincipal * (1 + offer.interestRate));
  const installmentAmount = round2(totalOwed / offer.installments);
  const newLoan: LoanRecord = {
    id: `loan_${nowMs}_${txSeq++}`,
    offerId: offer.id,
    name: offer.name,
    principal: cleanPrincipal,
    interestRate: offer.interestRate,
    totalOwed,
    remainingBalance: totalOwed,
    installmentAmount,
    totalInstallments: offer.installments,
    paidInstallments: 0,
    missedPayments: 0,
    intervalSeconds: offer.intervalSeconds,
    secondsUntilNextDue: offer.intervalSeconds,
    createdAt: nowMs,
  };

  return {
    ok: true,
    state: {
      ...state,
      cash: round2(state.cash + cleanPrincipal),
      finance: {
        ...state.finance,
        loans: [...state.finance.loans, newLoan],
        transactions: appendTransaction(
          state.finance.transactions,
          'loan',
          cleanPrincipal,
          `Originated ${offer.name} ($${cleanPrincipal.toLocaleString()} principal)`,
          newLoan.id,
          nowMs
        ),
      },
    },
  };
}

export function repayLoan(
  state: GameState,
  loanId: string,
  payFull: boolean,
  nowMs: number = Date.now()
): ActionResult {
  const loan = state.finance.loans.find((l) => l.id === loanId);
  if (!loan) {
    return { ok: false, state, error: 'Loan not found.' };
  }

  const payAmount = payFull
    ? loan.remainingBalance
    : Math.min(loan.remainingBalance, loan.installmentAmount);

  if (state.cash + 1e-6 < payAmount) {
    return { ok: false, state, error: 'Insufficient cash to make repayment.' };
  }

  const remainingBalance = Math.max(0, round2(loan.remainingBalance - payAmount));
  const nextLoans =
    remainingBalance <= 0.01
      ? state.finance.loans.filter((l) => l.id !== loanId)
      : state.finance.loans.map((l) =>
          l.id === loanId
            ? {
                ...l,
                remainingBalance,
                paidInstallments: l.paidInstallments + 1,
                missedPayments: 0,
                secondsUntilNextDue: l.intervalSeconds,
              }
            : l
        );

  return {
    ok: true,
    state: {
      ...state,
      cash: Math.max(0, round2(state.cash - payAmount)),
      finance: {
        ...state.finance,
        loans: nextLoans,
        transactions: appendTransaction(
          state.finance.transactions,
          'loan',
          -payAmount,
          payFull ? `Paid off ${loan.name}` : `Early installment on ${loan.name}`,
          loan.id,
          nowMs
        ),
      },
    },
  };
}

export function buyInvestment(
  state: GameState,
  instrumentId: string,
  units: number,
  nowMs: number = Date.now()
): ActionResult {
  const def = getInvestmentById(instrumentId);
  if (!def) {
    return { ok: false, state, error: 'Unknown investment instrument.' };
  }
  if (!Number.isInteger(units) || units <= 0) {
    return { ok: false, state, error: 'Investment share quantity must be a positive integer.' };
  }

  const cur = state.finance.investments[instrumentId] ?? {
    instrumentId,
    units: 0,
    avgCostPerUnit: 0,
    currentPrice: def.basePrice,
    previousPrice: def.basePrice,
    totalDividendsEarned: 0,
  };
  const totalCost = round2(cur.currentPrice * units);
  if (state.cash + 1e-6 < totalCost) {
    return { ok: false, state, error: `Insufficient cash for ${units} ${def.ticker}.` };
  }

  const nextUnits = cur.units + units;
  const totalBasis = cur.units * cur.avgCostPerUnit + totalCost;
  const nextAvg = round2(totalBasis / nextUnits);

  return {
    ok: true,
    state: {
      ...state,
      cash: Math.max(0, round2(state.cash - totalCost)),
      finance: {
        ...state.finance,
        investments: {
          ...state.finance.investments,
          [instrumentId]: {
            ...cur,
            units: nextUnits,
            avgCostPerUnit: nextAvg,
          },
        },
        transactions: appendTransaction(
          state.finance.transactions,
          'investment',
          -totalCost,
          `Bought ${units} ${def.ticker} @ $${cur.currentPrice.toFixed(2)}`,
          instrumentId,
          nowMs
        ),
      },
    },
  };
}

export function sellInvestment(
  state: GameState,
  instrumentId: string,
  units: number,
  nowMs: number = Date.now()
): ActionResult {
  const def = getInvestmentById(instrumentId);
  if (!def) {
    return { ok: false, state, error: 'Unknown investment instrument.' };
  }
  const cur = state.finance.investments[instrumentId];
  if (!cur || !Number.isInteger(units) || units <= 0 || units > cur.units) {
    return { ok: false, state, error: 'Insufficient shares held to sell.' };
  }

  const proceeds = round2(cur.currentPrice * units);
  const nextUnits = cur.units - units;

  return {
    ok: true,
    state: {
      ...state,
      cash: round2(state.cash + proceeds),
      finance: {
        ...state.finance,
        investments: {
          ...state.finance.investments,
          [instrumentId]: {
            ...cur,
            units: nextUnits,
            avgCostPerUnit: nextUnits === 0 ? 0 : cur.avgCostPerUnit,
          },
        },
        transactions: appendTransaction(
          state.finance.transactions,
          'investment',
          proceeds,
          `Sold ${units} ${def.ticker} @ $${cur.currentPrice.toFixed(2)}`,
          instrumentId,
          nowMs
        ),
      },
    },
  };
}

// =========================================================================
// BUSINESS, UPGRADE, MANAGER & PRESTIGE ACTIONS (WITH LEDGER LOGGING)
// =========================================================================

export function buyBusiness(
  state: GameState,
  businessId: string,
  quantity: number,
  nowMs: number = Date.now()
): ActionResult {
  const business = getBusinessById(businessId);
  if (!business) {
    return { ok: false, state, error: 'Unknown business.' };
  }
  if (!isBusinessUnlocked(business, state)) {
    return { ok: false, state, error: `${business.name} is still locked.` };
  }
  if (!Number.isInteger(quantity) || quantity <= 0) {
    return { ok: false, state, error: 'Invalid purchase quantity.' };
  }

  const current = state.businesses[businessId] ?? createDefaultBusinessState(businessId);
  const totalCost = calculateBulkCost(
    business.baseCost,
    business.costGrowthRate,
    current.owned,
    quantity
  );

  if (!Number.isFinite(totalCost) || state.cash + 1e-6 < totalCost) {
    return {
      ok: false,
      state,
      error: `Insufficient funds for ${quantity}x ${business.name}.`,
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      cash: Math.max(0, round2(state.cash - totalCost)),
      businesses: {
        ...state.businesses,
        [businessId]: {
          ...current,
          owned: current.owned + quantity,
          totalInvested: round2(current.totalInvested + totalCost),
        },
      },
      progression: {
        ...state.progression,
        xp: state.progression.xp + Math.min(25, 4 + Math.floor(quantity / 2)),
      },
      finance: {
        ...state.finance,
        transactions: appendTransaction(
          state.finance.transactions,
          'business_purchase',
          -totalCost,
          `Purchased ${quantity}x ${business.name}`,
          businessId,
          nowMs
        ),
      },
    },
  };
}

export function upgradeBusinessLevel(
  state: GameState,
  businessId: string,
  nowMs: number = Date.now()
): ActionResult {
  const business = getBusinessById(businessId);
  if (!business) return { ok: false, state, error: 'Unknown business.' };
  const current = state.businesses[businessId] ?? createDefaultBusinessState(businessId);
  if (current.owned < 1) {
    return { ok: false, state, error: 'Purchase at least 1 unit first.' };
  }
  if (current.level >= MAX_BUSINESS_LEVEL) {
    return { ok: false, state, error: 'Business is already at maximum level.' };
  }
  const cost = calculateBusinessLevelCost(business, current.level);
  if (state.cash + 1e-6 < cost) {
    return { ok: false, state, error: 'Insufficient funds to level up business.' };
  }

  return {
    ok: true,
    state: {
      ...state,
      cash: Math.max(0, round2(state.cash - cost)),
      businesses: {
        ...state.businesses,
        [businessId]: {
          ...current,
          level: current.level + 1,
          reputation: Math.min(100, current.reputation + 2),
          totalInvested: round2(current.totalInvested + cost),
        },
      },
      finance: {
        ...state.finance,
        transactions: appendTransaction(
          state.finance.transactions,
          'business_upgrade',
          -cost,
          `Upgraded ${business.name} to Level ${current.level + 1}`,
          businessId,
          nowMs
        ),
      },
    },
  };
}

export function expandBusiness(
  state: GameState,
  businessId: string,
  nowMs: number = Date.now()
): ActionResult {
  const business = getBusinessById(businessId);
  if (!business) return { ok: false, state, error: 'Unknown business.' };
  const current = state.businesses[businessId] ?? createDefaultBusinessState(businessId);
  if (current.owned < 1) {
    return { ok: false, state, error: 'Purchase at least 1 unit before expanding.' };
  }
  if (current.expansionLevel >= MAX_BUSINESS_EXPANSION) {
    return { ok: false, state, error: 'Business is already at maximum expansion.' };
  }
  const cost = calculateBusinessExpansionCost(business, current.expansionLevel);
  if (state.cash + 1e-6 < cost) {
    return { ok: false, state, error: 'Insufficient funds for business expansion.' };
  }

  return {
    ok: true,
    state: {
      ...state,
      cash: Math.max(0, round2(state.cash - cost)),
      businesses: {
        ...state.businesses,
        [businessId]: {
          ...current,
          expansionLevel: current.expansionLevel + 1,
          reputation: Math.min(100, current.reputation + 4),
          totalInvested: round2(current.totalInvested + cost),
        },
      },
      finance: {
        ...state.finance,
        transactions: appendTransaction(
          state.finance.transactions,
          'business_upgrade',
          -cost,
          `Expanded ${business.name} (Tier ${current.expansionLevel + 1})`,
          businessId,
          nowMs
        ),
      },
    },
  };
}

export function assignBusinessStaff(
  state: GameState,
  businessId: string,
  delta: 1 | -1,
  nowMs: number = Date.now()
): ActionResult {
  const business = getBusinessById(businessId);
  if (!business) return { ok: false, state, error: 'Unknown business.' };
  const current = state.businesses[businessId] ?? createDefaultBusinessState(businessId);
  if (current.owned < 1) {
    return { ok: false, state, error: 'Purchase at least 1 unit before assigning staff.' };
  }

  if (delta === -1) {
    if (current.assignedStaff <= 0) {
      return { ok: false, state, error: 'No staff assigned to remove.' };
    }
    return {
      ok: true,
      state: {
        ...state,
        businesses: {
          ...state.businesses,
          [businessId]: {
            ...current,
            assignedStaff: current.assignedStaff - 1,
          },
        },
      },
    };
  }

  if (current.assignedStaff >= MAX_BUSINESS_STAFF) {
    return { ok: false, state, error: 'Maximum staff capacity reached.' };
  }
  const cost = calculateStaffAssignCost(business, current.assignedStaff);
  if (state.cash + 1e-6 < cost) {
    return { ok: false, state, error: 'Insufficient funds to assign staff.' };
  }

  return {
    ok: true,
    state: {
      ...state,
      cash: Math.max(0, round2(state.cash - cost)),
      businesses: {
        ...state.businesses,
        [businessId]: {
          ...current,
          assignedStaff: current.assignedStaff + 1,
          reputation: Math.min(100, current.reputation + 1),
          totalInvested: round2(current.totalInvested + cost),
        },
      },
      finance: {
        ...state.finance,
        transactions: appendTransaction(
          state.finance.transactions,
          'business_upgrade',
          -cost,
          `Assigned staff to ${business.name}`,
          businessId,
          nowMs
        ),
      },
    },
  };
}

export function buyBusinessPathUpgrade(
  state: GameState,
  businessId: string,
  upgradeId: string,
  nowMs: number = Date.now()
): ActionResult {
  const business = getBusinessById(businessId);
  if (!business) return { ok: false, state, error: 'Unknown business.' };
  const current = state.businesses[businessId] ?? createDefaultBusinessState(businessId);
  if (current.owned < 1) {
    return { ok: false, state, error: 'Purchase at least 1 unit first.' };
  }
  const upgDef = business.upgradePath.find((u) => u.id === upgradeId);
  if (!upgDef) return { ok: false, state, error: 'Unknown business upgrade.' };
  if (current.upgrades[upgradeId]) {
    return { ok: false, state, error: 'Business upgrade already purchased.' };
  }

  const cost = round2(business.baseCost * upgDef.costMultiplier);
  if (state.cash + 1e-6 < cost) {
    return { ok: false, state, error: 'Insufficient funds for business upgrade.' };
  }

  return {
    ok: true,
    state: {
      ...state,
      cash: Math.max(0, round2(state.cash - cost)),
      businesses: {
        ...state.businesses,
        [businessId]: {
          ...current,
          reputation: Math.min(100, current.reputation + upgDef.reputationGain),
          upgrades: {
            ...current.upgrades,
            [upgradeId]: true,
          },
          totalInvested: round2(current.totalInvested + cost),
        },
      },
      finance: {
        ...state.finance,
        transactions: appendTransaction(
          state.finance.transactions,
          'business_upgrade',
          -cost,
          `Purchased ${upgDef.name}`,
          businessId,
          nowMs
        ),
      },
    },
  };
}

export function toggleBusinessShutdown(
  state: GameState,
  businessId: string
): ActionResult {
  const business = getBusinessById(businessId);
  if (!business) return { ok: false, state, error: 'Unknown business.' };
  const current = state.businesses[businessId] ?? createDefaultBusinessState(businessId);
  if (current.owned < 1) {
    return { ok: false, state, error: 'Cannot shut down an unowned business.' };
  }

  return {
    ok: true,
    state: {
      ...state,
      businesses: {
        ...state.businesses,
        [businessId]: {
          ...current,
          isShutdown: !current.isShutdown,
        },
      },
    },
  };
}

export function sellBusinessUnits(
  state: GameState,
  businessId: string,
  quantity: number,
  nowMs: number = Date.now()
): ActionResult {
  const business = getBusinessById(businessId);
  if (!business) return { ok: false, state, error: 'Unknown business.' };
  const current = state.businesses[businessId] ?? createDefaultBusinessState(businessId);
  if (!Number.isInteger(quantity) || quantity <= 0 || quantity > current.owned) {
    return { ok: false, state, error: 'Invalid quantity to sell.' };
  }

  const refund = calculateSellRefund(
    business.baseCost,
    business.costGrowthRate,
    current.owned,
    quantity
  );
  const nextOwned = current.owned - quantity;
  const remainingRatio = current.owned > 0 ? nextOwned / current.owned : 0;
  const nextEmployees =
    nextOwned === 0 && state.hr.employees.some((e) => e.assignedBusinessId === businessId)
      ? state.hr.employees.map((e) =>
          e.assignedBusinessId === businessId ? { ...e, assignedBusinessId: null } : e
        )
      : state.hr.employees;

  return {
    ok: true,
    state: {
      ...state,
      cash: round2(state.cash + refund),
      businesses: {
        ...state.businesses,
        [businessId]: {
          ...current,
          owned: nextOwned,
          isShutdown: nextOwned === 0 ? false : current.isShutdown,
          assignedStaff: nextOwned === 0 ? 0 : current.assignedStaff,
          totalInvested: round2(current.totalInvested * remainingRatio),
        },
      },
      ...(nextEmployees !== state.hr.employees
        ? {
            hr: {
              ...state.hr,
              employees: nextEmployees,
            },
          }
        : {}),
      finance: {
        ...state.finance,
        transactions: appendTransaction(
          state.finance.transactions,
          'business_sale',
          refund,
          `Sold ${quantity}x ${business.name}`,
          businessId,
          nowMs
        ),
      },
    },
  };
}

export function buyUpgrade(
  state: GameState,
  upgradeId: string,
  nowMs: number = Date.now()
): ActionResult {
  const upgrade = getUpgradeById(upgradeId);
  if (!upgrade) {
    return { ok: false, state, error: 'Unknown upgrade.' };
  }
  if (state.upgrades[upgradeId]) {
    return { ok: false, state, error: 'Upgrade already purchased.' };
  }
  if (upgrade.requiredBusinessId) {
    const reqOwned = state.businesses[upgrade.requiredBusinessId]?.owned ?? 0;
    const minOwned = upgrade.requiredBusinessOwned ?? 1;
    if (reqOwned < minOwned) {
      return {
        ok: false,
        state,
        error: `Requires at least ${minOwned} owned unit(s) first.`,
      };
    }
  }
  if (state.cash + 1e-6 < upgrade.cost) {
    return { ok: false, state, error: 'Insufficient funds for upgrade.' };
  }

  return {
    ok: true,
    state: {
      ...state,
      cash: Math.max(0, round2(state.cash - upgrade.cost)),
      upgrades: {
        ...state.upgrades,
        [upgradeId]: true,
      },
      finance: {
        ...state.finance,
        transactions: appendTransaction(
          state.finance.transactions,
          'business_upgrade',
          -upgrade.cost,
          `Purchased upgrade: ${upgrade.name}`,
          upgradeId,
          nowMs
        ),
      },
    },
  };
}

export function hireManager(
  state: GameState,
  managerId: string,
  nowMs: number = Date.now()
): ActionResult {
  const manager = getManagerById(managerId);
  if (!manager) {
    return { ok: false, state, error: 'Unknown manager.' };
  }
  if (state.managers[managerId]) {
    return { ok: false, state, error: 'Manager already hired.' };
  }
  const businessOwned = state.businesses[manager.businessId]?.owned ?? 0;
  if (businessOwned < 1) {
    return {
      ok: false,
      state,
      error: 'Own at least 1 unit of this business before hiring its manager.',
    };
  }
  if (state.cash + 1e-6 < manager.cost) {
    return { ok: false, state, error: 'Insufficient funds to hire manager.' };
  }

  return {
    ok: true,
    state: {
      ...state,
      cash: Math.max(0, round2(state.cash - manager.cost)),
      managers: {
        ...state.managers,
        [managerId]: true,
      },
      finance: {
        ...state.finance,
        transactions: appendTransaction(
          state.finance.transactions,
          'manager_hire',
          -manager.cost,
          `Hired ${manager.name} (${manager.role})`,
          managerId,
          nowMs
        ),
      },
    },
  };
}

export function performPrestige(
  state: GameState,
  nowMs: number = Date.now()
): ActionResult {
  const claimable = calculateClaimablePrestigePoints(state.runEarnings);
  if (claimable < 1) {
    return {
      ok: false,
      state,
      error: 'Prestige requirement not met yet.',
    };
  }

  const nextPrestigePoints = state.prestigePoints + claimable;
  const currentRank = getRankForXp(state.progression.xp);
  const headStartRp = Math.max(0, (currentRank.rank - 1) * 15 + nextPrestigePoints * 10);
  const freshRun = createInitialState(nowMs);
  return {
    ok: true,
    state: {
      ...freshRun,
      lifetimeEarnings: state.lifetimeEarnings,
      totalClicks: state.totalClicks,
      playTimeSeconds: state.playTimeSeconds,
      prestigePoints: nextPrestigePoints,
      prestigeCount: state.prestigeCount + 1,
      research: createInitialResearchState(headStartRp),
      progression: {
        ...state.progression,
        dailyBaseline: {
          ...state.progression.dailyBaseline,
          totalUnits: 0,
          employeesHired: 0,
          marketsEntered: 1,
          branchesActive: 0,
          researchUnlocked: 0,
        },
        weeklyBaseline: {
          ...state.progression.weeklyBaseline,
          totalUnits: 0,
          employeesHired: 0,
          marketsEntered: 1,
          branchesActive: 0,
          researchUnlocked: 0,
        },
      },
      competitors: {
        ...createInitialCompetitorsState(state.competitors.difficulty, nowMs),
        playerPricingStance: state.competitors.playerPricingStance,
      },
      settings: { ...state.settings },
      createdAt: state.createdAt,
      finance: {
        ...freshRun.finance,
        transactions: appendTransaction(
          [],
          'prestige',
          0,
          `Prestiged for +${claimable} Prestige Point(s)`,
          null,
          nowMs
        ),
      },
    },
  };
}

export function claimOfflineEarnings(
  state: GameState,
  amount: number,
  nowMs: number = Date.now()
): GameState {
  if (!Number.isFinite(amount) || amount <= 0) {
    return {
      ...state,
      lastSavedAt: nowMs,
      lastOfflineClaimAt: nowMs,
    };
  }
  const summary = calculateOfflineEarnings(state, nowMs);
  const credited = summary.valid ? Math.min(amount, summary.amount) : 0;

  return {
    ...state,
    cash: round2(state.cash + credited),
    runEarnings: round2(state.runEarnings + credited),
    lifetimeEarnings: round2(state.lifetimeEarnings + credited),
    lastSavedAt: nowMs,
    lastOfflineClaimAt: nowMs,
    finance:
      credited > 0
        ? {
            ...state.finance,
            transactions: appendTransaction(
              state.finance.transactions,
              'offline_claim',
              credited,
              'Claimed offline earnings',
              null,
              nowMs
            ),
          }
        : state.finance,
  };
}

// =========================================================================
// MILESTONE 4 — EMPLOYEES, EXECUTIVES & HR MANAGEMENT
// =========================================================================

export function calculateEmployeePromotionCost(emp: EmployeeRecord): number {
  return round2(Math.max(150, emp.baseSalaryPerSec * 180 * emp.rank));
}

export function calculateEmployeeTrainingCost(emp: EmployeeRecord): number {
  return round2(Math.max(80, emp.baseSalaryPerSec * 90 * (1 + emp.trainingLevel * 0.25)));
}

export function calculateEmployeeReviewBonusCost(emp: EmployeeRecord): number {
  return round2(Math.max(50, emp.baseSalaryPerSec * 60));
}

export function hireEmployee(
  state: GameState,
  candidateId: string,
  nowMs: number = Date.now()
): ActionResult {
  const candidate = state.hr.candidates.find((c) => c.id === candidateId);
  if (!candidate) {
    return { ok: false, state, error: 'Candidate is no longer available.' };
  }
  if (state.hr.employees.length >= MAX_EMPLOYEES) {
    return {
      ok: false,
      state,
      error: `Headcount limit reached (${MAX_EMPLOYEES} employees).`,
    };
  }
  if (
    candidate.isExecutive &&
    candidate.executiveCode &&
    state.hr.employees.some(
      (e) => e.isExecutive && e.executiveCode === candidate.executiveCode
    )
  ) {
    return {
      ok: false,
      state,
      error: `${candidate.executiveCode} seat is already filled.`,
    };
  }
  if (state.cash + 1e-6 < candidate.hireCost) {
    return {
      ok: false,
      state,
      error: `Insufficient cash to hire ${candidate.name}.`,
    };
  }

  const newEmployee: EmployeeRecord = {
    id: `emp_${nowMs}_${txSeq++}`,
    name: candidate.name,
    roleTitle: candidate.roleTitle,
    department: candidate.department,
    isExecutive: candidate.isExecutive,
    executiveCode: candidate.executiveCode,
    rank: candidate.rank,
    skill: candidate.skill,
    experience: candidate.experience,
    baseSalaryPerSec: candidate.baseSalaryPerSec,
    morale: candidate.initialMorale,
    trainingLevel: 0,
    assignedBusinessId: null,
    reviewScore: Math.min(98, Math.round(candidate.skill * 0.9 + 10)),
    lastReviewAt: nowMs,
    hiredAt: nowMs,
  };

  // Replace non-executive candidate slot strictly from fresh specialists; remove executive seat from open pool
  const nextSeed = state.hr.candidatePoolSeed + 1;
  const freshSpecialists = generateCandidatePool(nextSeed).filter((c) => !c.isExecutive);
  const existingIds = new Set(
    state.hr.candidates.filter((c) => c.id !== candidateId).map((c) => c.id)
  );
  const replacementSpecialist =
    freshSpecialists.find((c) => !existingIds.has(c.id)) ?? freshSpecialists[0];
  const nextCandidates = candidate.isExecutive
    ? state.hr.candidates.filter((c) => c.id !== candidateId)
    : state.hr.candidates.map((c) => (c.id === candidateId ? replacementSpecialist : c));

  return {
    ok: true,
    state: {
      ...state,
      cash: Math.max(0, round2(state.cash - candidate.hireCost)),
      hr: {
        ...state.hr,
        employees: [newEmployee, ...state.hr.employees],
        candidates: nextCandidates,
        candidatePoolSeed: nextSeed,
      },
      progression: {
        ...state.progression,
        xp: state.progression.xp + 15,
      },
      finance: {
        ...state.finance,
        transactions: appendTransaction(
          state.finance.transactions,
          'hr_payroll',
          -candidate.hireCost,
          `Hired ${candidate.name} (${candidate.roleTitle})`,
          newEmployee.id,
          nowMs
        ),
      },
    },
  };
}

export function fireEmployee(
  state: GameState,
  employeeId: string,
  nowMs: number = Date.now()
): ActionResult {
  const target = state.hr.employees.find((e) => e.id === employeeId);
  if (!target) {
    return { ok: false, state, error: 'Employee not found.' };
  }

  const remaining = state.hr.employees
    .filter((e) => e.id !== employeeId)
    .map((e) => ({
      ...e,
      morale: Math.max(5, Math.round((e.morale - 2) * 10) / 10),
    }));

  const mergedCandidates =
    target.isExecutive && target.executiveCode
      ? [
          ...generateCandidatePool(state.hr.candidatePoolSeed).filter(
            (c) =>
              c.isExecutive &&
              c.executiveCode === target.executiveCode &&
              !state.hr.candidates.some((existing) => existing.id === c.id)
          ),
          ...state.hr.candidates,
        ]
      : state.hr.candidates;

  return {
    ok: true,
    state: {
      ...state,
      hr: {
        ...state.hr,
        employees: remaining,
        candidates: mergedCandidates,
      },
      finance: {
        ...state.finance,
        transactions: appendTransaction(
          state.finance.transactions,
          'hr_payroll',
          0,
          `Dismissed ${target.name} (${target.roleTitle})`,
          employeeId,
          nowMs
        ),
      },
    },
  };
}

export function promoteEmployee(
  state: GameState,
  employeeId: string,
  nowMs: number = Date.now()
): ActionResult {
  const emp = state.hr.employees.find((e) => e.id === employeeId);
  if (!emp) {
    return { ok: false, state, error: 'Employee not found.' };
  }
  if (emp.rank >= MAX_EMPLOYEE_RANK) {
    return { ok: false, state, error: `${emp.name} is already at maximum rank.` };
  }
  const cost = calculateEmployeePromotionCost(emp);
  if (state.cash + 1e-6 < cost) {
    return { ok: false, state, error: 'Insufficient cash for promotion bonus.' };
  }

  const nextRank = emp.rank + 1;
  const rankName = RANK_TITLES[nextRank - 1] ?? 'Director';
  const deptName = getDepartmentById(emp.department).name.split(' ')[0];
  const nextTitle = emp.isExecutive ? emp.roleTitle : `${rankName} ${deptName} Specialist`;

  return {
    ok: true,
    state: {
      ...state,
      cash: Math.max(0, round2(state.cash - cost)),
      hr: {
        ...state.hr,
        employees: state.hr.employees.map((e) =>
          e.id === employeeId
            ? {
                ...e,
                rank: nextRank,
                roleTitle: nextTitle,
                skill: Math.min(100, e.skill + 8),
                morale: Math.min(100, Math.round((e.morale + 10) * 10) / 10),
                baseSalaryPerSec: round2(e.baseSalaryPerSec * 1.35),
              }
            : e
        ),
      },
      finance: {
        ...state.finance,
        transactions: appendTransaction(
          state.finance.transactions,
          'hr_payroll',
          -cost,
          `Promoted ${emp.name} to Rank ${nextRank}`,
          employeeId,
          nowMs
        ),
      },
    },
  };
}

export function trainEmployee(
  state: GameState,
  employeeId: string,
  nowMs: number = Date.now()
): ActionResult {
  const emp = state.hr.employees.find((e) => e.id === employeeId);
  if (!emp) {
    return { ok: false, state, error: 'Employee not found.' };
  }
  if (emp.trainingLevel >= MAX_EMPLOYEE_TRAINING) {
    return { ok: false, state, error: `${emp.name} has completed all training modules.` };
  }
  const cost = calculateEmployeeTrainingCost(emp);
  if (state.cash + 1e-6 < cost) {
    return { ok: false, state, error: 'Insufficient cash for employee training.' };
  }

  return {
    ok: true,
    state: {
      ...state,
      cash: Math.max(0, round2(state.cash - cost)),
      hr: {
        ...state.hr,
        employees: state.hr.employees.map((e) =>
          e.id === employeeId
            ? {
                ...e,
                trainingLevel: e.trainingLevel + 1,
                skill: Math.min(100, e.skill + 5),
                morale: Math.min(100, Math.round((e.morale + 4) * 10) / 10),
              }
            : e
        ),
      },
      finance: {
        ...state.finance,
        transactions: appendTransaction(
          state.finance.transactions,
          'hr_payroll',
          -cost,
          `Trained ${emp.name} (Module ${emp.trainingLevel + 1}/${MAX_EMPLOYEE_TRAINING})`,
          employeeId,
          nowMs
        ),
      },
    },
  };
}

export function assignEmployeeToBusiness(
  state: GameState,
  employeeId: string,
  businessId: string | null
): ActionResult {
  const emp = state.hr.employees.find((e) => e.id === employeeId);
  if (!emp) {
    return { ok: false, state, error: 'Employee not found.' };
  }
  if (businessId !== null) {
    const biz = getBusinessById(businessId);
    if (!biz) {
      return { ok: false, state, error: 'Unknown target business.' };
    }
    if ((state.businesses[businessId]?.owned ?? 0) < 1) {
      return {
        ok: false,
        state,
        error: `Own at least 1 unit of ${biz.name} before assigning staff.`,
      };
    }
  }

  return {
    ok: true,
    state: {
      ...state,
      hr: {
        ...state.hr,
        employees: state.hr.employees.map((e) =>
          e.id === employeeId ? { ...e, assignedBusinessId: businessId } : e
        ),
      },
    },
  };
}

export function transferEmployeeDepartment(
  state: GameState,
  employeeId: string,
  targetDepartment: DepartmentId
): ActionResult {
  const emp = state.hr.employees.find((e) => e.id === employeeId);
  if (!emp) {
    return { ok: false, state, error: 'Employee not found.' };
  }
  if (emp.isExecutive) {
    return {
      ok: false,
      state,
      error: 'C-Suite executives cannot be transferred out of Executive Management.',
    };
  }
  if (targetDepartment === 'executive') {
    return {
      ok: false,
      state,
      error: 'Use Executive Recruitment to fill C-Suite seats.',
    };
  }
  if (emp.department === targetDepartment) {
    return { ok: false, state, error: 'Employee is already in that department.' };
  }

  const dept = getDepartmentById(targetDepartment);
  const rankName = RANK_TITLES[Math.max(0, emp.rank - 1)] ?? 'Associate';
  const shortDept = dept.name.split(' ')[0];

  return {
    ok: true,
    state: {
      ...state,
      hr: {
        ...state.hr,
        employees: state.hr.employees.map((e) =>
          e.id === employeeId
            ? {
                ...e,
                department: targetDepartment,
                roleTitle: `${rankName} ${shortDept} Specialist`,
                morale: Math.max(5, Math.round((e.morale - 2) * 10) / 10),
              }
            : e
        ),
      },
    },
  };
}

export function conductPerformanceReview(
  state: GameState,
  employeeId: string,
  grantRaise: boolean,
  nowMs: number = Date.now()
): ActionResult {
  const emp = state.hr.employees.find((e) => e.id === employeeId);
  if (!emp) {
    return { ok: false, state, error: 'Employee not found.' };
  }
  if (nowMs - emp.lastReviewAt < REVIEW_COOLDOWN_MS) {
    const remainingSec = Math.ceil((REVIEW_COOLDOWN_MS - (nowMs - emp.lastReviewAt)) / 1000);
    return {
      ok: false,
      state,
      error: `Performance review cooldown: ${remainingSec}s remaining for ${emp.name}.`,
    };
  }

  const spotBonus = grantRaise ? calculateEmployeeReviewBonusCost(emp) : 0;
  if (grantRaise && state.cash + 1e-6 < spotBonus) {
    return { ok: false, state, error: 'Insufficient cash for review bonus & raise.' };
  }

  const prod = calculateEmployeeProductivity(emp);
  const nextScore = Math.min(100, Math.max(45, Math.round(50 + prod * 18)));
  const moraleGain = grantRaise ? 12 : 4;
  const skillGain = grantRaise ? 2 : 3;

  return {
    ok: true,
    state: {
      ...state,
      cash: Math.max(0, round2(state.cash - spotBonus)),
      hr: {
        ...state.hr,
        employees: state.hr.employees.map((e) =>
          e.id === employeeId
            ? {
                ...e,
                reviewScore: nextScore,
                experience: Math.round((e.experience + 1) * 100) / 100,
                skill: Math.min(100, e.skill + skillGain),
                morale: Math.min(100, Math.round((e.morale + moraleGain) * 10) / 10),
                baseSalaryPerSec: grantRaise
                  ? round2(e.baseSalaryPerSec * 1.1)
                  : e.baseSalaryPerSec,
                lastReviewAt: nowMs,
              }
            : e
        ),
      },
      finance: grantRaise
        ? {
            ...state.finance,
            transactions: appendTransaction(
              state.finance.transactions,
              'hr_payroll',
              -spotBonus,
              `Performance bonus & raise for ${emp.name} (Score ${nextScore}/100)`,
              employeeId,
              nowMs
            ),
          }
        : state.finance,
    },
  };
}

export function setCompensationPolicy(
  state: GameState,
  policy: CompensationPolicy
): ActionResult {
  if (!(policy in COMPENSATION_POLICIES)) {
    return { ok: false, state, error: 'Unknown compensation policy.' };
  }
  return {
    ok: true,
    state: {
      ...state,
      hr: {
        ...state.hr,
        policy,
      },
    },
  };
}

export function refreshHrCandidates(state: GameState): ActionResult {
  const nextSeed = state.hr.candidatePoolSeed + 1;
  const fresh = generateCandidatePool(nextSeed);
  const activeExecCodes = new Set(
    state.hr.employees
      .filter((e) => e.isExecutive && e.executiveCode)
      .map((e) => e.executiveCode!)
  );
  return {
    ok: true,
    state: {
      ...state,
      hr: {
        ...state.hr,
        candidatePoolSeed: nextSeed,
        candidates: fresh.filter(
          (c) => !c.isExecutive || !c.executiveCode || !activeExecCodes.has(c.executiveCode)
        ),
      },
    },
  };
}

// =========================================================================
// MILESTONE 5 — GLOBAL EXPANSION & INTERNATIONAL MARKETS
// =========================================================================

export function unlockCountryMarket(
  state: GameState,
  marketId: string,
  nowMs: number = Date.now()
): ActionResult {
  const market = getMarketById(marketId);
  if (!market) {
    return { ok: false, state, error: 'Unknown international market.' };
  }
  const cur = state.global.markets[marketId];
  if (cur?.unlocked) {
    return { ok: false, state, error: `${market.name} market is already entered.` };
  }

  const reqCheck = areMarketUnlockRequirementsMet(market, state);
  if (!reqCheck.met) {
    return { ok: false, state, error: reqCheck.reason ?? 'Unlock requirements not met.' };
  }

  const effectiveLicenseCost = calculateMarketLicenseCost(market, state);
  if (state.cash + 1e-6 < effectiveLicenseCost) {
    return {
      ok: false,
      state,
      error: `Insufficient cash for ${market.name} market entry license.`,
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      cash: Math.max(0, round2(state.cash - effectiveLicenseCost)),
      global: {
        ...state.global,
        markets: {
          ...state.global.markets,
          [marketId]: {
            marketId,
            unlocked: true,
            unlockedAt: nowMs,
            demandShift: cur?.demandShift ?? 1 + market.growthPotential * 0.5,
            conditionLabel: cur?.conditionLabel ?? deriveConditionLabel(1 + market.growthPotential * 0.5),
          },
        },
      },
      progression: {
        ...state.progression,
        xp: state.progression.xp + 25,
      },
      finance: {
        ...state.finance,
        transactions: appendTransaction(
          state.finance.transactions,
          'global_expansion',
          -effectiveLicenseCost,
          `Entered ${market.name} (${market.code}) international market`,
          marketId,
          nowMs
        ),
      },
    },
  };
}

export function openMarketBranch(
  state: GameState,
  marketId: string,
  businessId: string,
  nowMs: number = Date.now()
): ActionResult {
  const market = getMarketById(marketId);
  if (!market) {
    return { ok: false, state, error: 'Unknown international market.' };
  }
  if (!state.global.markets[marketId]?.unlocked) {
    return { ok: false, state, error: `Enter the ${market.name} market before opening branches.` };
  }

  const business = getBusinessById(businessId);
  if (!business) {
    return { ok: false, state, error: 'Unknown business.' };
  }
  if ((state.businesses[businessId]?.owned ?? 0) < 1) {
    return {
      ok: false,
      state,
      error: `Own at least 1 domestic unit of ${business.name} first.`,
    };
  }

  const branchId = `${marketId}__${businessId}`;
  if (state.global.branches.some((b) => b.id === branchId)) {
    return {
      ok: false,
      state,
      error: `${business.name} already operates a branch in ${market.name}.`,
    };
  }

  const existingInMarket = state.global.branches.filter((b) => b.marketId === marketId).length;
  const discount = calculateResearchModifiers(state).expansionCostDiscount;
  const cost = calculateBranchOpenCost(market, business, existingInMarket, discount);
  if (state.cash + 1e-6 < cost) {
    return {
      ok: false,
      state,
      error: `Insufficient cash to launch ${business.name} branch in ${market.name}.`,
    };
  }

  const newBranch: MarketBranchRecord = {
    id: branchId,
    marketId,
    businessId,
    tier: 1,
    totalInvested: cost,
    openedAt: nowMs,
  };

  return {
    ok: true,
    state: {
      ...state,
      cash: Math.max(0, round2(state.cash - cost)),
      global: {
        ...state.global,
        branches: [newBranch, ...state.global.branches],
      },
      progression: {
        ...state.progression,
        xp: state.progression.xp + 20,
      },
      finance: {
        ...state.finance,
        transactions: appendTransaction(
          state.finance.transactions,
          'global_expansion',
          -cost,
          `Opened ${business.name} branch in ${market.name} (${market.code})`,
          branchId,
          nowMs
        ),
      },
    },
  };
}

export function upgradeMarketBranch(
  state: GameState,
  branchId: string,
  nowMs: number = Date.now()
): ActionResult {
  const branch = state.global.branches.find((b) => b.id === branchId);
  if (!branch) {
    return { ok: false, state, error: 'International branch not found.' };
  }
  if (branch.tier >= MAX_BRANCH_TIER) {
    return { ok: false, state, error: 'Branch is already at maximum regional scale.' };
  }
  const market = getMarketById(branch.marketId);
  const business = getBusinessById(branch.businessId);
  if (!market || !business) {
    return { ok: false, state, error: 'Invalid branch market or business reference.' };
  }

  const discount = calculateResearchModifiers(state).expansionCostDiscount;
  const cost = calculateBranchUpgradeCost(market, business, branch.tier, discount);
  if (state.cash + 1e-6 < cost) {
    return { ok: false, state, error: 'Insufficient cash to expand international branch.' };
  }

  return {
    ok: true,
    state: {
      ...state,
      cash: Math.max(0, round2(state.cash - cost)),
      global: {
        ...state.global,
        branches: state.global.branches.map((b) =>
          b.id === branchId
            ? {
                ...b,
                tier: b.tier + 1,
                totalInvested: round2(b.totalInvested + cost),
              }
            : b
        ),
      },
      progression: {
        ...state.progression,
        xp: state.progression.xp + 15,
      },
      finance: {
        ...state.finance,
        transactions: appendTransaction(
          state.finance.transactions,
          'global_expansion',
          -cost,
          `Expanded ${business.name} in ${market.name} to Tier ${branch.tier + 1}`,
          branchId,
          nowMs
        ),
      },
    },
  };
}

export function closeMarketBranch(
  state: GameState,
  branchId: string,
  nowMs: number = Date.now()
): ActionResult {
  const branch = state.global.branches.find((b) => b.id === branchId);
  if (!branch) {
    return { ok: false, state, error: 'International branch not found.' };
  }
  const market = getMarketById(branch.marketId);
  const business = getBusinessById(branch.businessId);
  const refund = calculateBranchCloseRefund(branch);

  return {
    ok: true,
    state: {
      ...state,
      cash: round2(state.cash + refund),
      global: {
        ...state.global,
        branches: state.global.branches.filter((b) => b.id !== branchId),
      },
      finance: {
        ...state.finance,
        transactions: appendTransaction(
          state.finance.transactions,
          'global_expansion',
          refund,
          `Closed ${business?.name ?? branch.businessId} branch in ${market?.name ?? branch.marketId}`,
          branchId,
          nowMs
        ),
      },
    },
  };
}

// =========================================================================
// MILESTONE 6 — RESEARCH & DEVELOPMENT + PROGRESSION ACTIONS
// =========================================================================

export function researchTechnology(
  state: GameState,
  nodeId: string,
  nowMs: number = Date.now()
): ActionResult {
  const node = getResearchNodeById(nodeId);
  if (!node) {
    return { ok: false, state, error: 'Unknown research technology.' };
  }
  if (state.research.unlockedNodes[nodeId]) {
    return { ok: false, state, error: `${node.name} is already researched.` };
  }
  if (!isResearchPrerequisitesMet(node, state)) {
    return {
      ok: false,
      state,
      error: 'Complete prerequisite technology first.',
    };
  }
  if (state.research.researchPoints + 1e-6 < node.rpCost) {
    return {
      ok: false,
      state,
      error: `Requires ${node.rpCost} Research Points.`,
    };
  }
  if (state.cash + 1e-6 < node.cashCost) {
    return {
      ok: false,
      state,
      error: `Insufficient cash to fund ${node.name}.`,
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      cash: Math.max(0, round2(state.cash - node.cashCost)),
      research: {
        ...state.research,
        researchPoints: Math.max(0, round2(state.research.researchPoints - node.rpCost)),
        unlockedNodes: {
          ...state.research.unlockedNodes,
          [nodeId]: true,
        },
      },
      progression: {
        ...state.progression,
        xp: state.progression.xp + node.tier * 40,
      },
      finance: {
        ...state.finance,
        transactions: appendTransaction(
          state.finance.transactions,
          'research',
          -node.cashCost,
          `Researched ${node.name} (${node.rpCost} RP)`,
          nodeId,
          nowMs
        ),
      },
    },
  };
}

export function fundResearchGrant(
  state: GameState,
  grantId: string,
  nowMs: number = Date.now()
): ActionResult {
  const grant = getResearchGrantById(grantId);
  if (!grant) {
    return { ok: false, state, error: 'Unknown research grant program.' };
  }
  if (state.cash + 1e-6 < grant.cashCost) {
    return {
      ok: false,
      state,
      error: `Insufficient cash for ${grant.name}.`,
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      cash: Math.max(0, round2(state.cash - grant.cashCost)),
      research: {
        ...state.research,
        researchPoints: round2(state.research.researchPoints + grant.rpGain),
        totalResearchPointsEarned: round2(
          state.research.totalResearchPointsEarned + grant.rpGain
        ),
      },
      progression: {
        ...state.progression,
        xp: state.progression.xp + 15,
      },
      finance: {
        ...state.finance,
        transactions: appendTransaction(
          state.finance.transactions,
          'research',
          -grant.cashCost,
          `Funded ${grant.name} (+${grant.rpGain} RP)`,
          grant.id,
          nowMs
        ),
      },
    },
  };
}

export function claimAchievement(
  state: GameState,
  achievementId: string,
  nowMs: number = Date.now()
): ActionResult {
  const ach = getAchievementById(achievementId);
  if (!ach) {
    return { ok: false, state, error: 'Unknown achievement.' };
  }
  const evalRes = evaluateAchievementProgress(ach, state);
  if (evalRes.claimed) {
    return { ok: false, state, error: 'Achievement reward already claimed.' };
  }
  if (!evalRes.completed) {
    return { ok: false, state, error: 'Achievement requirements not yet met.' };
  }

  return {
    ok: true,
    state: {
      ...state,
      cash: round2(state.cash + ach.rewardCash),
      runEarnings: round2(state.runEarnings + ach.rewardCash),
      lifetimeEarnings: round2(state.lifetimeEarnings + ach.rewardCash),
      research: {
        ...state.research,
        researchPoints: round2(state.research.researchPoints + ach.rewardRp),
        totalResearchPointsEarned: round2(
          state.research.totalResearchPointsEarned + ach.rewardRp
        ),
      },
      progression: {
        ...state.progression,
        xp: state.progression.xp + ach.rewardXp,
        achievementsClaimed: {
          ...state.progression.achievementsClaimed,
          [ach.id]: true,
        },
      },
      finance: {
        ...state.finance,
        transactions: appendTransaction(
          state.finance.transactions,
          'progression_reward',
          ach.rewardCash,
          `Achievement unlocked: ${ach.name} (+${ach.rewardXp} XP, +${ach.rewardRp} RP)`,
          ach.id,
          nowMs
        ),
      },
    },
  };
}

export function claimObjective(
  state: GameState,
  objectiveId: string,
  nowMs: number = Date.now()
): ActionResult {
  const obj = getObjectiveById(objectiveId);
  if (!obj) {
    return { ok: false, state, error: 'Unknown mission or objective.' };
  }
  const evalRes = evaluateObjectiveProgress(obj, state);
  if (evalRes.claimed) {
    return { ok: false, state, error: 'Objective reward already claimed.' };
  }
  if (!evalRes.completed) {
    return { ok: false, state, error: 'Objective target not yet met.' };
  }

  const nextProg: ProgressionState = {
    ...state.progression,
    xp: state.progression.xp + obj.rewardXp,
    missionsClaimed:
      obj.cadence === 'mission'
        ? { ...state.progression.missionsClaimed, [obj.id]: true }
        : state.progression.missionsClaimed,
    dailyClaimed:
      obj.cadence === 'daily'
        ? { ...state.progression.dailyClaimed, [obj.id]: true }
        : state.progression.dailyClaimed,
    weeklyClaimed:
      obj.cadence === 'weekly'
        ? { ...state.progression.weeklyClaimed, [obj.id]: true }
        : state.progression.weeklyClaimed,
  };

  return {
    ok: true,
    state: {
      ...state,
      cash: round2(state.cash + obj.rewardCash),
      runEarnings: round2(state.runEarnings + obj.rewardCash),
      lifetimeEarnings: round2(state.lifetimeEarnings + obj.rewardCash),
      research: {
        ...state.research,
        researchPoints: round2(state.research.researchPoints + obj.rewardRp),
        totalResearchPointsEarned: round2(
          state.research.totalResearchPointsEarned + obj.rewardRp
        ),
      },
      progression: nextProg,
      finance: {
        ...state.finance,
        transactions: appendTransaction(
          state.finance.transactions,
          'progression_reward',
          obj.rewardCash,
          `Completed ${obj.cadence}: ${obj.name} (+${obj.rewardXp} XP, +${obj.rewardRp} RP)`,
          obj.id,
          nowMs
        ),
      },
    },
  };
}

// =========================================================================
// MILESTONE 7 — AI COMPETITORS SIMULATION & ACTIONS
// =========================================================================

function advanceCompetitors(
  state: GameState,
  dtSeconds: number,
  nowMs: number
): GameState {
  const compState = state.competitors;
  if (!compState || compState.rivals.length === 0) {
    return state;
  }
  const diffCfg = getCompetitorDifficultyConfig(compState.difficulty);
  const macroDemand = state.finance.macro.demandMultiplier;
  const macroPhase = state.finance.macro.phase;

  let nextCycleCount = compState.cycleCount;
  const newActivityEntries: CompetitorActivityEntry[] = [];

  const playerTargetNames = new Set(
    (compState.playerAcquiredTargets ?? [])
      .map((id) => STRATEGIC_MA_TARGETS.find((t) => t.id === id)?.name)
      .filter((n): n is string => Boolean(n))
  );

  const nextRivals = compState.rivals.map((rival, rivalIdx) => {
    if (rival.acquiredByPlayer) {
      return {
        ...rival,
        revenuePerSec: 0,
        netWorth: 0,
      };
    }
    const profile = getCompetitorProfileById(rival.id) ?? COMPETITOR_PROFILES[0];
    let cash = rival.cash;
    let unitsOwned = rival.unitsOwned;
    let employees = rival.employees;
    let researchLevel = rival.researchLevel;
    let marketsUnlocked = rival.marketsUnlocked;
    let pricingStance = rival.pricingStance;
    let priceMultiplier = rival.priceMultiplier;
    let acquisitions = rival.acquisitions;
    let acquiredEntities = rival.acquiredEntities;
    let decisionAcc = rival.decisionAccumulator + dtSeconds;
    let lastActionType = rival.lastActionType;
    let lastActionSummary = rival.lastActionSummary;
    let lastActionAt = rival.lastActionAt;

    // Accrue passive cash earned during this tick under the shared macro cycle
    const tickRev = calculateCompetitorRevenuePerSec(
      {
        ...rival,
        unitsOwned,
        employees,
        researchLevel,
        marketsUnlocked,
        priceMultiplier,
        acquisitions,
      },
      diffCfg,
      macroDemand
    );
    cash = round2(cash + tickRev * dtSeconds);

    let stepLimit = 0;
    while (decisionAcc >= diffCfg.decisionIntervalSeconds && stepLimit < 4) {
      decisionAcc -= diffCfg.decisionIntervalSeconds;
      stepLimit += 1;
      nextCycleCount += 1;

      const curSnapshot: CompetitorState = {
        ...rival,
        cash,
        unitsOwned,
        employees,
        researchLevel,
        marketsUnlocked,
        pricingStance,
        priceMultiplier,
        acquisitions,
        acquiredEntities,
        netWorth: calculateCompetitorNetWorth({
          ...rival,
          cash,
          unitsOwned,
          employees,
          researchLevel,
          marketsUnlocked,
          acquisitions,
        }),
      };

      const unitCost = calculateCompetitorUnitCost(profile.baseUnitCost, unitsOwned);
      const hireCost = calculateCompetitorHireCost(employees);
      const researchCost = calculateCompetitorResearchCost(researchLevel, diffCfg);
      const marketCost = calculateCompetitorMarketEntryCost(marketsUnlocked);
      const acqCost = calculateCompetitorAcquisitionCost(curSnapshot, diffCfg);

      const usedTargets = new Set([...acquiredEntities, ...playerTargetNames]);
      const targetLen = ACQUISITION_TARGET_COMPANIES.length;
      let pickedTarget: string | undefined;
      for (let tIdx = 0; tIdx < targetLen; tIdx++) {
        const candidate = ACQUISITION_TARGET_COMPANIES[(tIdx + rivalIdx * 3) % targetLen];
        if (!usedTargets.has(candidate)) {
          pickedTarget = candidate;
          break;
        }
      }

      // Priority 1: Occasional strategic acquisition (M&A)
      if (
        unitsOwned >= 4 &&
        cash >= acqCost &&
        pickedTarget &&
        (nextCycleCount + rivalIdx) % 3 === 0
      ) {
        cash = round2(cash - acqCost);
        acquisitions += 1;
        unitsOwned += 3;
        employees += 5;
        acquiredEntities = [...acquiredEntities, pickedTarget];
        lastActionType = 'acquire';
        lastActionSummary = `Acquired ${pickedTarget} (+3 units, +5 staff) for $${acqCost.toLocaleString()}.`;
        newActivityEntries.push({
          id: `comp_act_${nowMs}_${txSeq++}`,
          competitorId: rival.id,
          competitorName: profile.name,
          actionType: 'acquire',
          summary: lastActionSummary,
          timestamp: nowMs,
        });
      }
      // Priority 2: Fund corporate R&D
      else if (
        researchLevel < MAX_COMPETITOR_RESEARCH_LEVEL &&
        cash >= researchCost &&
        researchLevel < Math.max(1, Math.floor(unitsOwned / 3))
      ) {
        cash = round2(cash - researchCost);
        researchLevel += 1;
        lastActionType = 'research';
        lastActionSummary = `Completed R&D Tier ${researchLevel} (+8% efficiency).`;
        newActivityEntries.push({
          id: `comp_act_${nowMs}_${txSeq++}`,
          competitorId: rival.id,
          competitorName: profile.name,
          actionType: 'research',
          summary: lastActionSummary,
          timestamp: nowMs,
        });
      }
      // Priority 3: Enter an international market
      else if (
        marketsUnlocked < MAX_COMPETITOR_MARKETS &&
        unitsOwned >= marketsUnlocked * 5 &&
        cash >= marketCost
      ) {
        cash = round2(cash - marketCost);
        marketsUnlocked += 1;
        lastActionType = 'market_entry';
        lastActionSummary = `Entered International Market #${marketsUnlocked} (+10% scale).`;
        newActivityEntries.push({
          id: `comp_act_${nowMs}_${txSeq++}`,
          competitorId: rival.id,
          competitorName: profile.name,
          actionType: 'market_entry',
          summary: lastActionSummary,
          timestamp: nowMs,
        });
      }
      // Priority 4: Hire workforce talent
      else if (employees < unitsOwned * 2 + 2 && cash >= hireCost) {
        const hireQty = Math.min(3, Math.max(1, Math.round(diffCfg.growthMultiplier)));
        let spent = 0;
        let hired = 0;
        for (let h = 0; h < hireQty; h++) {
          const stepCost = calculateCompetitorHireCost(employees + hired);
          if (cash - spent >= stepCost) {
            spent = round2(spent + stepCost);
            hired += 1;
          } else {
            break;
          }
        }
        if (hired > 0) {
          cash = round2(cash - spent);
          employees += hired;
          lastActionType = 'hire';
          lastActionSummary = `Hired ${hired} specialist${hired > 1 ? 's' : ''} (Total staff: ${employees}).`;
          newActivityEntries.push({
            id: `comp_act_${nowMs}_${txSeq++}`,
            competitorId: rival.id,
            competitorName: profile.name,
            actionType: 'hire',
            summary: lastActionSummary,
            timestamp: nowMs,
          });
        }
      }
      // Priority 5: Expand operating business units
      else if (cash >= unitCost) {
        const maxBuy = Math.min(
          3,
          Math.max(1, Math.round(diffCfg.growthMultiplier * profile.expansionBias))
        );
        let spent = 0;
        let bought = 0;
        for (let u = 0; u < maxBuy; u++) {
          const stepCost = calculateCompetitorUnitCost(
            profile.baseUnitCost,
            unitsOwned + bought
          );
          if (cash - spent >= stepCost) {
            spent = round2(spent + stepCost);
            bought += 1;
          } else {
            break;
          }
        }
        if (bought > 0) {
          cash = round2(cash - spent);
          unitsOwned += bought;
          lastActionType = 'expand';
          lastActionSummary = `Expanded capacity by +${bought} unit${bought > 1 ? 's' : ''} (${unitsOwned} total).`;
          newActivityEntries.push({
            id: `comp_act_${nowMs}_${txSeq++}`,
            competitorId: rival.id,
            competitorName: profile.name,
            actionType: 'expand',
            summary: lastActionSummary,
            timestamp: nowMs,
          });
        }
      }
      // Priority 6: Dynamic Pricing Strategy adjustment aligned to macro demand
      else {
        const desiredStance: PricingStance =
          macroPhase === 'Boom' || macroPhase === 'Expansion'
            ? 'premium'
            : macroPhase === 'Cooling' || macroPhase === 'Recession'
              ? 'discount'
              : 'balanced';
        if (desiredStance !== pricingStance) {
          pricingStance = desiredStance;
          priceMultiplier = PRICING_STANCE_CONFIG[desiredStance].marginMultiplier;
          lastActionType = 'pricing';
          lastActionSummary = `Adjusted pricing stance to ${PRICING_STANCE_CONFIG[desiredStance].label} for ${macroPhase} market.`;
          newActivityEntries.push({
            id: `comp_act_${nowMs}_${txSeq++}`,
            competitorId: rival.id,
            competitorName: profile.name,
            actionType: 'pricing' as const,
            summary: lastActionSummary,
            timestamp: nowMs,
          });
        }
      }

      if (lastActionType !== 'pricing' && (nextCycleCount + rivalIdx) % 4 === 0) {
        const desiredStance: PricingStance =
          macroPhase === 'Boom' || macroPhase === 'Expansion'
            ? 'premium'
            : macroPhase === 'Cooling' || macroPhase === 'Recession'
              ? 'discount'
              : 'balanced';
        if (desiredStance !== pricingStance) {
          pricingStance = desiredStance;
          priceMultiplier = PRICING_STANCE_CONFIG[desiredStance].marginMultiplier;
          const pricingMsg = `Adjusted pricing stance to ${PRICING_STANCE_CONFIG[desiredStance].label} for ${macroPhase} market.`;
          newActivityEntries.push({
            id: `comp_act_${nowMs}_${txSeq++}`,
            competitorId: rival.id,
            competitorName: profile.name,
            actionType: 'pricing' as const,
            summary: pricingMsg,
            timestamp: nowMs,
          });
        }
      }

      lastActionAt = nowMs;
    }

    const updatedRival: CompetitorState = {
      ...rival,
      cash,
      unitsOwned,
      employees,
      researchLevel,
      marketsUnlocked,
      pricingStance,
      priceMultiplier,
      acquisitions,
      acquiredEntities,
      decisionAccumulator: decisionAcc,
      lastActionType,
      lastActionSummary,
      lastActionAt,
      revenuePerSec: 0,
      netWorth: 0,
    };
    updatedRival.revenuePerSec = calculateCompetitorRevenuePerSec(
      updatedRival,
      diffCfg,
      macroDemand
    );
    updatedRival.netWorth = calculateCompetitorNetWorth(updatedRival);
    return updatedRival;
  });

  const mergedLog =
    newActivityEntries.length > 0
      ? [...newActivityEntries.reverse(), ...compState.activityLog].slice(
          0,
          MAX_COMPETITOR_ACTIVITY_LOG
        )
      : compState.activityLog;

  return {
    ...state,
    competitors: {
      ...compState,
      rivals: nextRivals,
      activityLog: mergedLog,
      cycleCount: nextCycleCount,
    },
  };
}

export function setCompetitorDifficulty(
  state: GameState,
  difficultyId: CompetitorDifficultyId,
  resetRivals: boolean = false,
  nowMs: number = Date.now()
): ActionResult {
  const diffCfg = getCompetitorDifficultyConfig(difficultyId);
  if (diffCfg.id !== difficultyId) {
    return { ok: false, state, error: 'Unknown difficulty level.' };
  }

  if (resetRivals) {
    const fresh = createInitialCompetitorsState(difficultyId, nowMs);
    return {
      ok: true,
      state: {
        ...state,
        competitors: {
          ...fresh,
          playerPricingStance: state.competitors.playerPricingStance,
          activityLog: [
            {
              id: `comp_act_${nowMs}_${txSeq++}`,
              competitorId: 'market',
              competitorName: 'Market Regulator',
              actionType: 'pricing' as const,
              summary: `Restarted AI rivals on ${diffCfg.name} difficulty (${diffCfg.decisionIntervalSeconds}s cadence).`,
              timestamp: nowMs,
            },
          ],
        },
      },
    };
  }

  const recalibratedRivals = state.competitors.rivals.map((r) => {
    const rev = calculateCompetitorRevenuePerSec(
      r,
      diffCfg,
      state.finance.macro.demandMultiplier
    );
    return {
      ...r,
      revenuePerSec: rev,
      netWorth: calculateCompetitorNetWorth(r),
    };
  });

  return {
    ok: true,
    state: {
      ...state,
      competitors: {
        ...state.competitors,
        difficulty: difficultyId,
        rivals: recalibratedRivals,
        activityLog: [
          {
            id: `comp_act_${nowMs}_${txSeq++}`,
            competitorId: 'market',
            competitorName: 'Market Regulator',
            actionType: 'pricing' as const,
            summary: `Updated AI competition difficulty to ${diffCfg.name} (${diffCfg.growthMultiplier}x growth pace).`,
            timestamp: nowMs,
          },
          ...state.competitors.activityLog,
        ].slice(0, MAX_COMPETITOR_ACTIVITY_LOG),
      },
    },
  };
}

export function setPlayerPricingStance(
  state: GameState,
  stance: PricingStance,
  nowMs: number = Date.now()
): ActionResult {
  if (!(stance in PRICING_STANCE_CONFIG)) {
    return { ok: false, state, error: 'Unknown corporate pricing strategy.' };
  }
  if (state.competitors.playerPricingStance === stance) {
    return { ok: true, state };
  }
  const cfg = PRICING_STANCE_CONFIG[stance];
  return {
    ok: true,
    state: {
      ...state,
      competitors: {
        ...state.competitors,
        playerPricingStance: stance,
        activityLog: [
          {
            id: `comp_act_${nowMs}_${txSeq++}`,
            competitorId: 'player',
            competitorName: 'Your Empire',
            actionType: 'pricing' as const,
            summary: `Adopted ${cfg.label} pricing (${cfg.summary}).`,
            timestamp: nowMs,
          },
          ...state.competitors.activityLog,
        ].slice(0, MAX_COMPETITOR_ACTIVITY_LOG),
      },
    },
  };
}

export function applyMultiplayerWalletAdjustment(
  state: GameState,
  cashDelta: number,
  rpDelta: number,
  reason: string,
  nowMs: number = Date.now()
): ActionResult {
  const safeCashDelta = Number.isFinite(cashDelta) ? round2(cashDelta) : 0;
  const safeRpDelta = Number.isFinite(rpDelta) ? round2(Math.max(0, rpDelta)) : 0;
  if (safeCashDelta === 0 && safeRpDelta === 0) {
    return { ok: true, state };
  }

  const nextCash = Math.max(0, round2(state.cash + safeCashDelta));
  const actualCashChange = round2(nextCash - state.cash);

  const nextTransactions =
    actualCashChange !== 0
      ? appendTransaction(
          state.finance.transactions,
          'multiplayer_syndicate',
          actualCashChange,
          reason,
          null,
          nowMs
        )
      : state.finance.transactions;

  const positiveGain = actualCashChange > 0 ? actualCashChange : 0;

  return {
    ok: true,
    state: {
      ...state,
      cash: nextCash,
      runEarnings: round2(state.runEarnings + positiveGain),
      lifetimeEarnings: round2(state.lifetimeEarnings + positiveGain),
      finance: {
        ...state.finance,
        transactions: nextTransactions,
      },
      research: {
        ...state.research,
        researchPoints: round2(state.research.researchPoints + safeRpDelta),
      },
    },
  };
}

// =========================================================================
// MILESTONE 10 — PLAYER M&A BUYOUTS & SOVEREIGN MASTERY
// =========================================================================

export function acquireStrategicTarget(
  state: GameState,
  targetId: string,
  nowMs: number = Date.now()
): ActionResult {
  const target = getStrategicMaTargetById(targetId);
  if (!target) {
    return { ok: false, state, error: 'Unknown M&A acquisition target.' };
  }

  const currentTargets = state.competitors.playerAcquiredTargets ?? [];
  if (currentTargets.includes(targetId)) {
    return { ok: false, state, error: `${target.name} is already part of your conglomerate.` };
  }

  if (state.cash + 1e-6 < target.valuation) {
    return { ok: false, state, error: 'Insufficient liquid cash for this acquisition.' };
  }

  const nextTargets = [...currentTargets, targetId];
  const activityEntry: CompetitorActivityEntry = {
    id: `comp_act_${nowMs}_${txSeq++}`,
    competitorId: 'player',
    competitorName: 'Your Empire',
    actionType: 'acquire',
    summary: `Acquired ${target.name} (+${target.revenueBonusPct}% global revenue synergy) for $${target.valuation.toLocaleString()}.`,
    timestamp: nowMs,
  };

  return {
    ok: true,
    summary: `Acquired ${target.name} (+${target.revenueBonusPct}% global revenue).`,
    state: {
      ...state,
      cash: Math.max(0, round2(state.cash - target.valuation)),
      research: {
        ...state.research,
        researchPoints: round2(state.research.researchPoints + target.rpReward),
        totalResearchPointsEarned: round2(
          state.research.totalResearchPointsEarned + target.rpReward
        ),
      },
      progression: {
        ...state.progression,
        xp: state.progression.xp + target.xpReward,
      },
      competitors: {
        ...state.competitors,
        playerAcquiredTargets: nextTargets,
        activityLog: [activityEntry, ...state.competitors.activityLog].slice(
          0,
          MAX_COMPETITOR_ACTIVITY_LOG
        ),
      },
      finance: {
        ...state.finance,
        transactions: appendTransaction(
          state.finance.transactions,
          'corporate_ma',
          -target.valuation,
          `M&A Acquisition: ${target.name} (+${target.revenueBonusPct}% revenue)`,
          target.id,
          nowMs
        ),
      },
    },
  };
}

export function acquireRivalConglomerate(
  state: GameState,
  rivalId: string,
  nowMs: number = Date.now()
): ActionResult {
  const rival = state.competitors.rivals.find((r) => r.id === rivalId);
  const profile = getCompetitorProfileById(rivalId);
  if (!rival || !profile) {
    return { ok: false, state, error: 'Unknown rival conglomerate.' };
  }
  if (rival.acquiredByPlayer || (state.competitors.acquiredRivalIds ?? []).includes(rivalId)) {
    return { ok: false, state, error: `${profile.name} has already been acquired.` };
  }

  const playerWorth = calculateNetWorth(state);
  const rivalWorth = calculateCompetitorNetWorth(rival);
  if (playerWorth + 1e-6 < rivalWorth) {
    return {
      ok: false,
      state,
      error: `Your Net Worth must exceed ${profile.name}'s Net Worth before launching a buyout.`,
    };
  }

  const buyoutCost = calculateRivalBuyoutCost(rival);
  if (state.cash + 1e-6 < buyoutCost) {
    return { ok: false, state, error: 'Insufficient liquid cash to fund rival buyout.' };
  }

  const nextRivalIds = [...(state.competitors.acquiredRivalIds ?? []), rivalId];
  const nextRivals = state.competitors.rivals.map((r) =>
    r.id === rivalId
      ? {
          ...r,
          acquiredByPlayer: true,
          revenuePerSec: 0,
          netWorth: 0,
          lastActionType: 'acquire' as const,
          lastActionSummary: 'Consolidated into Your Empire via friendly/hostile buyout.',
          lastActionAt: nowMs,
        }
      : r
  );

  const activityEntry: CompetitorActivityEntry = {
    id: `comp_act_${nowMs}_${txSeq++}`,
    competitorId: 'player',
    competitorName: 'Your Empire',
    actionType: 'acquire',
    summary: `Executed conglomerate buyout of ${profile.name} (+12% global revenue synergy).`,
    timestamp: nowMs,
  };

  return {
    ok: true,
    summary: `Consolidated ${profile.name} (+12% global revenue synergy).`,
    state: {
      ...state,
      cash: Math.max(0, round2(state.cash - buyoutCost)),
      research: {
        ...state.research,
        researchPoints: round2(state.research.researchPoints + 100),
        totalResearchPointsEarned: round2(state.research.totalResearchPointsEarned + 100),
      },
      progression: {
        ...state.progression,
        xp: state.progression.xp + 750,
      },
      competitors: {
        ...state.competitors,
        rivals: nextRivals,
        acquiredRivalIds: nextRivalIds,
        activityLog: [activityEntry, ...state.competitors.activityLog].slice(
          0,
          MAX_COMPETITOR_ACTIVITY_LOG
        ),
      },
      finance: {
        ...state.finance,
        transactions: appendTransaction(
          state.finance.transactions,
          'corporate_ma',
          -buyoutCost,
          `Conglomerate Buyout: ${profile.name} (+12% revenue synergy)`,
          rivalId,
          nowMs
        ),
      },
    },
  };
}

export function claimMasteryTier(
  state: GameState,
  tierId: string,
  nowMs: number = Date.now()
): ActionResult {
  const def = getMasteryTierById(tierId);
  if (!def) {
    return { ok: false, state, error: 'Unknown mastery seal.' };
  }

  const summary = calculateMasterySummary(state);
  const evalItem = summary.tiers.find((t) => t.definition.id === tierId);
  if (!evalItem) {
    return { ok: false, state, error: 'Unable to evaluate mastery tier.' };
  }
  if (evalItem.claimed) {
    return { ok: false, state, error: `${def.name} seal already claimed.` };
  }
  if (!evalItem.unlocked) {
    return { ok: false, state, error: `${def.name} requirements are not yet complete.` };
  }

  const nextClaimed = [...(state.progression.claimedMasteryTiers ?? []), def.id];

  return {
    ok: true,
    summary: `Claimed ${def.name} (+${def.sealsReward * 5}% permanent Legacy bonus).`,
    state: {
      ...state,
      research: {
        ...state.research,
        researchPoints: round2(state.research.researchPoints + def.rpReward),
        totalResearchPointsEarned: round2(
          state.research.totalResearchPointsEarned + def.rpReward
        ),
      },
      progression: {
        ...state.progression,
        xp: state.progression.xp + def.xpReward,
        claimedMasteryTiers: nextClaimed,
      },
      finance: {
        ...state.finance,
        transactions: appendTransaction(
          state.finance.transactions,
          'progression_reward',
          0,
          `Sovereign Seal Claimed: ${def.name} (+${def.sealsReward * 5}% permanent income)`,
          def.id,
          nowMs
        ),
      },
    },
  };
}

export function acknowledgeConglomerateVictory(state: GameState): GameState {
  if (state.progression.victoryAcknowledged) {
    return state;
  }
  return {
    ...state,
    progression: {
      ...state.progression,
      victoryAcknowledged: true,
    },
  };
}


