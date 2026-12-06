import {
  ALL_BUSINESSES,
  MAX_BUSINESS_EXPANSION,
  MAX_BUSINESS_LEVEL,
  MAX_BUSINESS_STAFF,
  ORIGINAL_BUSINESSES,
  ORIGINAL_MANAGERS,
  ORIGINAL_UPGRADES,
} from './catalog';
import {
  createBaselineFromState,
  createDefaultBusinessState,
  createInitialCompetitorsState,
  createInitialFinanceState,
  createInitialGlobalState,
  createInitialHRState,
  createInitialProgressionState,
  createInitialResearchState,
  createInitialState,
} from './engine';
import {
  COUNTRY_MARKETS,
  MAX_BRANCH_TIER,
  deriveConditionLabel,
  getMarketById,
} from './globalCatalog';
import {
  INVESTMENT_INSTRUMENTS,
  MAX_FINANCIAL_SNAPSHOTS,
  MAX_TRANSACTION_HISTORY,
  getMacroPhaseConfig,
} from './financeCatalog';
import {
  MAX_EMPLOYEES,
  MAX_EMPLOYEE_RANK,
  MAX_EMPLOYEE_TRAINING,
  generateCandidatePool,
} from './hrCatalog';
import {
  ACHIEVEMENTS,
  CAREER_MISSIONS,
  DAILY_CYCLE_MS,
  DAILY_OBJECTIVES,
  WEEKLY_CYCLE_MS,
  WEEKLY_OBJECTIVES,
} from './progressionCatalog';
import {
  COMPETITOR_DIFFICULTIES,
  COMPETITOR_PROFILES,
  MAX_COMPETITOR_ACTIVITY_LOG,
  MAX_COMPETITOR_MARKETS,
  MAX_COMPETITOR_RESEARCH_LEVEL,
  PRICING_STANCE_CONFIG,
  STRATEGIC_MA_TARGETS,
  getCompetitorDifficultyConfig,
} from './competitorCatalog';
import { MASTERY_TIERS } from './masteryCatalog';
import { RESEARCH_NODES } from './researchCatalog';
import {
  calculateCompetitorNetWorth,
  calculateCompetitorRevenuePerSec,
  calculateOfflineEarnings,
} from './formulas';
import type {
  CompensationPolicy,
  CompetitorActionType,
  CompetitorActivityEntry,
  CompetitorDifficultyId,
  CompetitorState,
  CompetitorsState,
  DepartmentId,
  EmployeeCandidate,
  EmployeeRecord,
  ExecutiveRoleCode,
  FinanceState,
  GameState,
  GlobalState,
  HRState,
  InvestmentHolding,
  LoanRecord,
  MacroPhase,
  MarketBranchRecord,
  PlayerBusinessState,
  PlayerMarketState,
  PricingStance,
  ProgressionBaseline,
  ProgressionState,
  ResearchState,
  SaveLoadResult,
  TransactionRecord,
} from '../types/game';

export const SAVE_KEY_V2 = 'business_empire_v2';
export const LEGACY_SAVE_KEY_V1 = 'bizempire_v1';
export const LEGACY_BACKUP_KEY_V1 = 'bizempire_v1_backup';
export const CORRUPT_BACKUP_KEY = 'business_empire_corrupt_backup';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function toSafeNonNegativeNumber(val: unknown, fallback: number): number {
  if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
    return val;
  }
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    if (Number.isFinite(parsed) && parsed >= 0) {
      return parsed;
    }
  }
  return fallback;
}

function toSafeNumber(val: unknown, fallback: number): number {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return val;
  }
  return fallback;
}

function toSafeNonNegativeInt(val: unknown, fallback: number): number {
  return Math.floor(toSafeNonNegativeNumber(val, fallback));
}

function toSafeTimestamp(val: unknown, fallback: number): number {
  const num = toSafeNonNegativeNumber(val, fallback);
  return num > 0 ? num : fallback;
}

function sanitizeBusinessEntry(
  businessId: string,
  entry: unknown
): PlayerBusinessState {
  const base = createDefaultBusinessState(businessId);
  if (typeof entry === 'number') {
    return {
      ...base,
      owned: toSafeNonNegativeInt(entry, 0),
    };
  }
  if (!entry || typeof entry !== 'object') {
    return base;
  }
  const obj = entry as Record<string, unknown>;
  const owned = toSafeNonNegativeInt(obj.owned ?? obj.count ?? obj.qty, 0);
  const level = Math.min(
    MAX_BUSINESS_LEVEL,
    Math.max(1, toSafeNonNegativeInt(obj.level, 1))
  );
  const expansionLevel = Math.min(
    MAX_BUSINESS_EXPANSION,
    toSafeNonNegativeInt(obj.expansionLevel, 0)
  );
  const reputation = Math.min(
    100,
    Math.max(0, toSafeNonNegativeInt(obj.reputation, 50))
  );
  const assignedStaff = Math.min(
    MAX_BUSINESS_STAFF,
    toSafeNonNegativeInt(obj.assignedStaff, 0)
  );
  const upgrades: Record<string, boolean> = {};
  if (obj.upgrades && typeof obj.upgrades === 'object') {
    for (const [k, v] of Object.entries(obj.upgrades as Record<string, unknown>)) {
      if (v) upgrades[k] = true;
    }
  }

  return {
    businessId,
    owned,
    level,
    expansionLevel,
    reputation,
    assignedStaff,
    isShutdown: Boolean(obj.isShutdown),
    upgrades,
    totalInvested: toSafeNonNegativeNumber(obj.totalInvested, 0),
  };
}

