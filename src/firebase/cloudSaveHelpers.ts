import {
  calculateNetWorth,
  calculateTotalIncomePerSec,
} from '../game/formulas';
import { sanitizeState } from '../game/storage';
import type { GameState } from '../types/game';

export const CLOUD_SAVE_SCHEMA_VERSION = 2;

export interface CloudSaveSummary {
  cash: number;
  netWorth: number;
  incomePerSec: number;
  totalBusinessesOwned: number;
  prestigePoints: number;
}

export interface CloudSaveDocumentPayload {
  ownerId: string;
  revision: number;
  schemaVersion: number;
  clientSavedAt: number;
  summary: CloudSaveSummary;
  state: GameState;
}

export interface CloudSaveSnapshot {
  ownerId: string;
  revision: number;
  schemaVersion: number;
  clientSavedAt: number;
  summary: CloudSaveSummary;
  state: GameState;
  createdAtMs: number;
  updatedAtMs: number;
}

export type CloudSyncDecision = 'in_sync' | 'push_local' | 'pull_cloud' | 'conflict';

/**
 * Recursively clones plain JSON-compatible objects/arrays while removing undefined keys
 * and coercing non-finite numbers to 0 so Firestore setDoc never rejects native maps.
 */
export function stripUndefinedForFirestore<T>(value: T): T {
  if (value === null) {
    return null as T;
  }
  if (typeof value === 'number') {
    return (Number.isFinite(value) ? value : 0) as T;
  }
  if (typeof value === 'string' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedForFirestore(item)) as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        out[key] = stripUndefinedForFirestore(val);
      }
    }
    return out as T;
  }
  return value;
}

export function sanitizeUsernameBase(raw: string, fallbackSuffix: string): string {
  const stripped = raw
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '');

  const candidate = stripped.length >= 3 ? stripped.slice(0, 18) : `tycoon_${fallbackSuffix.slice(0, 8)}`;
  return candidate.slice(0, 24);
}

export function clampBound(num: number, max: number): number {
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(max, num);
}

export function buildCloudSaveSummary(state: GameState): CloudSaveSummary {
  const safeState = sanitizeState(
    state,
    typeof state?.lastSavedAt === 'number' && Number.isFinite(state.lastSavedAt)
      ? state.lastSavedAt
      : 0
  );
  const totalUnits = Object.values(safeState.businesses).reduce(
    (sum, b) => sum + (b && Number.isFinite(b.owned) ? b.owned : 0),
    0
  );
  const safeTotalUnits = Number.isFinite(totalUnits) ? Math.floor(totalUnits) : 0;
  const safePrestige = Number.isFinite(safeState.prestigePoints)
    ? Math.floor(safeState.prestigePoints)
    : 0;
  return {
    cash: clampBound(safeState.cash, 1e18),
    netWorth: clampBound(calculateNetWorth(safeState), 1e18),
    incomePerSec: clampBound(calculateTotalIncomePerSec(safeState), 1e15),
    totalBusinessesOwned: Math.min(10_000_000, Math.max(0, safeTotalUnits)),
    prestigePoints: Math.min(10_000_000, Math.max(0, safePrestige)),
  };
}

function normalizeFiniteNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value === 0 ? 0 : value;
  }
  return fallback;
}

function normalizeNonNegativeNumber(value: unknown, fallback = 0): number {
  const num = normalizeFiniteNumber(value, fallback);
  return num >= 0 ? num : fallback;
}

function normalizeNonNegativeInt(value: unknown, fallback = 0): number {
  return Math.floor(normalizeNonNegativeNumber(value, fallback));
}

function normalizeTruthyKeys(raw: unknown): string[] {
  if (!raw || typeof raw !== 'object') {
    return [];
  }
  return Object.keys(raw as Record<string, unknown>)
    .filter((key) => Boolean((raw as Record<string, unknown>)[key]))
    .sort();
}

