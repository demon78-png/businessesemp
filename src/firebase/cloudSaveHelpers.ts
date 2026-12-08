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
  const totalUnits = Object.values(state.businesses).reduce(
    (sum, b) => sum + (Number.isFinite(b.owned) ? b.owned : 0),
    0
  );
  const safeTotalUnits = Number.isFinite(totalUnits) ? Math.floor(totalUnits) : 0;
  const safePrestige = Number.isFinite(state.prestigePoints) ? Math.floor(state.prestigePoints) : 0;
  return {
    cash: clampBound(state.cash, 1e18),
    netWorth: clampBound(calculateNetWorth(state), 1e18),
    incomePerSec: clampBound(calculateTotalIncomePerSec(state), 1e15),
    totalBusinessesOwned: Math.min(10_000_000, Math.max(0, safeTotalUnits)),
    prestigePoints: Math.min(10_000_000, Math.max(0, safePrestige)),
  };
}

export function computeCloudSyncFingerprint(state: GameState): string {
  const bizSum = Object.values(state.businesses).reduce(
    (sum, b) => sum + b.owned * 13 + b.level * 7 + b.expansionLevel * 5 + Object.keys(b.upgrades).length,
    0
  );
  const upgCount = Object.values(state.upgrades).filter(Boolean).length;
  const mgrCount = Object.values(state.managers).filter(Boolean).length;
  const resCount = Object.values(state.research.unlockedNodes).filter(Boolean).length;
  const achCount = Object.values(state.progression.achievementsClaimed).filter(Boolean).length;
  const objCount =
    Object.values(state.progression.missionsClaimed).filter(Boolean).length +
    Object.values(state.progression.dailyClaimed).filter(Boolean).length +
    Object.values(state.progression.weeklyClaimed).filter(Boolean).length;
  const unlockedMarketsCount = Object.values(state.global.markets).filter((m) => m.unlocked).length;
  const branchTierSum = state.global.branches.reduce((sum, br) => sum + br.tier, 0);
  const investmentSum = Object.values(state.finance.investments).reduce(
    (sum, pos) => sum + Math.round(pos.units * 100),
    0
  );

  const maTargetsCount = state.competitors.playerAcquiredTargets?.length ?? 0;
  const maRivalsCount = state.competitors.acquiredRivalIds?.length ?? 0;
  const masteryCount = state.progression.claimedMasteryTiers?.length ?? 0;

  return [
    Math.round(state.cash * 100),
    Math.round(state.lifetimeEarnings * 100),
    Math.round(state.finance.bankBalance * 100),
    state.finance.loans.length,
    investmentSum,
    state.totalClicks,
    state.prestigePoints,
    state.prestigeCount,
    bizSum,
    upgCount,
    mgrCount,
    resCount,
    achCount,
    objCount,
    state.hr.employees.length,
    state.hr.policy,
    unlockedMarketsCount,
    state.global.branches.length,
    branchTierSum,
    state.competitors.difficulty,
    maTargetsCount,
    maRivalsCount,
    masteryCount,
    state.settings.particlesEnabled ? 1 : 0,
    state.settings.soundEnabled ? 1 : 0,
  ].join(':');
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
  nowMs: number = Date.now()
): CloudSaveSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.ownerId !== 'string' || obj.ownerId.length === 0) return null;
  if (typeof obj.revision !== 'number' || !Number.isFinite(obj.revision) || obj.revision < 1) {
    return null;
  }
  if (!obj.state || typeof obj.state !== 'object') return null;

  const state = sanitizeState(obj.state, nowMs);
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