function sanitizeFinanceState(raw: unknown, nowMs: number): FinanceState {
  const base = createInitialFinanceState(nowMs);
  if (!raw || typeof raw !== 'object') {
    return base;
  }
  const f = raw as Record<string, unknown>;

  const loans: LoanRecord[] = Array.isArray(f.loans)
    ? f.loans
        .filter((l): l is Record<string, unknown> => Boolean(l && typeof l === 'object'))
        .map((l) => ({
          id: String(l.id ?? `loan_${nowMs}`),
          offerId: String(l.offerId ?? 'loan_working_capital'),
          name: String(l.name ?? 'Corporate Loan'),
          principal: toSafeNonNegativeNumber(l.principal, 0),
          interestRate: toSafeNonNegativeNumber(l.interestRate, 0.06),
          totalOwed: toSafeNonNegativeNumber(l.totalOwed, 0),
          remainingBalance: toSafeNonNegativeNumber(l.remainingBalance, 0),
          installmentAmount: toSafeNonNegativeNumber(l.installmentAmount, 0),
          totalInstallments: Math.max(1, toSafeNonNegativeInt(l.totalInstallments, 10)),
          paidInstallments: toSafeNonNegativeInt(l.paidInstallments, 0),
          missedPayments: toSafeNonNegativeInt(l.missedPayments, 0),
          intervalSeconds: Math.max(5, toSafeNonNegativeNumber(l.intervalSeconds, 15)),
          secondsUntilNextDue: toSafeNonNegativeNumber(l.secondsUntilNextDue, 15),
          createdAt: toSafeTimestamp(l.createdAt, nowMs),
        }))
        .filter((l) => l.remainingBalance > 0.01)
    : [];

  const investments: Record<string, InvestmentHolding> = { ...base.investments };
  if (f.investments && typeof f.investments === 'object') {
    const rawInv = f.investments as Record<string, unknown>;
    for (const def of INVESTMENT_INSTRUMENTS) {
      const item = rawInv[def.id];
      if (item && typeof item === 'object') {
        const iObj = item as Record<string, unknown>;
        investments[def.id] = {
          instrumentId: def.id,
          units: toSafeNonNegativeInt(iObj.units, 0),
          avgCostPerUnit: toSafeNonNegativeNumber(iObj.avgCostPerUnit, 0),
          currentPrice: Math.max(
            def.basePrice * 0.25,
            toSafeNonNegativeNumber(iObj.currentPrice, def.basePrice)
          ),
          previousPrice: Math.max(
            def.basePrice * 0.25,
            toSafeNonNegativeNumber(iObj.previousPrice, def.basePrice)
          ),
          totalDividendsEarned: toSafeNonNegativeNumber(iObj.totalDividendsEarned, 0),
        };
      }
    }
  }

  const transactions: TransactionRecord[] = Array.isArray(f.transactions)
    ? f.transactions
        .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
        .slice(0, MAX_TRANSACTION_HISTORY)
        .map((t, idx) => ({
          id: String(t.id ?? `tx_restored_${idx}`),
          category: (t.category as TransactionRecord['category']) ?? 'business_purchase',
          amount: toSafeNumber(t.amount, 0),
          timestamp: toSafeTimestamp(t.timestamp, nowMs),
          description: String(t.description ?? 'Recorded transaction'),
          relatedEntityId:
            typeof t.relatedEntityId === 'string' ? t.relatedEntityId : null,
        }))
    : [];

  const history = Array.isArray(f.history)
    ? f.history
        .filter((h): h is Record<string, unknown> => Boolean(h && typeof h === 'object'))
        .slice(-MAX_FINANCIAL_SNAPSHOTS)
        .map((h) => ({
          timestamp: toSafeTimestamp(h.timestamp, nowMs),
          cash: toSafeNonNegativeNumber(h.cash, 0),
          bankBalance: toSafeNonNegativeNumber(h.bankBalance, 0),
          netWorth: toSafeNumber(h.netWorth, 0),
          grossRevenuePerSec: toSafeNonNegativeNumber(h.grossRevenuePerSec, 0),
          operatingCostPerSec: toSafeNonNegativeNumber(h.operatingCostPerSec, 0),
          taxPerSec: toSafeNonNegativeNumber(h.taxPerSec, 0),
          netProfitPerSec: toSafeNonNegativeNumber(h.netProfitPerSec, 0),
        }))
    : base.history;

  const rawMacro =
    f.macro && typeof f.macro === 'object' ? (f.macro as Record<string, unknown>) : {};
  const validPhases: MacroPhase[] = [
    'Recovery',
    'Expansion',
    'Boom',
    'Cooling',
    'Recession',
  ];
  const phase = validPhases.includes(rawMacro.phase as MacroPhase)
    ? (rawMacro.phase as MacroPhase)
    : 'Recovery';
  const cfg = getMacroPhaseConfig(phase);

  return {
    bankBalance: toSafeNonNegativeNumber(f.bankBalance, 0),
    bankYieldRatePerMin: base.bankYieldRatePerMin,
    totalInterestEarned: toSafeNonNegativeNumber(f.totalInterestEarned, 0),
    totalTaxesPaid: toSafeNonNegativeNumber(f.totalTaxesPaid, 0),
    totalDividendsReceived: toSafeNonNegativeNumber(f.totalDividendsReceived, 0),
    loans,
    investments,
    transactions,
    history: history.length > 0 ? history : base.history,
    macro: {
      phase,
      phaseElapsedSeconds: toSafeNonNegativeNumber(rawMacro.phaseElapsedSeconds, 0),
      phaseDurationSeconds: cfg.durationSeconds,
      demandMultiplier: cfg.demandMultiplier,
      inflationMultiplier: cfg.inflationMultiplier,
      cycleCount: toSafeNonNegativeInt(rawMacro.cycleCount, 0),
    },
    economyTickAccumulator: toSafeNonNegativeNumber(f.economyTickAccumulator, 0),
    historyTickAccumulator: toSafeNonNegativeNumber(f.historyTickAccumulator, 0),
  };
}