function normalizeSortedUniqueStrings(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return Array.from(
    new Set(raw.filter((item): item is string => typeof item === 'string'))
  ).sort();
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function asRecord(value: unknown): Record<string, unknown> {
  return isPlainRecord(value) ? value : {};
}

function canonicalizeBaseline(raw: unknown): Record<string, number> {
  const b = asRecord(raw);
  return {
    branchesActive: normalizeNonNegativeInt(b.branchesActive, 0),
    clicks: normalizeNonNegativeInt(b.clicks, 0),
    employeesHired: normalizeNonNegativeInt(b.employeesHired, 0),
    lifetimeEarnings: normalizeNonNegativeNumber(b.lifetimeEarnings, 0),
    marketsEntered: Math.max(1, normalizeNonNegativeInt(b.marketsEntered, 1)),
    researchUnlocked: normalizeNonNegativeInt(b.researchUnlocked, 0),
    totalUnits: normalizeNonNegativeInt(b.totalUnits, 0),
  };
}

function buildCanonicalPersistentGameState(state: GameState): Record<string, unknown> {
  const s = asRecord(state);

  const rawBusinesses = asRecord(s.businesses);
  const businesses: Record<string, unknown> = {};
  for (const key of Object.keys(rawBusinesses).sort()) {
    const entry = rawBusinesses[key];
    if (!isPlainRecord(entry)) continue;
    businesses[key] = {
      assignedStaff: normalizeNonNegativeInt(entry.assignedStaff, 0),
      businessId:
        typeof entry.businessId === 'string' && entry.businessId.length > 0
          ? entry.businessId
          : key,
      expansionLevel: normalizeNonNegativeInt(entry.expansionLevel, 0),
      isShutdown: Boolean(entry.isShutdown),
      level: Math.max(1, normalizeNonNegativeInt(entry.level, 1)),
      owned: normalizeNonNegativeInt(entry.owned, 0),
      reputation: Math.min(100, Math.max(0, normalizeNonNegativeInt(entry.reputation, 50))),
      totalInvested: normalizeNonNegativeNumber(entry.totalInvested, 0),
      upgrades: normalizeTruthyKeys(entry.upgrades),
    };
  }

  const rawFinance = asRecord(s.finance);
  const rawInvestments = asRecord(rawFinance.investments);
  const investments: Record<string, unknown> = {};
  for (const key of Object.keys(rawInvestments).sort()) {
    const inv = rawInvestments[key];
    if (!isPlainRecord(inv)) continue;
    investments[key] = {
      avgCostPerUnit: normalizeNonNegativeNumber(inv.avgCostPerUnit, 0),
      currentPrice: normalizeNonNegativeNumber(inv.currentPrice, 0),
      instrumentId:
        typeof inv.instrumentId === 'string' && inv.instrumentId.length > 0
          ? inv.instrumentId
          : key,
      previousPrice: normalizeNonNegativeNumber(inv.previousPrice, 0),
      totalDividendsEarned: normalizeNonNegativeNumber(inv.totalDividendsEarned, 0),
      units: normalizeNonNegativeInt(inv.units, 0),
    };
  }

  const loans = Array.isArray(rawFinance.loans)
    ? rawFinance.loans
        .filter(isPlainRecord)
        .filter((l) => normalizeNonNegativeNumber(l.remainingBalance, 0) > 0.01)
        .map((l) => ({
          createdAt: normalizeNonNegativeNumber(l.createdAt, 0),
          id: String(l.id ?? ''),
          installmentAmount: normalizeNonNegativeNumber(l.installmentAmount, 0),
          interestRate: normalizeNonNegativeNumber(l.interestRate, 0),
          intervalSeconds: normalizeNonNegativeNumber(l.intervalSeconds, 15),
          missedPayments: normalizeNonNegativeInt(l.missedPayments, 0),
          name: String(l.name ?? ''),
          offerId: String(l.offerId ?? ''),
          paidInstallments: normalizeNonNegativeInt(l.paidInstallments, 0),
          principal: normalizeNonNegativeNumber(l.principal, 0),
          remainingBalance: normalizeNonNegativeNumber(l.remainingBalance, 0),
          secondsUntilNextDue: normalizeNonNegativeNumber(l.secondsUntilNextDue, 0),
          totalInstallments: Math.max(1, normalizeNonNegativeInt(l.totalInstallments, 1)),
          totalOwed: normalizeNonNegativeNumber(l.totalOwed, 0),
        }))
    : [];

  const transactions = Array.isArray(rawFinance.transactions)
    ? rawFinance.transactions.filter(isPlainRecord).map((t) => ({
        amount: normalizeFiniteNumber(t.amount, 0),
        category: String(t.category ?? 'business_purchase'),
        description: String(t.description ?? ''),
        id: String(t.id ?? ''),
        relatedEntityId: typeof t.relatedEntityId === 'string' ? t.relatedEntityId : null,
        timestamp: normalizeNonNegativeNumber(t.timestamp, 0),
      }))
    : [];

  const history = Array.isArray(rawFinance.history)
    ? rawFinance.history.filter(isPlainRecord).map((h) => ({
        bankBalance: normalizeNonNegativeNumber(h.bankBalance, 0),
        cash: normalizeNonNegativeNumber(h.cash, 0),
        grossRevenuePerSec: normalizeNonNegativeNumber(h.grossRevenuePerSec, 0),
        netProfitPerSec: normalizeFiniteNumber(h.netProfitPerSec, 0),
        netWorth: normalizeFiniteNumber(h.netWorth, 0),
        operatingCostPerSec: normalizeNonNegativeNumber(h.operatingCostPerSec, 0),
        taxPerSec: normalizeNonNegativeNumber(h.taxPerSec, 0),
        timestamp: normalizeNonNegativeNumber(h.timestamp, 0),
      }))
    : [];

  const rawMacro = asRecord(rawFinance.macro);

  const rawHr = asRecord(s.hr);
  const employees = Array.isArray(rawHr.employees)
    ? rawHr.employees.filter(isPlainRecord).map((e) => {
        const execCode = typeof e.executiveCode === 'string' ? e.executiveCode : null;
        const isExecutive = Boolean(e.isExecutive && execCode);
        return {
          assignedBusinessId:
            typeof e.assignedBusinessId === 'string' ? e.assignedBusinessId : null,
          baseSalaryPerSec: normalizeNonNegativeNumber(e.baseSalaryPerSec, 0),
          department: String(e.department ?? 'operations'),
          executiveCode: isExecutive ? execCode : null,
          experience: normalizeNonNegativeNumber(e.experience, 0),
          hiredAt: normalizeNonNegativeNumber(e.hiredAt, 0),
          id: String(e.id ?? ''),
          isExecutive,
          lastReviewAt: normalizeNonNegativeNumber(e.lastReviewAt, 0),
          morale: normalizeNonNegativeNumber(e.morale, 75),
          name: String(e.name ?? ''),
          rank: Math.max(1, normalizeNonNegativeInt(e.rank, 1)),
          reviewScore: normalizeNonNegativeInt(e.reviewScore, 70),
          roleTitle: String(e.roleTitle ?? ''),
          skill: Math.max(1, normalizeNonNegativeInt(e.skill, 50)),
          trainingLevel: normalizeNonNegativeInt(e.trainingLevel, 0),
        };
      })
    : [];

  const candidates = Array.isArray(rawHr.candidates)
    ? rawHr.candidates.filter(isPlainRecord).map((c) => {
        const execCode = typeof c.executiveCode === 'string' ? c.executiveCode : null;
        const isExecutive = Boolean(c.isExecutive && execCode);
        return {
          baseSalaryPerSec: normalizeNonNegativeNumber(c.baseSalaryPerSec, 0),
          department: String(c.department ?? 'operations'),
          executiveCode: isExecutive ? execCode : null,
          experience: normalizeNonNegativeNumber(c.experience, 0),
          hireCost: normalizeNonNegativeNumber(c.hireCost, 0),
          id: String(c.id ?? ''),
          initialMorale: normalizeNonNegativeNumber(c.initialMorale, 75),
          isExecutive,
          name: String(c.name ?? ''),
          rank: Math.max(1, normalizeNonNegativeInt(c.rank, 1)),
          roleTitle: String(c.roleTitle ?? ''),
          skill: Math.max(1, normalizeNonNegativeInt(c.skill, 50)),
          summary: String(c.summary ?? ''),
        };
      })
    : [];

  const rawGlobal = asRecord(s.global);
  const rawMarkets = asRecord(rawGlobal.markets);
  const markets: Record<string, unknown> = {};
  for (const key of Object.keys(rawMarkets).sort()) {
    const m = rawMarkets[key];
    if (!isPlainRecord(m)) continue;
    const unlocked = Boolean(m.unlocked);
    markets[key] = {
      conditionLabel: String(m.conditionLabel ?? 'Steady'),
      demandShift: normalizeNonNegativeNumber(m.demandShift, 1),
      marketId:
        typeof m.marketId === 'string' && m.marketId.length > 0 ? m.marketId : key,
      unlocked,
      unlockedAt: unlocked ? normalizeNonNegativeNumber(m.unlockedAt, 0) : null,
    };
  }

  const branches = Array.isArray(rawGlobal.branches)
    ? rawGlobal.branches.filter(isPlainRecord).map((b) => ({
        businessId: String(b.businessId ?? ''),
        id: String(b.id ?? ''),
        marketId: String(b.marketId ?? ''),
        openedAt: normalizeNonNegativeNumber(b.openedAt, 0),
        tier: Math.max(1, normalizeNonNegativeInt(b.tier, 1)),
        totalInvested: normalizeNonNegativeNumber(b.totalInvested, 0),
      }))
    : [];

  const rawResearch = asRecord(s.research);
  const rp = normalizeNonNegativeNumber(rawResearch.researchPoints, 0);

  const rawProgression = asRecord(s.progression);

  const rawCompetitors = asRecord(s.competitors);
  const rivals = Array.isArray(rawCompetitors.rivals)
    ? rawCompetitors.rivals.filter(isPlainRecord).map((r) => ({
        acquiredByPlayer: Boolean(r.acquiredByPlayer),
        acquiredEntities: Array.isArray(r.acquiredEntities)
          ? r.acquiredEntities.filter((item): item is string => typeof item === 'string')
          : [],
        acquisitions: normalizeNonNegativeInt(r.acquisitions, 0),
        cash: normalizeNonNegativeNumber(r.cash, 0),
        decisionAccumulator: normalizeNonNegativeNumber(r.decisionAccumulator, 0),
        employees: normalizeNonNegativeInt(r.employees, 0),
        id: String(r.id ?? ''),
        lastActionAt: normalizeNonNegativeNumber(r.lastActionAt, 0),
        lastActionSummary: String(r.lastActionSummary ?? ''),
        lastActionType: String(r.lastActionType ?? 'init'),
        marketsUnlocked: Math.max(1, normalizeNonNegativeInt(r.marketsUnlocked, 1)),
        netWorth: normalizeFiniteNumber(r.netWorth, 0),
        priceMultiplier: normalizeNonNegativeNumber(r.priceMultiplier, 1),
        pricingStance: String(r.pricingStance ?? 'balanced'),
        researchLevel: normalizeNonNegativeInt(r.researchLevel, 0),
        revenuePerSec: normalizeNonNegativeNumber(r.revenuePerSec, 0),
        unitsOwned: Math.max(1, normalizeNonNegativeInt(r.unitsOwned, 1)),
      }))
    : [];

  const activityLog = Array.isArray(rawCompetitors.activityLog)
    ? rawCompetitors.activityLog.filter(isPlainRecord).map((a) => ({
        actionType: String(a.actionType ?? 'expand'),
        competitorId: String(a.competitorId ?? ''),
        competitorName: String(a.competitorName ?? ''),
        id: String(a.id ?? ''),
        summary: String(a.summary ?? ''),
        timestamp: normalizeNonNegativeNumber(a.timestamp, 0),
      }))
    : [];

  const rawSettings = asRecord(s.settings);

  const createdAt = normalizeNonNegativeNumber(s.createdAt, 0);
  const lastOfflineClaimAtRaw = normalizeNonNegativeNumber(s.lastOfflineClaimAt, 0);
  const lastOfflineClaimAt =
    lastOfflineClaimAtRaw > 0
      ? lastOfflineClaimAtRaw
      : normalizeNonNegativeNumber(s.lastSavedAt, 0);

  return {
    businesses,
    cash: normalizeNonNegativeNumber(s.cash, 0),
    competitors: {
      acquiredRivalIds: normalizeSortedUniqueStrings(rawCompetitors.acquiredRivalIds),
      activityLog,
      cycleCount: normalizeNonNegativeInt(rawCompetitors.cycleCount, 0),
      difficulty: String(rawCompetitors.difficulty ?? 'standard'),
      playerAcquiredTargets: normalizeSortedUniqueStrings(
        rawCompetitors.playerAcquiredTargets
      ),
      playerPricingStance: String(rawCompetitors.playerPricingStance ?? 'balanced'),
      rivals,
    },
    createdAt,
    finance: {
      bankBalance: normalizeNonNegativeNumber(rawFinance.bankBalance, 0),
      bankYieldRatePerMin: normalizeNonNegativeNumber(rawFinance.bankYieldRatePerMin, 0),
      economyTickAccumulator: normalizeNonNegativeNumber(
        rawFinance.economyTickAccumulator,
        0
      ),
      history,
      historyTickAccumulator: normalizeNonNegativeNumber(
        rawFinance.historyTickAccumulator,
        0
      ),
      investments,
      loans,
      macro: {
        cycleCount: normalizeNonNegativeInt(rawMacro.cycleCount, 0),
        demandMultiplier: normalizeNonNegativeNumber(rawMacro.demandMultiplier, 1),
        inflationMultiplier: normalizeNonNegativeNumber(rawMacro.inflationMultiplier, 1),
        phase: String(rawMacro.phase ?? 'Recovery'),
        phaseDurationSeconds: normalizeNonNegativeNumber(rawMacro.phaseDurationSeconds, 120),
        phaseElapsedSeconds: normalizeNonNegativeNumber(rawMacro.phaseElapsedSeconds, 0),
      },
      totalDividendsReceived: normalizeNonNegativeNumber(
        rawFinance.totalDividendsReceived,
        0
      ),
      totalInterestEarned: normalizeNonNegativeNumber(rawFinance.totalInterestEarned, 0),
      totalTaxesPaid: normalizeNonNegativeNumber(rawFinance.totalTaxesPaid, 0),
      transactions,
    },
    global: {
      branches,
      cycleCount: normalizeNonNegativeInt(rawGlobal.cycleCount, 0),
      globalTickAccumulator: normalizeNonNegativeNumber(
        rawGlobal.globalTickAccumulator,
        0
      ),
      markets,
    },
    hr: {
      candidatePoolSeed: normalizeNonNegativeInt(rawHr.candidatePoolSeed, 0),
      candidates,
      employees,
      hrTickAccumulator: normalizeNonNegativeNumber(rawHr.hrTickAccumulator, 0),
      policy:
        rawHr.policy === 'lean' || rawHr.policy === 'generous'
          ? rawHr.policy
          : 'standard',
      totalPayrollPaid: normalizeNonNegativeNumber(rawHr.totalPayrollPaid, 0),
    },
    lastOfflineClaimAt,
    lifetimeEarnings: normalizeNonNegativeNumber(s.lifetimeEarnings, 0),
    managers: normalizeTruthyKeys(s.managers),
    playTimeSeconds: normalizeNonNegativeNumber(s.playTimeSeconds, 0),
    prestigeCount: normalizeNonNegativeInt(s.prestigeCount, 0),
    prestigePoints: normalizeNonNegativeInt(s.prestigePoints, 0),
    progression: {
      achievementsClaimed: normalizeTruthyKeys(rawProgression.achievementsClaimed),
      claimedMasteryTiers: normalizeSortedUniqueStrings(
        rawProgression.claimedMasteryTiers
      ),
      dailyBaseline: canonicalizeBaseline(rawProgression.dailyBaseline),
      dailyClaimed: normalizeTruthyKeys(rawProgression.dailyClaimed),
      dailyCycleStartAt: normalizeNonNegativeNumber(rawProgression.dailyCycleStartAt, 0),
      missionsClaimed: normalizeTruthyKeys(rawProgression.missionsClaimed),
      victoryAcknowledged: Boolean(rawProgression.victoryAcknowledged),
      weeklyBaseline: canonicalizeBaseline(rawProgression.weeklyBaseline),
      weeklyClaimed: normalizeTruthyKeys(rawProgression.weeklyClaimed),
      weeklyCycleStartAt: normalizeNonNegativeNumber(rawProgression.weeklyCycleStartAt, 0),
      xp: normalizeNonNegativeNumber(rawProgression.xp, 0),
    },
    research: {
      researchPoints: rp,
      totalResearchPointsEarned: Math.max(
        rp,
        normalizeNonNegativeNumber(rawResearch.totalResearchPointsEarned, rp)
      ),
      unlockedNodes: normalizeTruthyKeys(rawResearch.unlockedNodes),
    },
    runEarnings: normalizeNonNegativeNumber(s.runEarnings, 0),
    settings: {
      particlesEnabled:
        typeof rawSettings.particlesEnabled === 'boolean'
          ? rawSettings.particlesEnabled
          : true,
      soundEnabled:
        typeof rawSettings.soundEnabled === 'boolean' ? rawSettings.soundEnabled : true,
    },
    totalClicks: normalizeNonNegativeInt(s.totalClicks, 0),
    upgrades: normalizeTruthyKeys(s.upgrades),
    version: normalizeNonNegativeInt(s.version, 2),
  };
}

function stableCanonicalStringify(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? JSON.stringify(value === 0 ? 0 : value) : '0';
  }
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) {
    const items = value.map((item) =>
      item === undefined ? 'null' : stableCanonicalStringify(item)
    );
    return `[${items.join(',')}]`;
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort();
    const pairs = keys.map(
      (k) => `${JSON.stringify(k)}:${stableCanonicalStringify(obj[k])}`
    );
    return `{${pairs.join(',')}}`;
  }
  return 'null';
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256HexSync(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;

  const view = new DataView(buf.buffer);
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  view.setUint32(paddedLen - 8, highBits, false);
  view.setUint32(paddedLen - 4, lowBits, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 =
        ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^
        ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^
        (w[i - 15] >>> 3);
      const s1 =
        ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^
        ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^
        (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

export function computeCloudSyncFingerprint(state: GameState): string {
  const canonical = buildCanonicalPersistentGameState(state);
  const serialized = stableCanonicalStringify(canonical);
  return `v2:${sha256HexSync(serialized)}`;
}

export function buildCloudSavePayload(params: {
  ownerId: string;
  state: GameState;
  nextRevision: number;
  clientSavedAt?: number;
}): CloudSaveDocumentPayload {
  const clientSavedAt =
    typeof params.clientSavedAt === 'number' && Number.isFinite(params.clientSavedAt) && params.clientSavedAt >= 0
      ? Math.floor(params.clientSavedAt)
      : Date.now();
  const safeRevision =
    typeof params.nextRevision === 'number' && Number.isFinite(params.nextRevision)
      ? Math.max(1, Math.floor(params.nextRevision))
      : 1;
  const sanitized = sanitizeState({ ...params.state, lastSavedAt: clientSavedAt }, clientSavedAt);
  return {
    ownerId: params.ownerId,
    revision: safeRevision,
    schemaVersion: CLOUD_SAVE_SCHEMA_VERSION,
    clientSavedAt,
    summary: buildCloudSaveSummary(sanitized),
    state: stripUndefinedForFirestore(sanitized),
  };
}

function readTimestampMillis(val: unknown, fallback: number): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis?: unknown }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return fallback;
}

export function parseAndValidateCloudSave(
  raw: unknown,
  nowMs?: number
): CloudSaveSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.ownerId !== 'string' || obj.ownerId.length === 0) return null;
  if (typeof obj.revision !== 'number' || !Number.isFinite(obj.revision) || obj.revision < 1) {
    return null;
  }
  if (!obj.state || typeof obj.state !== 'object') return null;

  const fallbackNowMs =
    typeof obj.clientSavedAt === 'number' && Number.isFinite(obj.clientSavedAt) && obj.clientSavedAt > 0
      ? obj.clientSavedAt
      : Date.now();
  const validationNowMs =
    typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : fallbackNowMs;

  const state = sanitizeState(obj.state, validationNowMs);
  const clientSavedAt =
    typeof obj.clientSavedAt === 'number' && Number.isFinite(obj.clientSavedAt)
      ? obj.clientSavedAt
      : state.lastSavedAt;

  return {
    ownerId: obj.ownerId,
    revision: Math.floor(obj.revision),
    schemaVersion: typeof obj.schemaVersion === 'number' ? Math.floor(obj.schemaVersion) : 2,
    clientSavedAt,
    summary: buildCloudSaveSummary(state),
    state,
    createdAtMs: readTimestampMillis(obj.createdAt, clientSavedAt),
    updatedAtMs: readTimestampMillis(obj.updatedAt, clientSavedAt),
  };
}

