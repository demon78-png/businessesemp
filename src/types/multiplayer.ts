export type LeagueId = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond';

export interface LeagueTierDefinition {
  id: LeagueId;
  name: string;
  minNetWorth: number;
  badgeColor: string;
  seasonRewardCash: number;
}

export interface MultiplayerProfilePublic {
  userId: string;
  username: string;
  companyName: string;
  league: LeagueId;
  verifiedCash: number;
  verifiedNetWorth: number;
  verifiedIncomePerSec: number;
  verifiedBusinessesOwned: number;
  prestigePoints: number;
  rankXp: number;
  allianceId: string | null;
  allianceTag: string | null;
  revision: number;
  online: boolean;
  lastActiveAt: number;
  createdAt: number;
}

export interface EmpireSyncSnapshot {
  cash: number;
  bankBalance: number;
  netWorth: number;
  incomePerSec: number;
  runEarnings: number;
  lifetimeEarnings: number;
  totalClicks: number;
  businessesOwnedCount: number;
  prestigePoints: number;
  rankXp: number;
  playTimeSeconds: number;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  companyName: string;
  league: LeagueId;
  verifiedNetWorth: number;
  verifiedIncomePerSec: number;
  verifiedBusinessesOwned: number;
  prestigePoints: number;
  allianceTag: string | null;
  online: boolean;
  isSelf: boolean;
}

export interface FriendRecord {
  id: string;
  status: 'pending' | 'accepted';
  direction: 'incoming' | 'outgoing' | 'friend';
  peer: MultiplayerProfilePublic;
  createdAt: number;
}

export interface AllianceChatMessage {
  id: string;
  userId: string;
  username: string;
  companyName: string;
  message: string;
  createdAt: number;
}

export interface CooperativeContract {
  id: string;
  title: string;
  description: string;
  targetAmount: number;
  progressAmount: number;
  rewardCashGrant: number;
  completed: boolean;
  claimedByMe: boolean;
}

export interface AllianceDetails {
  id: string;
  name: string;
  tag: string;
  description: string;
  leaderUserId: string;
  leaderName: string;
  treasuryBalance: number;
  totalContributed: number;
  level: number;
  incomeBonusPct: number;
  memberCount: number;
  maxMembers: number;
  members: MultiplayerProfilePublic[];
  chat: AllianceChatMessage[];
  contracts: CooperativeContract[];
  createdAt: number;
}

export interface AllianceDirectoryItem {
  id: string;
  name: string;
  tag: string;
  description: string;
  leaderName: string;
  level: number;
  incomeBonusPct: number;
  memberCount: number;
  maxMembers: number;
  treasuryBalance: number;
}

export interface MultiplayerEventView {
  id: string;
  title: string;
  subtitle: string;
  metricLabel: string;
  startsAt: number;
  endsAt: number;
  targetTotal: number;
  globalProgress: number;
  myContribution: number;
  minPersonalTarget: number;
  rewardCash: number;
  rewardRp: number;
  completed: boolean;
  canClaim: boolean;
  claimed: boolean;
}

export interface CapitalTradeRecord {
  id: string;
  fromUserId: string;
  fromUsername: string;
  toUserId: string;
  toUsername: string;
  amount: number;
  note: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  createdAt: number;
  resolvedAt: number | null;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  outcome: 'accepted' | 'rejected';
  detail: string;
  timestamp: number;
}

export interface MultiplayerWorkspacePayload {
  authenticated: boolean;
  profile: MultiplayerProfilePublic | null;
  serverTimestamp: number;
  leagues: LeagueTierDefinition[];
  leaderboard: LeaderboardEntry[];
  friends: FriendRecord[];
  myAlliance: AllianceDetails | null;
  alliancesDirectory: AllianceDirectoryItem[];
  events: MultiplayerEventView[];
  trades: CapitalTradeRecord[];
  auditLog: AuditLogEntry[];
}

export interface MultiplayerAuthResponse {
  token: string;
  workspace: MultiplayerWorkspacePayload;
}

export interface MultiplayerSyncResponse {
  ok: true;
  revision: number;
  league: LeagueId;
  workspace: MultiplayerWorkspacePayload;
}

export interface WalletAdjustmentReceipt {
  cashDelta: number;
  rpDelta: number;
  reason: string;
  workspace: MultiplayerWorkspacePayload;
}

export type WsServerEvent =
  | {
      type: 'connected';
      serverTimestamp: number;
      onlineCount: number;
    }
  | {
      type: 'auth:ok';
      userId: string;
      onlineCount: number;
    }
  | {
      type: 'auth:error';
      error: string;
    }
  | {
      type: 'presence:update';
      onlineCount: number;
      onlineUserIds: string[];
    }
  | {
      type: 'workspace:refresh';
      reason: string;
      serverTimestamp: number;
    }
  | {
      type: 'alliance:chat';
      allianceId: string;
      entry: AllianceChatMessage;
    };