const VALID_DEPARTMENTS: readonly DepartmentId[] = [
  'executive',
  'finance',
  'operations',
  'technology',
  'marketing',
  'sales',
  'research',
];

const VALID_EXEC_CODES: readonly ExecutiveRoleCode[] = ['CEO', 'CFO', 'COO', 'CTO', 'CMO'];

function sanitizeHRState(raw: unknown, nowMs: number): HRState {
  const base = createInitialHRState();
  if (!raw || typeof raw !== 'object') {
    return base;
  }
  const h = raw as Record<string, unknown>;

  const employees: EmployeeRecord[] = Array.isArray(h.employees)
    ? h.employees
        .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
        .slice(0, MAX_EMPLOYEES)
        .map((e, idx) => {
          const dept = VALID_DEPARTMENTS.includes(e.department as DepartmentId)
            ? (e.department as DepartmentId)
            : 'operations';
          const execCode = VALID_EXEC_CODES.includes(e.executiveCode as ExecutiveRoleCode)
            ? (e.executiveCode as ExecutiveRoleCode)
            : undefined;
          return {
            id: String(e.id ?? `emp_restored_${idx}`),
            name: String(e.name ?? 'Employee'),
            roleTitle: String(e.roleTitle ?? 'Specialist'),
            department: dept,
            isExecutive: Boolean(e.isExecutive && execCode),
            executiveCode: execCode,
            rank: Math.min(MAX_EMPLOYEE_RANK, Math.max(1, toSafeNonNegativeInt(e.rank, 1))),
            skill: Math.min(100, Math.max(1, toSafeNonNegativeInt(e.skill, 50))),
            experience: toSafeNonNegativeNumber(e.experience, 1),
            baseSalaryPerSec: Math.max(0.1, toSafeNonNegativeNumber(e.baseSalaryPerSec, 0.5)),
            morale: Math.min(100, Math.max(5, toSafeNonNegativeNumber(e.morale, 75))),
            trainingLevel: Math.min(
              MAX_EMPLOYEE_TRAINING,
              toSafeNonNegativeInt(e.trainingLevel, 0)
            ),
            assignedBusinessId:
              typeof e.assignedBusinessId === 'string' ? e.assignedBusinessId : null,
            reviewScore: Math.min(100, Math.max(0, toSafeNonNegativeInt(e.reviewScore, 70))),
            lastReviewAt: toSafeTimestamp(e.lastReviewAt, nowMs),
            hiredAt: toSafeTimestamp(e.hiredAt, nowMs),
          };
        })
    : [];

  const candidatePoolSeed = toSafeNonNegativeInt(h.candidatePoolSeed, 0);
  const candidates: EmployeeCandidate[] =
    Array.isArray(h.candidates) && h.candidates.length > 0
      ? h.candidates
          .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
          .map((c, idx) => {
            const dept = VALID_DEPARTMENTS.includes(c.department as DepartmentId)
              ? (c.department as DepartmentId)
              : 'operations';
            const execCode = VALID_EXEC_CODES.includes(c.executiveCode as ExecutiveRoleCode)
              ? (c.executiveCode as ExecutiveRoleCode)
              : undefined;
            return {
              id: String(c.id ?? `cand_restored_${idx}`),
              name: String(c.name ?? 'Candidate'),
              roleTitle: String(c.roleTitle ?? 'Specialist'),
              department: dept,
              isExecutive: Boolean(c.isExecutive && execCode),
              executiveCode: execCode,
              rank: Math.min(MAX_EMPLOYEE_RANK, Math.max(1, toSafeNonNegativeInt(c.rank, 1))),
              skill: Math.min(100, Math.max(1, toSafeNonNegativeInt(c.skill, 50))),
              experience: toSafeNonNegativeNumber(c.experience, 1),
              baseSalaryPerSec: Math.max(0.1, toSafeNonNegativeNumber(c.baseSalaryPerSec, 0.5)),
              initialMorale: Math.min(100, Math.max(20, toSafeNonNegativeNumber(c.initialMorale, 75))),
              hireCost: Math.max(10, toSafeNonNegativeNumber(c.hireCost, 100)),
              summary: String(c.summary ?? 'Department specialist.'),
            };
          })
      : generateCandidatePool(candidatePoolSeed);

  const policy: CompensationPolicy =
    h.policy === 'lean' || h.policy === 'generous' ? h.policy : 'standard';

  return {
    employees,
    candidates,
    policy,
    totalPayrollPaid: toSafeNonNegativeNumber(h.totalPayrollPaid, 0),
    candidatePoolSeed,
    hrTickAccumulator: toSafeNonNegativeNumber(h.hrTickAccumulator, 0),
  };
}