export function hasMeaningfulProgress(state: GameState): boolean {
  if (state.totalClicks > 0 || state.lifetimeEarnings > 0 || state.prestigeCount > 0 || state.prestigePoints > 0) {
    return true;
  }
  return Object.values(state.businesses).some((b) => b.owned > 0);
}

/**
 * Decides whether a signed-in session should pull the cloud save, push the local save,
 * or surface a safe conflict prompt so an older local save never overwrites a newer cloud save.
 */
export function assessCloudSaveSync(
  localState: GameState,
  cloudSave: CloudSaveSnapshot | null,
  lastKnownCloudRevision: number | null
): CloudSyncDecision {
  if (!cloudSave) {
    return hasMeaningfulProgress(localState) ? 'push_local' : 'in_sync';
  }

  const localFp = computeCloudSyncFingerprint(localState);
  const cloudFp = computeCloudSyncFingerprint(cloudSave.state);
  if (localFp === cloudFp) {
    return 'in_sync';
  }

  if (!hasMeaningfulProgress(localState)) {
    return 'pull_cloud';
  }

  // Cloud save advanced on another device since this browser last synced
  if (lastKnownCloudRevision !== null && cloudSave.revision > lastKnownCloudRevision) {
    return 'conflict';
  }

  // First login on a device that already has meaningful local progress different from cloud
  if (lastKnownCloudRevision === null) {
    if (cloudSave.summary.netWorth > calculateNetWorth(localState) * 1.1 && localState.lastSavedAt <= cloudSave.clientSavedAt) {
      return 'pull_cloud';
    }
    return 'conflict';
  }

  // Same base revision as cloud, local moved ahead cleanly
  if (cloudSave.revision === lastKnownCloudRevision) {
    return 'push_local';
  }

  return 'conflict';
}

