import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AllianceChatMessage,
  AllianceDetails,
  AllianceDirectoryItem,
  AuditLogEntry,
  CapitalTradeRecord,
  CooperativeContract,
  EmpireSyncSnapshot,
  FriendRecord,
  LeaderboardEntry,
  LeagueId,
  LeagueTierDefinition,
  MultiplayerAuthResponse,
  MultiplayerEventView,
  MultiplayerProfilePublic,
  MultiplayerSyncResponse,
  MultiplayerWorkspacePayload,
  WalletAdjustmentReceipt,
} from '../types/multiplayer.ts';

export const LEAGUE_TIERS: readonly LeagueTierDefinition[] = [
  {
    id: 'bronze',
    name: 'Bronze Syndicate',
    minNetWorth: 0,
    badgeColor: 'amber',
    seasonRewardCash: 500,
  },
  {
    id: 'silver',
    name: 'Silver Exchange',
    minNetWorth: 25_000,
    badgeColor: 'slate',
    seasonRewardCash: 5_000,
  },
  {
    id: 'gold',
    name: 'Gold Chamber',
    minNetWorth: 250_000,
    badgeColor: 'gold',
    seasonRewardCash: 35_000,
  },
  {
    id: 'platinum',
    name: 'Platinum Consortium',
    minNetWorth: 5_000_000,
    badgeColor: 'cyan',
    seasonRewardCash: 250_000,
  },
  {
    id: 'diamond',
    name: 'Apex Diamond Circle',
    minNetWorth: 100_000_000,
    badgeColor: 'emerald',
    seasonRewardCash: 2_500_000,
  },
];

export function computeLeagueForNetWorth(netWorth: number): LeagueId {
  let matched: LeagueId = 'bronze';
  for (const tier of LEAGUE_TIERS) {
    if (netWorth >= tier.minNetWorth) {
      matched = tier.id;
    }
  }
  return matched;
}

interface StoredUser {
  userId: string;
  username: string;
  usernameLower: string;
  companyName: string;
  passwordSalt: string;
  passwordHash: string;
  verifiedCash: number;
  verifiedBankBalance: number;
  verifiedNetWorth: number;
  verifiedIncomePerSec: number;
  verifiedRunEarnings: number;
  verifiedLifetimeEarnings: number;
  verifiedTotalClicks: number;
  verifiedBusinessesOwned: number;
  prestigePoints: number;
  rankXp: number;
  verifiedPlayTimeSeconds: number;
  allianceId: string | null;
  revision: number;
  lastSyncAt: number;
  lastActiveAt: number;
  createdAt: number;
}

interface StoredFriendship {
  id: string;
  fromUserId: string;
  toUserId: string;
  status: 'pending' | 'accepted';
  createdAt: number;
}

interface StoredContract {
  id: string;
  title: string;
  description: string;
  targetAmount: number;
  progressAmount: number;
  rewardCashGrant: number;
  claimedByUserIds: string[];
}

interface StoredAlliance {
  id: string;
  name: string;
  tag: string;
  description: string;
  leaderUserId: string;
  treasuryBalance: number;
  totalContributed: number;
  memberIds: string[];
  chat: AllianceChatMessage[];
  contracts: StoredContract[];
  createdAt: number;
}

interface StoredEventProgress {
  cycleKey: string;
  globalProgress: number;
  contributionsByUserId: Record<string, number>;
  claimedByUserIds: string[];
}

interface StoredDatabase {
  version: 1;
  users: Record<string, StoredUser>;
  friendships: StoredFriendship[];
  alliances: Record<string, StoredAlliance>;
  eventProgress: Record<string, StoredEventProgress>;
  trades: CapitalTradeRecord[];
  auditLogsByUserId: Record<string, AuditLogEntry[]>;
  pendingWalletGrantsByUserId: Record<string, { cashDelta: number; rpDelta: number; reasons: string[] }>;
}

export class StoreError extends Error {
  status: number;
  code: string;
  details?: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface EventTemplate {
  id: string;
  title: string;
  subtitle: string;
  metricLabel: string;
  durationMs: number;
  targetTotal: number;
  minPersonalTarget: number;
  rewardCash: number;
  rewardRp: number;
}

const EVENT_TEMPLATES: readonly EventTemplate[] = [
  {
    id: 'evt_liquidity_sprint',
    title: 'Global Liquidity Sprint',
    subtitle: 'Pool capital reserves across worldwide players to unlock emergency infrastructure grants.',
    metricLabel: 'Capital Pooled',
    durationMs: 48 * 3600 * 1000,
    targetTotal: 1_000,
    minPersonalTarget: 50,
    rewardCash: 2_500,
    rewardRp: 20,
  },
  {
    id: 'evt_clean_grid_summit',
    title: 'Clean Energy & AI Summit',
    subtitle: 'Time-limited global fund accelerating next-gen automated factories and sovereign grids.',
    metricLabel: 'Summit Funding',
    durationMs: 7 * 24 * 3600 * 1000,
    targetTotal: 25_000,
    minPersonalTarget: 250,
    rewardCash: 15_000,
    rewardRp: 65,
  },
];

const MAX_ALLIANCE_MEMBERS = 25;
const MAX_CHAT_HISTORY = 50;
const MAX_AUDIT_ENTRIES = 40;
const TOKEN_TTL_MS = 7 * 24 * 3600 * 1000;

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maxLen);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function hashPassword(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 64).toString('hex');
}