function sanitizeGlobalState(raw: unknown, nowMs: number): GlobalState {
  const base = createInitialGlobalState(nowMs);
  if (!raw || typeof raw !== 'object') {
    return base;
  }
  const g = raw as Record<string, unknown>;
  const markets: Record<string, PlayerMarketState> = { ...base.markets };

  if (g.markets && typeof g.markets === 'object') {
    const rawMarkets = g.markets as Record<string, unknown>;
    for (const def of COUNTRY_MARKETS) {
      const entry = rawMarkets[def.id];
      if (entry && typeof entry === 'object') {
        const mObj = entry as Record<string, unknown>;
        const shift = Math.max(
          0.88,
          Math.min(1.2, toSafeNonNegativeNumber(mObj.demandShift, markets[def.id].demandShift))
        );
        const unlocked = def.id === 'market_usa' ? true : Boolean(mObj.unlocked);
        markets[def.id] = {
          marketId: def.id,
          unlocked,
          unlockedAt: unlocked ? toSafeTimestamp(mObj.unlockedAt, nowMs) : null,
          demandShift: shift,
          conditionLabel: deriveConditionLabel(shift),
        };
      }
    }
  }

  const seenBranchIds = new Set<string>();
  const branches: MarketBranchRecord[] = Array.isArray(g.branches)
    ? g.branches
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((b) => {
          const marketId = String(b.marketId ?? '');
          const businessId = String(b.businessId ?? '');
          return {
            id: `${marketId}__${businessId}`,
            marketId,
            businessId,
            tier: Math.max(1, Math.min(MAX_BRANCH_TIER, toSafeNonNegativeInt(b.tier, 1))),
            totalInvested: toSafeNonNegativeNumber(b.totalInvested, 0),
            openedAt: toSafeTimestamp(b.openedAt, nowMs),
          };
        })
        .filter((b) => {
          if (!getMarketById(b.marketId) || !markets[b.marketId]?.unlocked) return false;
          if (!ALL_BUSINESSES.some((biz) => biz.id === b.businessId)) return false;
          if (seenBranchIds.has(b.id)) return false;
          seenBranchIds.add(b.id);
          return true;
        })
    : [];

  return {
    markets,
    branches,
    globalTickAccumulator: toSafeNonNegativeNumber(g.globalTickAccumulator, 0),
    cycleCount: toSafeNonNegativeInt(g.cycleCount, 0),
  };
}

function sanitizeResearchState(raw: unknown): ResearchState {
  const base = createInitialResearchState(0);
  if (!raw || typeof raw !== 'object') {
    return base;
  }
  const r = raw as Record<string, unknown>;
  const unlockedNodes: Record<string, boolean> = {};
  if (r.unlockedNodes && typeof r.unlockedNodes === 'object') {
    const rawNodes = r.unlockedNodes as Record<string, unknown>;
    for (const def of RESEARCH_NODES) {
      if (rawNodes[def.id]) {
        unlockedNodes[def.id] = true;
      }
    }
  }
  const rp = toSafeNonNegativeNumber(r.researchPoints, 0);
  return {
    researchPoints: rp,
    totalResearchPointsEarned: Math.max(
      rp,
      toSafeNonNegativeNumber(r.totalResearchPointsEarned, rp)
    ),
    unlockedNodes,
  };
}

function sanitizeBaseline(
  raw: unknown,
  fallback: ProgressionBaseline
): ProgressionBaseline {
  if (!raw || typeof raw !== 'object') {
    return { ...fallback };
  }
  const b = raw as Record<string, unknown>;
  return {
    clicks: toSafeNonNegativeInt(b.clicks, fallback.clicks),
    lifetimeEarnings: toSafeNonNegativeNumber(b.lifetimeEarnings, fallback.lifetimeEarnings),
    totalUnits: toSafeNonNegativeInt(b.totalUnits, fallback.totalUnits),
    employeesHired: toSafeNonNegativeInt(b.employeesHired, fallback.employeesHired),
    marketsEntered: Math.max(1, toSafeNonNegativeInt(b.marketsEntered, fallback.marketsEntered)),
    branchesActive: toSafeNonNegativeInt(b.branchesActive, fallback.branchesActive),
    researchUnlocked: toSafeNonNegativeInt(b.researchUnlocked, fallback.researchUnlocked),
  };
}

function sanitizeBoolMap(
  raw: unknown,
  validIds: readonly string[]
): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  if (!raw || typeof raw !== 'object') {
    return out;
  }
  const map = raw as Record<string, unknown>;
  for (const id of validIds) {
    if (map[id]) {
      out[id] = true;
    }
  }
  return out;
}