export function formatCloudErrorMessage(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';
  let msg = error instanceof Error ? error.message : String(error ?? 'Authentication failed.');

  // Extract inner message if thrown via handleFirestoreError(JSON.stringify(FirestoreErrorInfo))
  if (msg.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(msg) as { error?: unknown };
      if (typeof parsed?.error === 'string' && parsed.error.trim().length > 0) {
        msg = parsed.error.trim();
      }
    } catch {
      // Keep original message if not valid JSON
    }
  }

  const lower = msg.toLowerCase();
  if (code === 'resource-exhausted' || lower.includes('quota exceeded') || lower.includes('resource-exhausted')) {
    return 'Cloud service quota temporarily reached. Your local save remains safe—please try syncing again later.';
  }
  if (code === 'permission-denied' || lower.includes('missing or insufficient permissions')) {
    return 'Access denied for that Cloud Firestore operation. Verify your email or sign in again.';
  }
  if (code === 'unavailable' || lower.includes('client is offline')) {
    return 'Cloud service is temporarily unavailable. Check your connection and try again.';
  }

  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account already exists for that email address. Sign in instead or reset your password.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not yet enabled on the Firebase project. Enable Email/Password under Firebase Console → Authentication → Sign-in method, or use Continue with Google.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before finishing.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by the browser. Allow popups for this site or sign in with email and password.';
    case 'auth/unauthorized-domain': {
      const host =
        typeof window !== 'undefined' && window.location?.hostname
          ? window.location.hostname
          : 'this domain';
      return `Domain "${host}" must be added to Firebase Console → Authentication → Settings → Authorized domains before using popup sign-in.`;
    }
    case 'auth/network-request-failed':
      return 'Network error communicating with Firebase Authentication.';
    default:
      return msg.replace(/^Firebase:\s*/i, '').replace(/\s*\(auth\/[^)]+\)\.?$/i, '') || 'Authentication error.';
  }
}