function verifyPasswordHash(password: string, saltHex: string, expectedHashHex: string): boolean {
  const actualBuf = Buffer.from(hashPassword(password, saltHex), 'hex');
  const expectedBuf = Buffer.from(expectedHashHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export class MultiplayerStore {
  private dbPath: string | null;
  private signingSecret: string;
  private db: StoredDatabase;
  private onlineConnections = new Map<string, number>();

  constructor(options?: { dbPath?: string | null; signingSecret?: string }) {
    this.dbPath = options?.dbPath === undefined
      ? path.resolve(process.cwd(), '.data', 'multiplayer-db.json')
      : options.dbPath;

    const envSecret = process.env.MULTIPLAYER_SESSION_SECRET?.trim();
    this.signingSecret =
      options?.signingSecret ??
      (envSecret && envSecret.length >= 16
        ? envSecret
        : crypto.randomBytes(32).toString('hex'));

    this.db = this.loadFromDisk();
  }

  private createEmptyDb(): StoredDatabase {
    return {
      version: 1,
      users: {},
      friendships: [],
      alliances: {},
      eventProgress: {},
      trades: [],
      auditLogsByUserId: {},
      pendingWalletGrantsByUserId: {},
    };
  }

  private loadFromDisk(): StoredDatabase {
    if (!this.dbPath) return this.createEmptyDb();
    try {
      if (!fs.existsSync(this.dbPath)) {
        return this.createEmptyDb();
      }
      const raw = fs.readFileSync(this.dbPath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoredDatabase>;
      if (!parsed || parsed.version !== 1 || typeof parsed.users !== 'object') {
        return this.createEmptyDb();
      }
      return {
        version: 1,
        users: parsed.users ?? {},
        friendships: Array.isArray(parsed.friendships) ? parsed.friendships : [],
        alliances: parsed.alliances ?? {},
        eventProgress: parsed.eventProgress ?? {},
        trades: Array.isArray(parsed.trades) ? parsed.trades : [],
        auditLogsByUserId: parsed.auditLogsByUserId ?? {},
        pendingWalletGrantsByUserId: parsed.pendingWalletGrantsByUserId ?? {},
      };
    } catch {
      return this.createEmptyDb();
    }
  }

  private saveToDisk(): void {
    if (!this.dbPath) return;
    const dir = path.dirname(this.dbPath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${this.dbPath}.tmp.${process.pid}.${Date.now()}`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.db, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.dbPath);
  }

  private appendAudit(
    userId: string,
    action: string,
    outcome: 'accepted' | 'rejected',
    detail: string,
    nowMs: number
  ): void {
    const existing = this.db.auditLogsByUserId[userId] ?? [];
    const entry: AuditLogEntry = {
      id: `aud_${nowMs}_${crypto.randomBytes(4).toString('hex')}`,
      action,
      outcome,
      detail,
      timestamp: nowMs,
    };
    this.db.auditLogsByUserId[userId] = [entry, ...existing].slice(0, MAX_AUDIT_ENTRIES);
  }

  signToken(userId: string, nowMs: number = Date.now()): string {
    const payload = {
      sub: userId,
      iat: nowMs,
      exp: nowMs + TOKEN_TTL_MS,
      jti: crypto.randomBytes(8).toString('hex'),
    };
    const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto
      .createHmac('sha256', this.signingSecret)
      .update(payloadB64)
      .digest('base64url');
    return `${payloadB64}.${sig}`;
  }

  verifyToken(token: string, nowMs: number = Date.now()): string | null {
    if (!token || typeof token !== 'string') return null;
    const dotIdx = token.indexOf('.');
    if (dotIdx <= 0 || dotIdx === token.length - 1) return null;
    const payloadB64 = token.slice(0, dotIdx);
    const sigB64 = token.slice(dotIdx + 1);
    const expectedSig = crypto
      .createHmac('sha256', this.signingSecret)
      .update(payloadB64)
      .digest('base64url');

    const sigBuf = Buffer.from(sigB64, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expectedBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

    try {
      const decoded = JSON.parse(
        Buffer.from(payloadB64, 'base64url').toString('utf8')
      ) as { sub?: string; exp?: number };
      if (!decoded.sub || typeof decoded.exp !== 'number' || decoded.exp < nowMs) {
        return null;
      }
      if (!this.db.users[decoded.sub]) return null;
      return decoded.sub;
    } catch {
      return null;
    }
  }

  setUserConnectionState(userId: string, connected: boolean): void {
    const prev = this.onlineConnections.get(userId) ?? 0;
    const next = connected ? prev + 1 : Math.max(0, prev - 1);
    if (next <= 0) {
      this.onlineConnections.delete(userId);
    } else {
      this.onlineConnections.set(userId, next);
    }
  }

  getOnlineUserIds(): string[] {
    return Array.from(this.onlineConnections.keys());
  }

  private isUserOnline(userId: string): boolean {
    return (this.onlineConnections.get(userId) ?? 0) > 0;
  }

  private toPublicProfile(user: StoredUser): MultiplayerProfilePublic {
    const alliance = user.allianceId ? this.db.alliances[user.allianceId] : undefined;
    return {
      userId: user.userId,
      username: user.username,
      companyName: user.companyName,
      league: computeLeagueForNetWorth(user.verifiedNetWorth),
      verifiedCash: user.verifiedCash,
      verifiedNetWorth: user.verifiedNetWorth,
      verifiedIncomePerSec: user.verifiedIncomePerSec,
      verifiedBusinessesOwned: user.verifiedBusinessesOwned,
      prestigePoints: user.prestigePoints,
      rankXp: user.rankXp,
      allianceId: alliance ? alliance.id : null,
      allianceTag: alliance ? alliance.tag : null,
      revision: user.revision,
      online: this.isUserOnline(user.userId),
      lastActiveAt: user.lastActiveAt,
      createdAt: user.createdAt,
    };
  }

  private buildInitialAllianceContracts(): StoredContract[] {
    return [
      {
        id: 'ctr_logistics_pact',
        title: 'Regional Logistics Pact',
        description: 'Pool alliance capital to subsidize cross-border supply routes.',
        targetAmount: 1_500,
        progressAmount: 0,
        rewardCashGrant: 1_250,
        claimedByUserIds: [],
      },
      {
        id: 'ctr_green_grid',
        title: 'Cooperative Power Grid',
        description: 'Jointly finance automated microgrids for every member conglomerate.',
        targetAmount: 15_000,
        progressAmount: 0,
        rewardCashGrant: 8_500,
        claimedByUserIds: [],
      },
      {
        id: 'ctr_sovereign_fund',
        title: 'Global Sovereign Syndicate',
        description: 'Establish an institutional alliance reserve for mega-scale expansions.',
        targetAmount: 150_000,
        progressAmount: 0,
        rewardCashGrant: 75_000,
        claimedByUserIds: [],
      },
    ];
  }

  private getEventWindow(template: EventTemplate, nowMs: number) {
    const cycleIdx = Math.floor(nowMs / template.durationMs);
    const startsAt = cycleIdx * template.durationMs;
    const endsAt = startsAt + template.durationMs;
    const cycleKey = `${template.id}_${cycleIdx}`;
    return { cycleKey, startsAt, endsAt };
  }

  private ensureEventProgress(template: EventTemplate, nowMs: number): StoredEventProgress {
    const { cycleKey } = this.getEventWindow(template, nowMs);
    const existing = this.db.eventProgress[template.id];
    if (existing && existing.cycleKey === cycleKey) {
      return existing;
    }
    const fresh: StoredEventProgress = {
      cycleKey,
      globalProgress: 0,
      contributionsByUserId: {},
      claimedByUserIds: [],
    };
    this.db.eventProgress[template.id] = fresh;
    return fresh;
  }

  private validateSnapshotPayload(
    rawSnapshot: unknown
  ): { ok: true; snapshot: EmpireSyncSnapshot } | { ok: false; reason: string } {
    if (!rawSnapshot || typeof rawSnapshot !== 'object') {
      return { ok: false, reason: 'Missing empire state payload.' };
    }
    const s = rawSnapshot as Record<string, unknown>;
    const numFields: (keyof EmpireSyncSnapshot)[] = [
      'cash',
      'bankBalance',
      'netWorth',
      'incomePerSec',
      'runEarnings',
      'lifetimeEarnings',
      'totalClicks',
      'businessesOwnedCount',
      'prestigePoints',
      'rankXp',
      'playTimeSeconds',
    ];
    const parsed = {} as Record<keyof EmpireSyncSnapshot, number>;
    for (const field of numFields) {
      const val = s[field];
      if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) {
        return { ok: false, reason: `Invalid non-negative numeric value for ${field}.` };
      }
      parsed[field] = val;
    }

    if (parsed.cash > parsed.netWorth + 500_000 && parsed.cash > parsed.bankBalance + 500_000 && parsed.netWorth < parsed.cash * 0.25) {
      return {
        ok: false,
        reason: 'Submitted cash diverges implausibly from net worth and liabilities.',
      };
    }

    return {
      ok: true,
      snapshot: {
        cash: round2(parsed.cash),
        bankBalance: round2(parsed.bankBalance),
        netWorth: round2(parsed.netWorth),
        incomePerSec: round2(parsed.incomePerSec),
        runEarnings: round2(parsed.runEarnings),
        lifetimeEarnings: round2(parsed.lifetimeEarnings),
        totalClicks: Math.floor(parsed.totalClicks),
        businessesOwnedCount: Math.floor(parsed.businessesOwnedCount),
        prestigePoints: Math.floor(parsed.prestigePoints),
        rankXp: Math.floor(parsed.rankXp),
        playTimeSeconds: round2(parsed.playTimeSeconds),
      },
    };
  }

  register(
    input: {
      username: string;
      password: string;
      companyName?: string;
      initialSnapshot?: EmpireSyncSnapshot;
    },
    nowMs: number = Date.now()
  ): MultiplayerAuthResponse {
    const username = sanitizeText(input.username, 24);
    const password = typeof input.password === 'string' ? input.password : '';
    const companyName = sanitizeText(input.companyName, 36) || `${username} Holdings`;

    if (!/^[a-zA-Z0-9_-]{3,24}$/.test(username)) {
      throw new StoreError(
        400,
        'INVALID_USERNAME',
        'Username must be 3–24 characters using letters, numbers, underscores, or hyphens.'
      );
    }
    if (password.length < 6 || password.length > 128) {
      throw new StoreError(
        400,
        'INVALID_PASSWORD',
        'Password must be between 6 and 128 characters.'
      );
    }

    const usernameLower = username.toLowerCase();
    for (const existing of Object.values(this.db.users)) {
      if (existing.usernameLower === usernameLower) {
        throw new StoreError(409, 'USERNAME_TAKEN', 'That username is already registered.');
      }
    }

    let snap: EmpireSyncSnapshot = {
      cash: 0,
      bankBalance: 0,
      netWorth: 0,
      incomePerSec: 0,
      runEarnings: 0,
      lifetimeEarnings: 0,
      totalClicks: 0,
      businessesOwnedCount: 0,
      prestigePoints: 0,
      rankXp: 0,
      playTimeSeconds: 0,
    };

    if (input.initialSnapshot) {
      const checked = this.validateSnapshotPayload(input.initialSnapshot);
      if (!checked.ok) {
        throw new StoreError(422, 'INVALID_INITIAL_SNAPSHOT', checked.reason);
      }
      snap = checked.snapshot;
    }

    const userId = `usr_${crypto.randomBytes(6).toString('hex')}`;
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPassword(password, salt);

    const newUser: StoredUser = {
      userId,
      username,
      usernameLower,
      companyName,
      passwordSalt: salt,
      passwordHash: hash,
      verifiedCash: snap.cash,
      verifiedBankBalance: snap.bankBalance,
      verifiedNetWorth: snap.netWorth,
      verifiedIncomePerSec: snap.incomePerSec,
      verifiedRunEarnings: snap.runEarnings,
      verifiedLifetimeEarnings: snap.lifetimeEarnings,
      verifiedTotalClicks: snap.totalClicks,
      verifiedBusinessesOwned: snap.businessesOwnedCount,
      prestigePoints: snap.prestigePoints,
      rankXp: snap.rankXp,
      verifiedPlayTimeSeconds: snap.playTimeSeconds,
      allianceId: null,
      revision: 1,
      lastSyncAt: nowMs,
      lastActiveAt: nowMs,
      createdAt: nowMs,
    };

    this.db.users[userId] = newUser;
    this.appendAudit(
      userId,
      'account.register',
      'accepted',
      `Registered multiplayer account "${username}" with revision 1.`,
      nowMs
    );
    this.saveToDisk();

    return {
      token: this.signToken(userId, nowMs),
      workspace: this.getWorkspace(userId, nowMs),
    };
  }

  login(
    input: { username: string; password: string },
    nowMs: number = Date.now()
  ): MultiplayerAuthResponse {
    const username = sanitizeText(input.username, 24).toLowerCase();
    const password = typeof input.password === 'string' ? input.password : '';

    const user = Object.values(this.db.users).find((u) => u.usernameLower === username);
    if (!user || !verifyPasswordHash(password, user.passwordSalt, user.passwordHash)) {
      throw new StoreError(401, 'INVALID_CREDENTIALS', 'Invalid username or password.');
    }

    user.lastActiveAt = nowMs;
    this.appendAudit(user.userId, 'account.login', 'accepted', 'Signed in cleanly.', nowMs);
    this.saveToDisk();

    return {
      token: this.signToken(user.userId, nowMs),
      workspace: this.getWorkspace(user.userId, nowMs),
    };
  }

  updateProfile(
    userId: string,
    input: { companyName: string },
    nowMs: number = Date.now()
  ): MultiplayerWorkspacePayload {
    const user = this.requireUser(userId);
    const companyName = sanitizeText(input.companyName, 36);
    if (companyName.length < 2) {
      throw new StoreError(400, 'INVALID_COMPANY_NAME', 'Company name must be at least 2 characters.');
    }
    user.companyName = companyName;
    user.lastActiveAt = nowMs;
    this.appendAudit(
      userId,
      'profile.update',
      'accepted',
      `Updated corporation name to "${companyName}".`,
      nowMs
    );
    this.saveToDisk();
    return this.getWorkspace(userId, nowMs);
  }

  syncEmpireState(
    userId: string,
    input: { expectedRevision: number; snapshot: EmpireSyncSnapshot },
    nowMs: number = Date.now()
  ): MultiplayerSyncResponse {
    const user = this.requireUser(userId);
    const expectedRevision = Math.floor(Number(input.expectedRevision));

    // Conflict-safe optimistic concurrency lock
    if (!Number.isFinite(expectedRevision) || expectedRevision !== user.revision) {
      this.appendAudit(
        userId,
        'sync.empire',
        'rejected',
        `Conflict: expected revision ${expectedRevision}, server is at ${user.revision}.`,
        nowMs
      );
      this.saveToDisk();
      throw new StoreError(
        409,
        'REVISION_CONFLICT',
        `Save revision mismatch (expected ${expectedRevision}, server has ${user.revision}). Refresh before syncing.`,
        { currentRevision: user.revision }
      );
    }

    const validated = this.validateSnapshotPayload(input.snapshot);
    if (!validated.ok) {
      this.appendAudit(userId, 'sync.empire', 'rejected', validated.reason, nowMs);
      this.saveToDisk();
      throw new StoreError(422, 'ANTI_CHEAT_REJECTED', validated.reason);
    }
    const snap = validated.snapshot;

    // Anti-cheat monotonic & plausibility checks after baseline
    if (snap.playTimeSeconds + 1 < user.verifiedPlayTimeSeconds) {
      const reason = 'Anti-cheat check: cumulative playTimeSeconds cannot move backwards.';
      this.appendAudit(userId, 'sync.empire', 'rejected', reason, nowMs);
      this.saveToDisk();
      throw new StoreError(422, 'ANTI_CHEAT_REJECTED', reason);
    }
    if (snap.prestigePoints < user.prestigePoints) {
      const reason = 'Anti-cheat check: prestige points cannot decrease.';
      this.appendAudit(userId, 'sync.empire', 'rejected', reason, nowMs);
      this.saveToDisk();
      throw new StoreError(422, 'ANTI_CHEAT_REJECTED', reason);
    }

    const elapsedSec = Math.max(1, (nowMs - user.lastSyncAt) / 1000);
    const maxPlausibleGrowth = Math.max(
      250_000,
      Math.max(user.verifiedIncomePerSec, snap.incomePerSec) * elapsedSec * 12 +
        user.verifiedNetWorth * 0.8 +
        50_000
    );
    const netWorthDelta = snap.netWorth - user.verifiedNetWorth;
    if (netWorthDelta > maxPlausibleGrowth) {
      const reason = `Anti-cheat check: net worth jump (+$${round2(netWorthDelta).toLocaleString()}) exceeds plausible server bound ($${round2(maxPlausibleGrowth).toLocaleString()}) for ${elapsedSec.toFixed(0)}s elapsed.`;
      this.appendAudit(userId, 'sync.empire', 'rejected', reason, nowMs);
      this.saveToDisk();
      throw new StoreError(422, 'ANTI_CHEAT_REJECTED', reason);
    }

    user.verifiedCash = snap.cash;
    user.verifiedBankBalance = snap.bankBalance;
    user.verifiedNetWorth = snap.netWorth;
    user.verifiedIncomePerSec = snap.incomePerSec;
    user.verifiedRunEarnings = snap.runEarnings;
    user.verifiedLifetimeEarnings = snap.lifetimeEarnings;
    user.verifiedTotalClicks = snap.totalClicks;
    user.verifiedBusinessesOwned = snap.businessesOwnedCount;
    user.prestigePoints = snap.prestigePoints;
    user.rankXp = snap.rankXp;
    user.verifiedPlayTimeSeconds = snap.playTimeSeconds;
    user.revision += 1;
    user.lastSyncAt = nowMs;
    user.lastActiveAt = nowMs;

    this.appendAudit(
      userId,
      'sync.empire',
      'accepted',
      `Verified sync r${user.revision}: Net worth $${user.verifiedNetWorth.toLocaleString()} (${computeLeagueForNetWorth(user.verifiedNetWorth)}).`,
      nowMs
    );
    this.saveToDisk();

    return {
      ok: true,
      revision: user.revision,
      league: computeLeagueForNetWorth(user.verifiedNetWorth),
      workspace: this.getWorkspace(userId, nowMs),
    };
  }

  requestFriend(
    userId: string,
    targetUsername: string,
    nowMs: number = Date.now()
  ): MultiplayerWorkspacePayload {
    const user = this.requireUser(userId);
    const cleaned = sanitizeText(targetUsername, 24).toLowerCase();
    if (!cleaned) {
      throw new StoreError(400, 'INVALID_USERNAME', 'Enter a player username.');
    }
    const target = Object.values(this.db.users).find((u) => u.usernameLower === cleaned);
    if (!target) {
      throw new StoreError(404, 'USER_NOT_FOUND', `No player found with username "${targetUsername}".`);
    }
    if (target.userId === user.userId) {
      throw new StoreError(400, 'SELF_INVITE', 'You cannot add yourself as a friend.');
    }

    const existing = this.db.friendships.find(
      (f) =>
        (f.fromUserId === userId && f.toUserId === target.userId) ||
        (f.fromUserId === target.userId && f.toUserId === userId)
    );
    if (existing) {
      throw new StoreError(
        409,
        'FRIENDSHIP_EXISTS',
        existing.status === 'accepted'
          ? 'Already connected as friends.'
          : 'A friend invitation is already pending between these accounts.'
      );
    }

    this.db.friendships.push({
      id: `fr_${nowMs}_${crypto.randomBytes(4).toString('hex')}`,
      fromUserId: userId,
      toUserId: target.userId,
      status: 'pending',
      createdAt: nowMs,
    });
    this.appendAudit(
      userId,
      'friends.request',
      'accepted',
      `Sent friend invitation to ${target.username}.`,
      nowMs
    );
    this.saveToDisk();
    return this.getWorkspace(userId, nowMs);
  }

  respondFriendRequest(
    userId: string,
    requestId: string,
    accept: boolean,
    nowMs: number = Date.now()
  ): MultiplayerWorkspacePayload {
    this.requireUser(userId);
    const idx = this.db.friendships.findIndex((f) => f.id === requestId);
    if (idx === -1) {
      throw new StoreError(404, 'REQUEST_NOT_FOUND', 'Friend invitation not found.');
    }
    const req = this.db.friendships[idx];
    if (req.toUserId !== userId || req.status !== 'pending') {
      throw new StoreError(403, 'FORBIDDEN', 'Only the recipient can respond to a pending invitation.');
    }

    const senderName = this.db.users[req.fromUserId]?.username ?? 'player';
    if (accept) {
      req.status = 'accepted';
      this.appendAudit(userId, 'friends.accept', 'accepted', `Accepted ${senderName}.`, nowMs);
    } else {
      this.db.friendships.splice(idx, 1);
      this.appendAudit(userId, 'friends.decline', 'accepted', `Declined ${senderName}.`, nowMs);
    }
    this.saveToDisk();
    return this.getWorkspace(userId, nowMs);
  }

  removeFriend(
    userId: string,
    peerUserId: string,
    nowMs: number = Date.now()
  ): MultiplayerWorkspacePayload {
    this.requireUser(userId);
    const before = this.db.friendships.length;
    this.db.friendships = this.db.friendships.filter(
      (f) =>
        !(
          (f.fromUserId === userId && f.toUserId === peerUserId) ||
          (f.fromUserId === peerUserId && f.toUserId === userId)
        )
    );
    if (this.db.friendships.length !== before) {
      this.appendAudit(userId, 'friends.remove', 'accepted', 'Removed friend connection.', nowMs);
      this.saveToDisk();
    }
    return this.getWorkspace(userId, nowMs);
  }

  createAlliance(
    userId: string,
    input: { name: string; tag: string; description?: string },
    nowMs: number = Date.now()
  ): MultiplayerWorkspacePayload {
    const user = this.requireUser(userId);
    if (user.allianceId && this.db.alliances[user.allianceId]) {
      throw new StoreError(409, 'ALREADY_IN_ALLIANCE', 'Leave your current alliance first.');
    }

    const name = sanitizeText(input.name, 32);
    const tag = sanitizeText(input.tag, 5).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const description =
      sanitizeText(input.description, 140) ||
      'Cooperative syndicate pooling capital for shared contracts and regional scale.';

    if (name.length < 3) {
      throw new StoreError(400, 'INVALID_NAME', 'Alliance name must be at least 3 characters.');
    }
    if (tag.length < 2 || tag.length > 5) {
      throw new StoreError(400, 'INVALID_TAG', 'Alliance tag must be 2–5 uppercase letters or numbers.');
    }

    for (const existing of Object.values(this.db.alliances)) {
      if (existing.name.toLowerCase() === name.toLowerCase()) {
        throw new StoreError(409, 'ALLIANCE_NAME_TAKEN', 'An alliance with that name already exists.');
      }
      if (existing.tag === tag) {
        throw new StoreError(409, 'ALLIANCE_TAG_TAKEN', 'That alliance tag is already in use.');
      }
    }

    const allianceId = `ally_${crypto.randomBytes(5).toString('hex')}`;
    const alliance: StoredAlliance = {
      id: allianceId,
      name,
      tag,
      description,
      leaderUserId: userId,
      treasuryBalance: 0,
      totalContributed: 0,
      memberIds: [userId],
      chat: [
        {
          id: `msg_${nowMs}_${crypto.randomBytes(3).toString('hex')}`,
          userId,
          username: user.username,
          companyName: user.companyName,
          message: `Founded alliance [${tag}] ${name}.`,
          createdAt: nowMs,
        },
      ],
      contracts: this.buildInitialAllianceContracts(),
      createdAt: nowMs,
    };

    this.db.alliances[allianceId] = alliance;
    user.allianceId = allianceId;
    this.appendAudit(userId, 'alliance.create', 'accepted', `Created [${tag}] ${name}.`, nowMs);
    this.saveToDisk();
    return this.getWorkspace(userId, nowMs);
  }

  joinAlliance(
    userId: string,
    allianceId: string,
    nowMs: number = Date.now()
  ): MultiplayerWorkspacePayload {
    const user = this.requireUser(userId);
    if (user.allianceId && this.db.alliances[user.allianceId]) {
      throw new StoreError(409, 'ALREADY_IN_ALLIANCE', 'Leave your current alliance before joining another.');
    }
    const alliance = this.db.alliances[allianceId];
    if (!alliance) {
      throw new StoreError(404, 'ALLIANCE_NOT_FOUND', 'Alliance not found.');
    }
    if (alliance.memberIds.length >= MAX_ALLIANCE_MEMBERS) {
      throw new StoreError(409, 'ALLIANCE_FULL', 'This alliance has reached maximum capacity.');
    }
    if (!alliance.memberIds.includes(userId)) {
      alliance.memberIds.push(userId);
    }
    user.allianceId = alliance.id;
    alliance.chat = [
      ...alliance.chat,
      {
        id: `msg_${nowMs}_${crypto.randomBytes(3).toString('hex')}`,
        userId,
        username: user.username,
        companyName: user.companyName,
        message: `${user.username} joined the syndicate.`,
        createdAt: nowMs,
      },
    ].slice(-MAX_CHAT_HISTORY);

    this.appendAudit(userId, 'alliance.join', 'accepted', `Joined [${alliance.tag}] ${alliance.name}.`, nowMs);
    this.saveToDisk();
    return this.getWorkspace(userId, nowMs);
  }

  leaveAlliance(userId: string, nowMs: number = Date.now()): MultiplayerWorkspacePayload {
    const user = this.requireUser(userId);
    if (!user.allianceId || !this.db.alliances[user.allianceId]) {
      user.allianceId = null;
      return this.getWorkspace(userId, nowMs);
    }
    const alliance = this.db.alliances[user.allianceId];
    alliance.memberIds = alliance.memberIds.filter((id) => id !== userId);
    user.allianceId = null;

    if (alliance.memberIds.length === 0) {
      delete this.db.alliances[alliance.id];
    } else if (alliance.leaderUserId === userId) {
      alliance.leaderUserId = alliance.memberIds[0];
    }

    this.appendAudit(userId, 'alliance.leave', 'accepted', `Left [${alliance.tag}] ${alliance.name}.`, nowMs);
    this.saveToDisk();
    return this.getWorkspace(userId, nowMs);
  }

  contributeToAlliance(
    userId: string,
    rawAmount: number,
    nowMs: number = Date.now()
  ): WalletAdjustmentReceipt {
    const user = this.requireUser(userId);
    if (!user.allianceId || !this.db.alliances[user.allianceId]) {
      throw new StoreError(400, 'NO_ALLIANCE', 'Join an alliance before contributing.');
    }
    const amount = round2(Number(rawAmount));
    if (!Number.isFinite(amount) || amount < 10) {
      throw new StoreError(400, 'INVALID_AMOUNT', 'Minimum alliance contribution is $10.00.');
    }
    if (user.verifiedCash + 1e-6 < amount) {
      this.appendAudit(
        userId,
        'alliance.contribute',
        'rejected',
        `Rejected $${amount.toLocaleString()} contribution (verified cash $${user.verifiedCash.toLocaleString()}).`,
        nowMs
      );
      this.saveToDisk();
      throw new StoreError(
        422,
        'INSUFFICIENT_VERIFIED_CASH',
        `Verified server cash ($${user.verifiedCash.toLocaleString()}) is below $${amount.toLocaleString()}. Sync first or lower amount.`
      );
    }

    const alliance = this.db.alliances[user.allianceId];
    user.verifiedCash = round2(user.verifiedCash - amount);
    user.verifiedNetWorth = Math.max(0, round2(user.verifiedNetWorth - amount));
    user.revision += 1;
    alliance.treasuryBalance = round2(alliance.treasuryBalance + amount);
    alliance.totalContributed = round2(alliance.totalContributed + amount);

    for (const ctr of alliance.contracts) {
      if (ctr.progressAmount < ctr.targetAmount) {
        ctr.progressAmount = Math.min(ctr.targetAmount, round2(ctr.progressAmount + amount));
      }
    }

    this.appendAudit(
      userId,
      'alliance.contribute',
      'accepted',
      `Contributed $${amount.toLocaleString()} to [${alliance.tag}] treasury.`,
      nowMs
    );
    this.saveToDisk();

    return {
      cashDelta: -amount,
      rpDelta: 0,
      reason: `Contributed $${amount.toLocaleString()} to [${alliance.tag}] Alliance Treasury`,
      workspace: this.getWorkspace(userId, nowMs),
    };
  }

  claimAllianceContract(
    userId: string,
    contractId: string,
    nowMs: number = Date.now()
  ): WalletAdjustmentReceipt {
    const user = this.requireUser(userId);
    if (!user.allianceId || !this.db.alliances[user.allianceId]) {
      throw new StoreError(400, 'NO_ALLIANCE', 'Join an alliance first.');
    }
    const alliance = this.db.alliances[user.allianceId];
    const contract = alliance.contracts.find((c) => c.id === contractId);
    if (!contract) {
      throw new StoreError(404, 'CONTRACT_NOT_FOUND', 'Cooperative contract not found.');
    }
    if (contract.progressAmount < contract.targetAmount) {
      throw new StoreError(409, 'CONTRACT_INCOMPLETE', 'Contract target has not been reached yet.');
    }
    if (contract.claimedByUserIds.includes(userId)) {
      throw new StoreError(409, 'ALREADY_CLAIMED', 'You already claimed this contract payout.');
    }

    contract.claimedByUserIds.push(userId);
    user.verifiedCash = round2(user.verifiedCash + contract.rewardCashGrant);
    user.verifiedNetWorth = round2(user.verifiedNetWorth + contract.rewardCashGrant);
    user.revision += 1;

    this.appendAudit(
      userId,
      'alliance.claim_contract',
      'accepted',
      `Claimed $${contract.rewardCashGrant.toLocaleString()} from "${contract.title}".`,
      nowMs
    );
    this.saveToDisk();

    return {
      cashDelta: contract.rewardCashGrant,
      rpDelta: 0,
      reason: `Alliance contract payout: ${contract.title}`,
      workspace: this.getWorkspace(userId, nowMs),
    };
  }

  postAllianceChat(
    userId: string,
    rawMessage: string,
    nowMs: number = Date.now()
  ): { allianceId: string; entry: AllianceChatMessage; workspace: MultiplayerWorkspacePayload } {
    const user = this.requireUser(userId);
    if (!user.allianceId || !this.db.alliances[user.allianceId]) {
      throw new StoreError(400, 'NO_ALLIANCE', 'Join an alliance before posting chat.');
    }
    const message = sanitizeText(rawMessage, 280);
    if (message.length === 0) {
      throw new StoreError(400, 'EMPTY_MESSAGE', 'Message cannot be empty.');
    }

    const alliance = this.db.alliances[user.allianceId];
    const entry: AllianceChatMessage = {
      id: `msg_${nowMs}_${crypto.randomBytes(4).toString('hex')}`,
      userId,
      username: user.username,
      companyName: user.companyName,
      message,
      createdAt: nowMs,
    };
    alliance.chat = [...alliance.chat, entry].slice(-MAX_CHAT_HISTORY);
    user.lastActiveAt = nowMs;
    this.saveToDisk();

    return {
      allianceId: alliance.id,
      entry,
      workspace: this.getWorkspace(userId, nowMs),
    };
  }

  contributeToEvent(
    userId: string,
    eventId: string,
    rawAmount: number,
    nowMs: number = Date.now()
  ): WalletAdjustmentReceipt {
    const user = this.requireUser(userId);
    const template = EVENT_TEMPLATES.find((e) => e.id === eventId);
    if (!template) {
      throw new StoreError(404, 'EVENT_NOT_FOUND', 'Time-limited event not found.');
    }
    const { startsAt, endsAt } = this.getEventWindow(template, nowMs);
    if (nowMs < startsAt || nowMs > endsAt) {
      throw new StoreError(409, 'EVENT_CLOSED', 'Event window is no longer active.');
    }

    const amount = round2(Number(rawAmount));
    if (!Number.isFinite(amount) || amount < 10) {
      throw new StoreError(400, 'INVALID_AMOUNT', 'Minimum event contribution is $10.00.');
    }
    if (user.verifiedCash + 1e-6 < amount) {
      this.appendAudit(
        userId,
        'event.contribute',
        'rejected',
        `Insufficient verified cash ($${user.verifiedCash.toLocaleString()}) for $${amount.toLocaleString()}.`,
        nowMs
      );
      this.saveToDisk();
      throw new StoreError(
        422,
        'INSUFFICIENT_VERIFIED_CASH',
        `Verified server cash ($${user.verifiedCash.toLocaleString()}) is below $${amount.toLocaleString()}. Sync your empire first.`
      );
    }

    const progress = this.ensureEventProgress(template, nowMs);
    user.verifiedCash = round2(user.verifiedCash - amount);
    user.verifiedNetWorth = Math.max(0, round2(user.verifiedNetWorth - amount));
    user.revision += 1;

    progress.globalProgress = round2(progress.globalProgress + amount);
    progress.contributionsByUserId[userId] = round2(
      (progress.contributionsByUserId[userId] ?? 0) + amount
    );

    this.appendAudit(
      userId,
      'event.contribute',
      'accepted',
      `Contributed $${amount.toLocaleString()} to "${template.title}".`,
      nowMs
    );
    this.saveToDisk();

    return {
      cashDelta: -amount,
      rpDelta: 0,
      reason: `Event contribution: ${template.title}`,
      workspace: this.getWorkspace(userId, nowMs),
    };
  }

  claimEventReward(
    userId: string,
    eventId: string,
    nowMs: number = Date.now()
  ): WalletAdjustmentReceipt {
    const user = this.requireUser(userId);
    const template = EVENT_TEMPLATES.find((e) => e.id === eventId);
    if (!template) {
      throw new StoreError(404, 'EVENT_NOT_FOUND', 'Event not found.');
    }
    const progress = this.ensureEventProgress(template, nowMs);
    const myContrib = progress.contributionsByUserId[userId] ?? 0;

    if (progress.claimedByUserIds.includes(userId)) {
      throw new StoreError(409, 'ALREADY_CLAIMED', 'You already claimed this cycle reward.');
    }
    if (myContrib < template.minPersonalTarget) {
      throw new StoreError(
        409,
        'THRESHOLD_NOT_MET',
        `Contribute at least $${template.minPersonalTarget.toLocaleString()} during this event cycle to qualify.`
      );
    }
    if (progress.globalProgress < template.targetTotal) {
      throw new StoreError(
        409,
        'GLOBAL_TARGET_PENDING',
        `Global community goal ($${template.targetTotal.toLocaleString()}) is not yet complete.`
      );
    }

    progress.claimedByUserIds.push(userId);
    user.verifiedCash = round2(user.verifiedCash + template.rewardCash);
    user.verifiedNetWorth = round2(user.verifiedNetWorth + template.rewardCash);
    user.revision += 1;

    this.appendAudit(
      userId,
      'event.claim',
      'accepted',
      `Claimed $${template.rewardCash.toLocaleString()} + ${template.rewardRp} RP from "${template.title}".`,
      nowMs
    );
    this.saveToDisk();

    return {
      cashDelta: template.rewardCash,
      rpDelta: template.rewardRp,
      reason: `Event reward claimed: ${template.title}`,
      workspace: this.getWorkspace(userId, nowMs),
    };
  }

  createCapitalTrade(
    userId: string,
    input: { targetUsername: string; amount: number; note?: string },
    nowMs: number = Date.now()
  ): MultiplayerWorkspacePayload {
    const sender = this.requireUser(userId);
    const targetName = sanitizeText(input.targetUsername, 24).toLowerCase();
    const target = Object.values(this.db.users).find((u) => u.usernameLower === targetName);
    if (!target) {
      throw new StoreError(404, 'USER_NOT_FOUND', `Player "${input.targetUsername}" not found.`);
    }
    if (target.userId === sender.userId) {
      throw new StoreError(400, 'SELF_TRADE', 'Cannot send a capital grant to yourself.');
    }
    const amount = round2(Number(input.amount));
    if (!Number.isFinite(amount) || amount < 10 || amount > 500_000_000) {
      throw new StoreError(400, 'INVALID_AMOUNT', 'Capital transfer must be between $10 and $500M.');
    }
    if (sender.verifiedCash + 1e-6 < amount) {
      this.appendAudit(
        userId,
        'trade.propose',
        'rejected',
        `Rejected $${amount.toLocaleString()} trade proposal (verified cash $${sender.verifiedCash.toLocaleString()}).`,
        nowMs
      );
      this.saveToDisk();
      throw new StoreError(
        422,
        'INSUFFICIENT_VERIFIED_CASH',
        `Verified cash ($${sender.verifiedCash.toLocaleString()}) is insufficient for $${amount.toLocaleString()}. Sync first.`
      );
    }

    const note = sanitizeText(input.note, 80) || 'Syndicate capital transfer';
    const trade: CapitalTradeRecord = {
      id: `trd_${nowMs}_${crypto.randomBytes(4).toString('hex')}`,
      fromUserId: sender.userId,
      fromUsername: sender.username,
      toUserId: target.userId,
      toUsername: target.username,
      amount,
      note,
      status: 'pending',
      createdAt: nowMs,
      resolvedAt: null,
    };
    this.db.trades = [trade, ...this.db.trades].slice(0, 100);
    this.appendAudit(
      userId,
      'trade.propose',
      'accepted',
      `Proposed $${amount.toLocaleString()} capital grant to ${target.username}.`,
      nowMs
    );
    this.saveToDisk();
    return this.getWorkspace(userId, nowMs);
  }

  respondCapitalTrade(
    userId: string,
    tradeId: string,
    action: 'accept' | 'decline' | 'cancel',
    nowMs: number = Date.now()
  ): { receipt: WalletAdjustmentReceipt; counterpartyUserId: string } {
    const actor = this.requireUser(userId);
    const trade = this.db.trades.find((t) => t.id === tradeId);
    if (!trade) {
      throw new StoreError(404, 'TRADE_NOT_FOUND', 'Capital transfer offer not found.');
    }
    if (trade.status !== 'pending') {
      throw new StoreError(409, 'TRADE_CLOSED', 'This transfer offer was already resolved.');
    }

    if (action === 'cancel') {
      if (trade.fromUserId !== userId) {
        throw new StoreError(403, 'FORBIDDEN', 'Only the sender can cancel this offer.');
      }
      trade.status = 'cancelled';
      trade.resolvedAt = nowMs;
      this.saveToDisk();
      return {
        counterpartyUserId: trade.toUserId,
        receipt: {
          cashDelta: 0,
          rpDelta: 0,
          reason: `Cancelled transfer offer to ${trade.toUsername}`,
          workspace: this.getWorkspace(userId, nowMs),
        },
      };
    }

    if (trade.toUserId !== userId) {
      throw new StoreError(403, 'FORBIDDEN', 'Only the recipient can accept or decline this transfer.');
    }

    if (action === 'decline') {
      trade.status = 'declined';
      trade.resolvedAt = nowMs;
      this.appendAudit(userId, 'trade.decline', 'accepted', `Declined $${trade.amount.toLocaleString()} from ${trade.fromUsername}.`, nowMs);
      this.saveToDisk();
      return {
        counterpartyUserId: trade.fromUserId,
        receipt: {
          cashDelta: 0,
          rpDelta: 0,
          reason: `Declined capital offer from ${trade.fromUsername}`,
          workspace: this.getWorkspace(userId, nowMs),
        },
      };
    }

    const sender = this.db.users[trade.fromUserId];
    if (!sender || sender.verifiedCash + 1e-6 < trade.amount) {
      trade.status = 'declined';
      trade.resolvedAt = nowMs;
      this.appendAudit(userId, 'trade.accept', 'rejected', `Sender lacked verified cash ($${trade.amount.toLocaleString()}).`, nowMs);
      this.saveToDisk();
      throw new StoreError(422, 'SENDER_INSUFFICIENT_FUNDS', 'Sender no longer has enough verified cash.');
    }

    sender.verifiedCash = round2(sender.verifiedCash - trade.amount);
    sender.verifiedNetWorth = Math.max(0, round2(sender.verifiedNetWorth - trade.amount));
    sender.revision += 1;

    // Queue negative delta notification for sender on next poll/WS claim
    const senderPending = this.db.pendingWalletGrantsByUserId[sender.userId] ?? {
      cashDelta: 0,
      rpDelta: 0,
      reasons: [],
    };
    senderPending.cashDelta = round2(senderPending.cashDelta - trade.amount);
    senderPending.reasons.push(`Sent $${trade.amount.toLocaleString()} to ${actor.username}`);
    this.db.pendingWalletGrantsByUserId[sender.userId] = senderPending;

    actor.verifiedCash = round2(actor.verifiedCash + trade.amount);
    actor.verifiedNetWorth = round2(actor.verifiedNetWorth + trade.amount);
    actor.revision += 1;

    trade.status = 'accepted';
    trade.resolvedAt = nowMs;

    this.appendAudit(
      userId,
      'trade.accept',
      'accepted',
      `Accepted $${trade.amount.toLocaleString()} from ${sender.username}.`,
      nowMs
    );
    this.appendAudit(
      sender.userId,
      'trade.settled',
      'accepted',
      `Transferred $${trade.amount.toLocaleString()} to ${actor.username}.`,
      nowMs
    );
    this.saveToDisk();

    return {
      counterpartyUserId: sender.userId,
      receipt: {
        cashDelta: trade.amount,
        rpDelta: 0,
        reason: `Received $${trade.amount.toLocaleString()} from ${sender.username}`,
        workspace: this.getWorkspace(userId, nowMs),
      },
    };
  }

  consumePendingWalletDelta(userId: string): { cashDelta: number; rpDelta: number; reasons: string[] } {
    const pending = this.db.pendingWalletGrantsByUserId[userId];
    if (!pending) return { cashDelta: 0, rpDelta: 0, reasons: [] };
    delete this.db.pendingWalletGrantsByUserId[userId];
    this.saveToDisk();
    return pending;
  }

  exportAccountData(userId: string, nowMs: number = Date.now()) {
    const user = this.requireUser(userId);
    return {
      exportedAt: new Date(nowMs).toISOString(),
      account: this.toPublicProfile(user),
      verifiedMetrics: {
        cash: user.verifiedCash,
        bankBalance: user.verifiedBankBalance,
        netWorth: user.verifiedNetWorth,
        incomePerSec: user.verifiedIncomePerSec,
        runEarnings: user.verifiedRunEarnings,
        lifetimeEarnings: user.verifiedLifetimeEarnings,
        totalClicks: user.verifiedTotalClicks,
        businessesOwned: user.verifiedBusinessesOwned,
        prestigePoints: user.prestigePoints,
        rankXp: user.rankXp,
        playTimeSeconds: user.verifiedPlayTimeSeconds,
        revision: user.revision,
      },
      friends: this.buildFriendsForUser(userId),
      alliance: this.buildAllianceForUser(user),
      trades: this.db.trades.filter((t) => t.fromUserId === userId || t.toUserId === userId),
      auditLog: this.db.auditLogsByUserId[userId] ?? [],
    };
  }

  deleteAccount(userId: string, password: string, nowMs: number = Date.now()): void {
    const user = this.requireUser(userId);
    if (!verifyPasswordHash(password, user.passwordSalt, user.passwordHash)) {
      this.appendAudit(userId, 'account.delete', 'rejected', 'Invalid password during deletion check.', nowMs);
      this.saveToDisk();
      throw new StoreError(401, 'INVALID_PASSWORD', 'Password confirmation failed.');
    }

    if (user.allianceId && this.db.alliances[user.allianceId]) {
      const alliance = this.db.alliances[user.allianceId];
      alliance.memberIds = alliance.memberIds.filter((id) => id !== userId);
      if (alliance.memberIds.length === 0) {
        delete this.db.alliances[alliance.id];
      } else if (alliance.leaderUserId === userId) {
        alliance.leaderUserId = alliance.memberIds[0];
      }
    }

    this.db.friendships = this.db.friendships.filter(
      (f) => f.fromUserId !== userId && f.toUserId !== userId
    );
    this.db.trades = this.db.trades.filter(
      (t) => t.fromUserId !== userId && t.toUserId !== userId
    );
    delete this.db.auditLogsByUserId[userId];
    delete this.db.pendingWalletGrantsByUserId[userId];
    delete this.db.users[userId];
    this.onlineConnections.delete(userId);
    this.saveToDisk();
  }

  getWorkspace(userId: string | null, nowMs: number = Date.now()): MultiplayerWorkspacePayload {
    const viewer = userId ? this.db.users[userId] ?? null : null;

    const sortedUsers = Object.values(this.db.users).sort((a, b) => {
      if (Math.abs(b.verifiedNetWorth - a.verifiedNetWorth) > 0.01) {
        return b.verifiedNetWorth - a.verifiedNetWorth;
      }
      return b.verifiedIncomePerSec - a.verifiedIncomePerSec;
    });

    const leaderboard: LeaderboardEntry[] = sortedUsers.slice(0, 100).map((u, idx) => {
      const ally = u.allianceId ? this.db.alliances[u.allianceId] : undefined;
      return {
        rank: idx + 1,
        userId: u.userId,
        username: u.username,
        companyName: u.companyName,
        league: computeLeagueForNetWorth(u.verifiedNetWorth),
        verifiedNetWorth: u.verifiedNetWorth,
        verifiedIncomePerSec: u.verifiedIncomePerSec,
        verifiedBusinessesOwned: u.verifiedBusinessesOwned,
        prestigePoints: u.prestigePoints,
        allianceTag: ally ? ally.tag : null,
        online: this.isUserOnline(u.userId),
        isSelf: viewer ? u.userId === viewer.userId : false,
      };
    });

    const alliancesDirectory: AllianceDirectoryItem[] = Object.values(this.db.alliances)
      .sort((a, b) => b.totalContributed - a.totalContributed)
      .map((a) => {
        const level = Math.min(20, 1 + Math.floor(a.totalContributed / 10_000));
        return {
          id: a.id,
          name: a.name,
          tag: a.tag,
          description: a.description,
          leaderName: this.db.users[a.leaderUserId]?.username ?? 'Leader',
          level,
          incomeBonusPct: level * 2,
          memberCount: a.memberIds.length,
          maxMembers: MAX_ALLIANCE_MEMBERS,
          treasuryBalance: a.treasuryBalance,
        };
      });

    const events: MultiplayerEventView[] = EVENT_TEMPLATES.map((tpl) => {
      const { startsAt, endsAt } = this.getEventWindow(tpl, nowMs);
      const progress = this.ensureEventProgress(tpl, nowMs);
      const myContrib = viewer ? progress.contributionsByUserId[viewer.userId] ?? 0 : 0;
      const claimed = viewer ? progress.claimedByUserIds.includes(viewer.userId) : false;
      const completed = progress.globalProgress >= tpl.targetTotal;
      return {
        id: tpl.id,
        title: tpl.title,
        subtitle: tpl.subtitle,
        metricLabel: tpl.metricLabel,
        startsAt,
        endsAt,
        targetTotal: tpl.targetTotal,
        globalProgress: progress.globalProgress,
        myContribution: myContrib,
        minPersonalTarget: tpl.minPersonalTarget,
        rewardCash: tpl.rewardCash,
        rewardRp: tpl.rewardRp,
        completed,
        canClaim: Boolean(viewer && !claimed && completed && myContrib >= tpl.minPersonalTarget),
        claimed,
      };
    });

    if (!viewer) {
      return {
        authenticated: false,
        profile: null,
        serverTimestamp: nowMs,
        leagues: [...LEAGUE_TIERS],
        leaderboard,
        friends: [],
        myAlliance: null,
        alliancesDirectory,
        events,
        trades: [],
        auditLog: [],
      };
    }

    return {
      authenticated: true,
      profile: this.toPublicProfile(viewer),
      serverTimestamp: nowMs,
      leagues: [...LEAGUE_TIERS],
      leaderboard,
      friends: this.buildFriendsForUser(viewer.userId),
      myAlliance: this.buildAllianceForUser(viewer),
      alliancesDirectory,
      events,
      trades: this.db.trades.filter(
        (t) => t.fromUserId === viewer.userId || t.toUserId === viewer.userId
      ),
      auditLog: this.db.auditLogsByUserId[viewer.userId] ?? [],
    };
  }

  private buildFriendsForUser(userId: string): FriendRecord[] {
    const results: FriendRecord[] = [];
    for (const f of this.db.friendships) {
      if (f.fromUserId !== userId && f.toUserId !== userId) continue;
      const peerId = f.fromUserId === userId ? f.toUserId : f.fromUserId;
      const peer = this.db.users[peerId];
      if (!peer) continue;
      results.push({
        id: f.id,
        status: f.status,
        direction:
          f.status === 'accepted'
            ? 'friend'
            : f.fromUserId === userId
              ? 'outgoing'
              : 'incoming',
        peer: this.toPublicProfile(peer),
        createdAt: f.createdAt,
      });
    }
    return results;
  }

  private buildAllianceForUser(user: StoredUser): AllianceDetails | null {
    if (!user.allianceId) return null;
    const alliance = this.db.alliances[user.allianceId];
    if (!alliance) return null;
    const level = Math.min(20, 1 + Math.floor(alliance.totalContributed / 10_000));
    const members = alliance.memberIds
      .map((id) => this.db.users[id])
      .filter((u): u is StoredUser => Boolean(u))
      .map((u) => this.toPublicProfile(u));

    return {
      id: alliance.id,
      name: alliance.name,
      tag: alliance.tag,
      description: alliance.description,
      leaderUserId: alliance.leaderUserId,
      leaderName: this.db.users[alliance.leaderUserId]?.username ?? 'Leader',
      treasuryBalance: alliance.treasuryBalance,
      totalContributed: alliance.totalContributed,
      level,
      incomeBonusPct: level * 2,
      memberCount: members.length,
      maxMembers: MAX_ALLIANCE_MEMBERS,
      members,
      chat: alliance.chat,
      contracts: alliance.contracts.map((c) => ({
        id: c.id,
        title: c.title,
        description: c.description,
        targetAmount: c.targetAmount,
        progressAmount: c.progressAmount,
        rewardCashGrant: c.rewardCashGrant,
        completed: c.progressAmount >= c.targetAmount,
        claimedByMe: c.claimedByUserIds.includes(user.userId),
      })),
      createdAt: alliance.createdAt,
    };
  }

  private requireUser(userId: string): StoredUser {
    const user = this.db.users[userId];
    if (!user) {
      throw new StoreError(401, 'UNAUTHORIZED', 'Authentication required.');
    }
    return user;
  }
}