function sanitizeProgressionState(
  raw: unknown,
  currentBaseline: ProgressionBaseline,
  nowMs: number
): ProgressionState {
  const base = createInitialProgressionState(nowMs);
  if (!raw || typeof raw !== 'object') {
    return {
      ...base,
      dailyBaseline: { ...currentBaseline },
      weeklyBaseline: { ...currentBaseline },
    };
  }
  const p = raw as Record<string, unknown>;

  let dailyCycleStartAt = toSafeTimestamp(p.dailyCycleStartAt, nowMs);
  let dailyClaimed = sanitizeBoolMap(
    p.dailyClaimed,
    DAILY_OBJECTIVES.map((o) => o.id)
  );
  let dailyBaseline = sanitizeBaseline(p.dailyBaseline, base.dailyBaseline);
  if (nowMs >= dailyCycleStartAt + DAILY_CYCLE_MS) {
    dailyCycleStartAt = nowMs;
    dailyClaimed = {};
    dailyBaseline = { ...currentBaseline };
  }

  let weeklyCycleStartAt = toSafeTimestamp(p.weeklyCycleStartAt, nowMs);
  let weeklyClaimed = sanitizeBoolMap(
    p.weeklyClaimed,
    WEEKLY_OBJECTIVES.map((o) => o.id)
  );
  let weeklyBaseline = sanitizeBaseline(p.weeklyBaseline, base.weeklyBaseline);
  if (nowMs >= weeklyCycleStartAt + WEEKLY_CYCLE_MS) {
    weeklyCycleStartAt = nowMs;
    weeklyClaimed = {};
    weeklyBaseline = { ...currentBaseline };
  }

  const validTierIds = new Set<string>(MASTERY_TIERS.map((t) => t.id));
  const claimedMasteryTiers = Array.isArray(p.claimedMasteryTiers)
    ? Array.from(
        new Set(
          p.claimedMasteryTiers.filter(
            (id): id is string => typeof id === 'string' && validTierIds.has(id)
          )
        )
      )
    : [];

  return {
    xp: toSafeNonNegativeNumber(p.xp, 0),
    achievementsClaimed: sanitizeBoolMap(
      p.achievementsClaimed,
      ACHIEVEMENTS.map((a) => a.id)
    ),
    missionsClaimed: sanitizeBoolMap(
      p.missionsClaimed,
      CAREER_MISSIONS.map((m) => m.id)
    ),
    dailyClaimed,
    weeklyClaimed,
    dailyCycleStartAt,
    weeklyCycleStartAt,
    dailyBaseline,
    weeklyBaseline,
    claimedMasteryTiers,
    victoryAcknowledged: Boolean(p.victoryAcknowledged),
  };
}

const VALID_COMPETITOR_DIFFICULTIES: readonly CompetitorDifficultyId[] =
  COMPETITOR_DIFFICULTIES.map((d) => d.id);
const VALID_PRICING_STANCES: readonly PricingStance[] = ['discount', 'balanced', 'premium'];
const VALID_COMP_ACTIONS: readonly CompetitorActionType[] = [
  'expand',
  'hire',
  'research',
  'pricing',
  'market_entry',
  'acquire',
];

function sanitizeCompetitorsState(
  raw: unknown,
  macroDemandMultiplier: number,
  nowMs: number
): CompetitorsState {
  if (!raw || typeof raw !== 'object') {
    return createInitialCompetitorsState('standard', nowMs);
  }
  const c = raw as Record<string, unknown>;
  const difficulty: CompetitorDifficultyId = VALID_COMPETITOR_DIFFICULTIES.includes(
    c.difficulty as CompetitorDifficultyId
  )
    ? (c.difficulty as CompetitorDifficultyId)
    : 'standard';
  const playerPricingStance: PricingStance = VALID_PRICING_STANCES.includes(
    c.playerPricingStance as PricingStance
  )
    ? (c.playerPricingStance as PricingStance)
    : 'balanced';

  const base = createInitialCompetitorsState(difficulty, nowMs);
  const diffCfg = getCompetitorDifficultyConfig(difficulty);
  const rawRivals = Array.isArray(c.rivals) ? c.rivals : [];
  const rivalMap = new Map<string, Record<string, unknown>>();
  for (const item of rawRivals) {
    if (item && typeof item === 'object' && typeof (item as Record<string, unknown>).id === 'string') {
      rivalMap.set(String((item as Record<string, unknown>).id), item as Record<string, unknown>);
    }
  }

  const validRivalIds = new Set<string>(COMPETITOR_PROFILES.map((p) => p.id));
  const acquiredRivalIds = Array.isArray(c.acquiredRivalIds)
    ? Array.from(
        new Set(
          c.acquiredRivalIds.filter(
            (id): id is string => typeof id === 'string' && validRivalIds.has(id)
          )
        )
      )
    : [];
  const acquiredRivalSet = new Set(acquiredRivalIds);

  const rivals: CompetitorState[] = COMPETITOR_PROFILES.map((profile, idx) => {
    const fallback = base.rivals[idx];
    const r = rivalMap.get(profile.id);
    if (!r) return fallback;

    const pricingStance: PricingStance = VALID_PRICING_STANCES.includes(
      r.pricingStance as PricingStance
    )
      ? (r.pricingStance as PricingStance)
      : 'balanced';

    const acquiredByPlayer = Boolean(r.acquiredByPlayer || acquiredRivalSet.has(profile.id));
    if (acquiredByPlayer) {
      acquiredRivalSet.add(profile.id);
    }

    const draft: CompetitorState = {
      id: profile.id,
      cash: toSafeNonNegativeNumber(r.cash, fallback.cash),
      netWorth: 0,
      revenuePerSec: 0,
      unitsOwned: Math.max(1, toSafeNonNegativeInt(r.unitsOwned, fallback.unitsOwned)),
      employees: toSafeNonNegativeInt(r.employees, fallback.employees),
      researchLevel: Math.min(
        MAX_COMPETITOR_RESEARCH_LEVEL,
        toSafeNonNegativeInt(r.researchLevel, fallback.researchLevel)
      ),
      marketsUnlocked: Math.max(
        1,
        Math.min(MAX_COMPETITOR_MARKETS, toSafeNonNegativeInt(r.marketsUnlocked, 1))
      ),
      pricingStance,
      priceMultiplier: PRICING_STANCE_CONFIG[pricingStance].marginMultiplier,
      acquisitions: toSafeNonNegativeInt(r.acquisitions, 0),
      acquiredEntities: Array.isArray(r.acquiredEntities)
        ? r.acquiredEntities.filter((e): e is string => typeof e === 'string').slice(0, 24)
        : [],
      decisionAccumulator: toSafeNonNegativeNumber(
        r.decisionAccumulator,
        fallback.decisionAccumulator
      ),
      lastActionType:
        r.lastActionType === 'init' ||
        VALID_COMP_ACTIONS.includes(r.lastActionType as CompetitorActionType)
          ? (r.lastActionType as CompetitorState['lastActionType'])
          : 'init',
      lastActionSummary:
        typeof r.lastActionSummary === 'string' && r.lastActionSummary.trim() !== ''
          ? r.lastActionSummary
          : fallback.lastActionSummary,
      lastActionAt: toSafeTimestamp(r.lastActionAt, nowMs),
      acquiredByPlayer,
    };
    draft.revenuePerSec = acquiredByPlayer
      ? 0
      : calculateCompetitorRevenuePerSec(
          draft,
          diffCfg,
          macroDemandMultiplier
        );
    draft.netWorth = acquiredByPlayer ? 0 : calculateCompetitorNetWorth(draft);
    return draft;
  });

  const validTargetIds = new Set<string>(STRATEGIC_MA_TARGETS.map((t) => t.id));
  const playerAcquiredTargets = Array.isArray(c.playerAcquiredTargets)
    ? Array.from(
        new Set(
          c.playerAcquiredTargets.filter(
            (id): id is string => typeof id === 'string' && validTargetIds.has(id)
          )
        )
      )
    : [];

  const activityLog: CompetitorActivityEntry[] = Array.isArray(c.activityLog)
    ? c.activityLog
        .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
        .slice(0, MAX_COMPETITOR_ACTIVITY_LOG)
        .map((a, idx) => ({
          id: String(a.id ?? `comp_act_restored_${idx}`),
          competitorId: String(a.competitorId ?? 'market'),
          competitorName: String(a.competitorName ?? 'Market'),
          actionType: VALID_COMP_ACTIONS.includes(a.actionType as CompetitorActionType)
            ? (a.actionType as CompetitorActionType)
            : 'expand',
          summary: String(a.summary ?? 'Corporate update recorded.'),
          timestamp: toSafeTimestamp(a.timestamp, nowMs),
        }))
    : [];

  return {
    difficulty,
    playerPricingStance,
    rivals,
    activityLog,
    cycleCount: toSafeNonNegativeInt(c.cycleCount, 0),
    playerAcquiredTargets,
    acquiredRivalIds: Array.from(acquiredRivalSet),
  };
}

export function sanitizeState(raw: unknown, nowMs: number = Date.now()): GameState {
  const base = createInitialState(nowMs);
  if (!raw || typeof raw !== 'object') {
    return base;
  }
  const obj = raw as Record<string, unknown>;

  const cash = toSafeNonNegativeNumber(obj.cash, 0);
  const runEarnings = toSafeNonNegativeNumber(obj.runEarnings, cash);
  const lifetimeEarnings = Math.max(
    runEarnings,
    toSafeNonNegativeNumber(obj.lifetimeEarnings, Math.max(cash, runEarnings))
  );

  const businesses: GameState['businesses'] = { ...base.businesses };
  if (obj.businesses && typeof obj.businesses === 'object') {
    const rawBiz = obj.businesses as Record<string, unknown>;
    for (const def of ALL_BUSINESSES) {
      if (def.id in rawBiz) {
        businesses[def.id] = sanitizeBusinessEntry(def.id, rawBiz[def.id]);
      }
    }
  }

  const upgrades: GameState['upgrades'] = { ...base.upgrades };
  if (obj.upgrades && typeof obj.upgrades === 'object') {
    const rawUpg = obj.upgrades as Record<string, unknown>;
    for (const def of ORIGINAL_UPGRADES) {
      upgrades[def.id] = Boolean(rawUpg[def.id]);
    }
  }

  const managers: GameState['managers'] = { ...base.managers };
  if (obj.managers && typeof obj.managers === 'object') {
    const rawMgr = obj.managers as Record<string, unknown>;
    for (const def of ORIGINAL_MANAGERS) {
      managers[def.id] = Boolean(rawMgr[def.id]);
    }
  }

  const totalClicks = toSafeNonNegativeInt(obj.totalClicks, 0);
  const finance = sanitizeFinanceState(obj.finance, nowMs);
  const hr = sanitizeHRState(obj.hr, nowMs);
  const global = sanitizeGlobalState(obj.global, nowMs);
  const research = sanitizeResearchState(obj.research);
  const currentBaseline = createBaselineFromState({
    totalClicks,
    lifetimeEarnings,
    businesses,
    hr,
    global,
    research,
  });

  const rawSettings =
    obj.settings && typeof obj.settings === 'object'
      ? (obj.settings as Record<string, unknown>)
      : {};

  return {
    version: 2,
    cash,
    runEarnings,
    lifetimeEarnings,
    totalClicks,
    playTimeSeconds: toSafeNonNegativeNumber(obj.playTimeSeconds, 0),
    prestigePoints: toSafeNonNegativeInt(obj.prestigePoints, 0),
    prestigeCount: toSafeNonNegativeInt(obj.prestigeCount, 0),
    businesses,
    upgrades,
    managers,
    finance,
    hr,
    global,
    research,
    progression: sanitizeProgressionState(obj.progression, currentBaseline, nowMs),
    competitors: sanitizeCompetitorsState(
      obj.competitors,
      finance.macro.demandMultiplier,
      nowMs
    ),
    settings: {
      particlesEnabled:
        typeof rawSettings.particlesEnabled === 'boolean'
          ? rawSettings.particlesEnabled
          : true,
      soundEnabled:
        typeof rawSettings.soundEnabled === 'boolean' ? rawSettings.soundEnabled : true,
    },
    createdAt: toSafeTimestamp(obj.createdAt, nowMs),
    lastSavedAt: toSafeTimestamp(obj.lastSavedAt, nowMs),
    lastOfflineClaimAt: toSafeTimestamp(
      obj.lastOfflineClaimAt,
      toSafeTimestamp(obj.lastSavedAt, nowMs)
    ),
  };
}

export function migrateLegacySaveV1(
  rawV1: unknown,
  nowMs: number = Date.now()
): GameState | null {
  if (!rawV1 || typeof rawV1 !== 'object') {
    return null;
  }
  const v1 = rawV1 as Record<string, unknown>;
  const base = createInitialState(nowMs);

  const cash = toSafeNonNegativeNumber(
    v1.cash ?? v1.money ?? v1.balance ?? v1.dollars,
    0
  );
  const lifetimeEarnings = Math.max(
    cash,
    toSafeNonNegativeNumber(
      v1.lifetimeEarnings ?? v1.totalEarned ?? v1.totalCash ?? v1.allTimeEarnings,
      cash
    )
  );
  const runEarnings = Math.max(
    cash,
    toSafeNonNegativeNumber(v1.runEarnings ?? v1.sessionEarnings, lifetimeEarnings)
  );

  const businesses: GameState['businesses'] = { ...base.businesses };
  const rawBiz = v1.businesses ?? v1.biz;

  if (Array.isArray(rawBiz)) {
    rawBiz.forEach((item, index) => {
      if (item && typeof item === 'object') {
        const bObj = item as Record<string, unknown>;
        const matchedDef =
          ORIGINAL_BUSINESSES.find(
            (def) =>
              def.id === bObj.id ||
              def.id === bObj.businessId ||
              def.name.toLowerCase() === String(bObj.name ?? '').toLowerCase() ||
              def.legacyIndex === index
          ) ?? ORIGINAL_BUSINESSES[index];
        if (matchedDef) {
          const owned = toSafeNonNegativeInt(
            bObj.owned ?? bObj.count ?? bObj.level ?? bObj.qty,
            0
          );
          businesses[matchedDef.id] = {
            ...createDefaultBusinessState(matchedDef.id),
            owned,
          };
        }
      } else if (typeof item === 'number' && ORIGINAL_BUSINESSES[index]) {
        const def = ORIGINAL_BUSINESSES[index];
        businesses[def.id] = {
          ...createDefaultBusinessState(def.id),
          owned: toSafeNonNegativeInt(item, 0),
        };
      }
    });
  } else if (rawBiz && typeof rawBiz === 'object') {
    const bizMap = rawBiz as Record<string, unknown>;
    for (const def of ORIGINAL_BUSINESSES) {
      const candidate =
        bizMap[def.id] ??
        bizMap[String(def.legacyIndex)] ??
        bizMap[`biz_${def.legacyIndex}`] ??
        bizMap[`biz${(def.legacyIndex ?? 0) + 1}`] ??
        bizMap[`b${(def.legacyIndex ?? 0) + 1}`];
      if (candidate !== undefined) {
        businesses[def.id] = sanitizeBusinessEntry(def.id, candidate);
      }
    }
  }

  const upgrades: GameState['upgrades'] = { ...base.upgrades };
  const rawUpgrades = v1.upgrades;
  if (Array.isArray(rawUpgrades)) {
    rawUpgrades.forEach((item, idx) => {
      if (typeof item === 'string' && item in upgrades) {
        upgrades[item] = true;
      } else if (item && typeof item === 'object') {
        const uObj = item as Record<string, unknown>;
        const id = String(uObj.id ?? '');
        if (id in upgrades && (uObj.purchased || uObj.owned || uObj.bought)) {
          upgrades[id] = true;
        } else if (ORIGINAL_UPGRADES[idx] && (uObj.purchased || uObj.owned || uObj.bought)) {
          upgrades[ORIGINAL_UPGRADES[idx].id] = true;
        }
      } else if (item === true && ORIGINAL_UPGRADES[idx]) {
        upgrades[ORIGINAL_UPGRADES[idx].id] = true;
      }
    });
  } else if (rawUpgrades && typeof rawUpgrades === 'object') {
    const uMap = rawUpgrades as Record<string, unknown>;
    for (const def of ORIGINAL_UPGRADES) {
      if (uMap[def.id]) {
        upgrades[def.id] = true;
      }
    }
  }

  const managers: GameState['managers'] = { ...base.managers };
  const rawManagers = v1.managers;
  if (Array.isArray(rawManagers)) {
    rawManagers.forEach((item, idx) => {
      if (typeof item === 'string' && item in managers) {
        managers[item] = true;
      } else if (item && typeof item === 'object') {
        const mObj = item as Record<string, unknown>;
        const targetBiz = ORIGINAL_BUSINESSES.find(
          (b) => b.id === mObj.businessId || b.legacyIndex === idx
        );
        const mgr =
          ORIGINAL_MANAGERS.find((m) => m.id === mObj.id) ??
          (targetBiz
            ? ORIGINAL_MANAGERS.find((m) => m.businessId === targetBiz.id)
            : ORIGINAL_MANAGERS[idx]);
        if (mgr && (mObj.hired || mObj.owned || mObj.active)) {
          managers[mgr.id] = true;
        }
      } else if (item === true && ORIGINAL_MANAGERS[idx]) {
        managers[ORIGINAL_MANAGERS[idx].id] = true;
      }
    });
  } else if (rawManagers && typeof rawManagers === 'object') {
    const mMap = rawManagers as Record<string, unknown>;
    ORIGINAL_MANAGERS.forEach((mgr, idx) => {
      const bizDef = ORIGINAL_BUSINESSES[idx];
      if (
        mMap[mgr.id] ||
        mMap[mgr.businessId] ||
        (bizDef && mMap[String(bizDef.legacyIndex)])
      ) {
        managers[mgr.id] = true;
      }
    });
  }

  const lastSavedAt = toSafeTimestamp(
    v1.lastSavedAt ?? v1.lastSave ?? v1.savedAt ?? v1.timestamp,
    nowMs
  );

  return {
    version: 2,
    cash,
    runEarnings,
    lifetimeEarnings,
    totalClicks: toSafeNonNegativeInt(v1.totalClicks ?? v1.clicks, 0),
    playTimeSeconds: toSafeNonNegativeNumber(v1.playTimeSeconds ?? v1.playTime, 0),
    prestigePoints: toSafeNonNegativeInt(
      v1.prestigePoints ?? v1.prestige ?? v1.angels,
      0
    ),
    prestigeCount: toSafeNonNegativeInt(
      v1.prestigeCount ??
        (toSafeNonNegativeInt(v1.prestigePoints ?? v1.prestige, 0) > 0 ? 1 : 0),
      0
    ),
    businesses,
    upgrades,
    managers,
    finance: createInitialFinanceState(lastSavedAt),
    hr: createInitialHRState(),
    global: createInitialGlobalState(lastSavedAt),
    research: createInitialResearchState(0),
    progression: createInitialProgressionState(lastSavedAt),
    competitors: createInitialCompetitorsState('standard', lastSavedAt),
    settings: base.settings,
    createdAt: toSafeTimestamp(v1.createdAt, lastSavedAt),
    lastSavedAt,
    lastOfflineClaimAt: lastSavedAt,
  };
}

export function saveGameToStorage(
  storage: StorageLike,
  state: GameState,
  nowMs: number = Date.now()
): boolean {
  try {
    const payload: GameState = {
      ...state,
      version: 2,
      lastSavedAt: nowMs,
    };
    storage.setItem(SAVE_KEY_V2, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadGameFromStorage(
  storage: StorageLike,
  nowMs: number = Date.now()
): SaveLoadResult {
  const rawV2 = storage.getItem(SAVE_KEY_V2);
  if (rawV2) {
    try {
      const parsed = JSON.parse(rawV2);
      const state = sanitizeState(parsed, nowMs);
      const offline = calculateOfflineEarnings(state, nowMs);
      return {
        state,
        source: 'v2',
        offlineSummary: offline.valid ? offline : null,
      };
    } catch {
      try {
        storage.setItem(CORRUPT_BACKUP_KEY, rawV2);
      } catch {
        // Ignore storage quota errors
      }
      const rawV1Fallback =
        storage.getItem(LEGACY_BACKUP_KEY_V1) ?? storage.getItem(LEGACY_SAVE_KEY_V1);
      if (rawV1Fallback) {
        try {
          const parsedV1 = JSON.parse(rawV1Fallback);
          const migrated = migrateLegacySaveV1(parsedV1, nowMs);
          if (migrated) {
            return {
              state: migrated,
              source: 'migrated_v1',
              offlineSummary: null,
              notice:
                'Primary save was corrupted and backed up. Recovered progress from legacy backup.',
            };
          }
        } catch {
          // Continue to fresh fallback
        }
      }
      return {
        state: createInitialState(nowMs),
        source: 'corrupt_fallback',
        offlineSummary: null,
        notice:
          'Saved data could not be parsed. A backup copy was preserved; you can import a save in Settings.',
      };
    }
  }

  const rawV1 = storage.getItem(LEGACY_SAVE_KEY_V1);
  if (rawV1) {
    try {
      if (!storage.getItem(LEGACY_BACKUP_KEY_V1)) {
        storage.setItem(LEGACY_BACKUP_KEY_V1, rawV1);
      }
      const parsedV1 = JSON.parse(rawV1);
      const migrated = migrateLegacySaveV1(parsedV1, nowMs);
      if (migrated) {
        saveGameToStorage(storage, migrated, migrated.lastSavedAt);
        const offline = calculateOfflineEarnings(migrated, nowMs);
        return {
          state: migrated,
          source: 'migrated_v1',
          offlineSummary: offline.valid ? offline : null,
          notice: 'Migrated your legacy bizempire_v1 save to Business Empire v2.',
        };
      }
    } catch {
      return {
        state: createInitialState(nowMs),
        source: 'corrupt_fallback',
        offlineSummary: null,
        notice:
          'Legacy save bizempire_v1 could not be migrated automatically and was kept untouched.',
      };
    }
  }

  return {
    state: createInitialState(nowMs),
    source: 'fresh',
    offlineSummary: null,
  };
}

export function resetGameInStorage(
  storage: StorageLike,
  nowMs: number = Date.now()
): GameState {
  const fresh = createInitialState(nowMs);
  saveGameToStorage(storage, fresh, nowMs);
  return fresh;
}
