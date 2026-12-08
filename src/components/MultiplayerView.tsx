import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Cloud,
  Download,
  Globe2,
  Handshake,
  KeyRound,
  LogOut,
  MailCheck,
  RefreshCw,
  Send,
  ShieldCheck,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useFirebase } from '../firebase/FirebaseProvider';
import {
  loginWithEmail,
  loginWithGoogle,
  mapFirebaseAuthError,
  registerWithEmail,
  sendPasswordReset,
} from '../firebase/authService';
import { buildCloudSaveSummary } from '../firebase/cloudSaveHelpers';
import {
  computeFirebaseLeague,
  createFirebaseAlliance,
  fetchFirebaseAllianceById,
  fetchFirebaseAllianceMembers,
  fetchFirebaseAlliances,
  fetchFirebaseFriendRequests,
  fetchFirebaseLeaderboard,
  joinFirebaseAlliance,
  leaveFirebaseAlliance,
  postFirebaseAllianceMessage,
  respondFirebaseFriendRequest,
  sendFirebaseFriendRequest,
  subscribeFirebaseAllianceMessages,
  updateFirebaseCompanyProfile,
  type FirebaseAllianceItem,
  type FirebaseAllianceMemberItem,
  type FirebaseAllianceMessageItem,
  type FirebaseFriendRequestItem,
  type FirebaseLeaderboardItem,
} from '../firebase/multiplayerService';
import { formatCurrency, formatDuration, formatRate } from '../game/formulas';
import { multiplayerApi, MultiplayerApiError } from '../services/multiplayerClient';
import type { GameState } from '../types/game';
import type {
  LeagueId,
  MultiplayerWorkspacePayload,
  WalletAdjustmentReceipt,
} from '../types/multiplayer';
import { parsePositiveAmountInput } from './finance/financeHelpers';
import {
  ConfirmDialog,
  EmptyState,
  MetricCard,
  NumberDisplay,
  PageHeader,
  SectionCard,
  StatusBadge,
} from './ui';
import type { StatusTone } from './ui';

interface MultiplayerViewProps {
  state: GameState;
  token: string | null;
  workspace: MultiplayerWorkspacePayload | null;
  loading: boolean;
  onAuthenticated: (token: string, workspace: MultiplayerWorkspacePayload) => void;
  onWorkspaceUpdate: (workspace: MultiplayerWorkspacePayload) => void;
  onApplyReceipt: (receipt: WalletAdjustmentReceipt) => void;
  onLogout: () => void;
  onRefreshWorkspace: () => Promise<void>;
  onNotify: (message: string) => void;
}

type MultiplayerSubTab = 'overview' | 'leaderboard' | 'alliances' | 'social' | 'account';
type LeaderboardScope = 'all' | 'friends' | 'alliance';
type AuthMode = 'register' | 'login' | 'reset';

const LEAGUE_META: Record<LeagueId, { tone: StatusTone; label: string }> = {
  bronze: { tone: 'gold', label: 'Bronze' },
  silver: { tone: 'neutral', label: 'Silver' },
  gold: { tone: 'warning', label: 'Gold' },
  platinum: { tone: 'info', label: 'Platinum' },
  diamond: { tone: 'positive', label: 'Diamond' },
};

const LEAGUE_DIVISIONS: readonly {
  id: LeagueId;
  name: string;
  minNetWorth: number;
  seasonRewardCash: number;
}[] = [
  { id: 'bronze', name: 'Bronze Syndicate', minNetWorth: 0, seasonRewardCash: 500 },
  { id: 'silver', name: 'Silver Exchange', minNetWorth: 25_000, seasonRewardCash: 5_000 },
  { id: 'gold', name: 'Gold Chamber', minNetWorth: 250_000, seasonRewardCash: 35_000 },
  { id: 'platinum', name: 'Platinum Consortium', minNetWorth: 5_000_000, seasonRewardCash: 250_000 },
  { id: 'diamond', name: 'Apex Diamond Circle', minNetWorth: 100_000_000, seasonRewardCash: 2_500_000 },
];

export function MultiplayerView({
  state,
  token,
  workspace,
  loading,
  onApplyReceipt,
  onRefreshWorkspace,
  onNotify,
}: MultiplayerViewProps) {
  const fb = useFirebase();

  const [subTab, setSubTab] = useState<MultiplayerSubTab>('overview');
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [companyName, setCompanyName] = useState('');

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [infoBanner, setInfoBanner] = useState<string | null>(null);
  const [confirmLeaveAlliance, setConfirmLeaveAlliance] = useState(false);

  const [leaderboard, setLeaderboard] = useState<FirebaseLeaderboardItem[]>([]);
  const [leaderboardScope, setLeaderboardScope] = useState<LeaderboardScope>('all');
  const [friendRequests, setFriendRequests] = useState<FirebaseFriendRequestItem[]>([]);
  const [friendUsername, setFriendUsername] = useState('');
  const [alliances, setAlliances] = useState<FirebaseAllianceItem[]>([]);
  const [allianceMembers, setAllianceMembers] = useState<FirebaseAllianceMemberItem[]>([]);
  const [allianceMessages, setAllianceMessages] = useState<FirebaseAllianceMessageItem[]>([]);
  const [allianceName, setAllianceName] = useState('');
  const [allianceTag, setAllianceTag] = useState('');
  const [allianceDesc, setAllianceDesc] = useState('');
  const [chatInput, setChatInput] = useState('');

  const [editDisplayName, setEditDisplayName] = useState('');
  const [editCompanyName, setEditCompanyName] = useState('');
  const [eventContribInputs, setEventContribInputs] = useState<Record<string, string>>({});

  useEffect(() => {
    if (fb.profile) {
      setEditDisplayName(fb.profile.displayName);
      setEditCompanyName(fb.profile.companyName);
    }
  }, [fb.profile]);

  const localSummary = useMemo(() => buildCloudSaveSummary(state), [state]);
  const currentLeague = computeFirebaseLeague(localSummary.netWorth);
  const myUid = fb.user?.uid ?? null;
  const activeAllianceId = fb.profile?.allianceId ?? '';

  const loadFirestoreSocialData = useCallback(async () => {
    if (!fb.user || !fb.emailVerified || !fb.networkOnline) return;
    try {
      const targetAllianceId = fb.profile?.allianceId ?? '';
      const [lbRows, frRows, allyRows, activeAlly, mems] = await Promise.all([
        fetchFirebaseLeaderboard(50),
        fetchFirebaseFriendRequests(fb.user.uid),
        fetchFirebaseAlliances(),
        targetAllianceId ? fetchFirebaseAllianceById(targetAllianceId) : Promise.resolve(null),
        targetAllianceId ? fetchFirebaseAllianceMembers(targetAllianceId) : Promise.resolve([]),
      ]);
      const mergedAlliances =
        activeAlly && !allyRows.some((a) => a.id === activeAlly.id)
          ? [activeAlly, ...allyRows]
          : allyRows;
      setLeaderboard(lbRows);
      setFriendRequests(frRows);
      setAlliances(mergedAlliances);
      setAllianceMembers(mems);
    } catch (err) {
      setErrorBanner(mapFirebaseAuthError(err) || 'Failed to load Firestore multiplayer directory.');
    }
  }, [fb.user, fb.emailVerified, fb.networkOnline, fb.profile?.allianceId]);

  useEffect(() => {
    if (fb.user && fb.emailVerified && fb.profile) {
      void loadFirestoreSocialData();
    } else {
      setLeaderboard([]);
      setFriendRequests([]);
      setAlliances([]);
      setAllianceMembers([]);
    }
  }, [fb.user, fb.emailVerified, fb.profile, loadFirestoreSocialData]);

  useEffect(() => {
    if (!fb.user || !fb.emailVerified || !activeAllianceId) {
      setAllianceMessages([]);
      return;
    }

    const unsubscribe = subscribeFirebaseAllianceMessages(
      activeAllianceId,
      (msgs) => setAllianceMessages(msgs),
      (err) => {
        setErrorBanner(mapFirebaseAuthError(err) || 'Unable to stream alliance chat.');
      }
    );
    return unsubscribe;
  }, [fb.user, fb.emailVerified, activeAllianceId]);

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusyAction(key);
    setErrorBanner(null);
    setInfoBanner(null);
    try {
      await fn();
    } catch (err) {
      const msg =
        err instanceof MultiplayerApiError
          ? err.message
          : mapFirebaseAuthError(err);
      setErrorBanner(msg);
      onNotify(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleFirebaseAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runAction('auth', async () => {
      if (authMode === 'register') {
        const res = await registerWithEmail({
          email,
          password,
          username,
          displayName,
          companyName,
        });
        setPassword('');
        setInfoBanner(
          res.verificationSent
            ? `Account created! Verification email sent to ${res.user.email}. Click the link in your inbox, then press "I've Verified — Check Status".`
            : 'Account created! Use "Resend Verification Email" below and verify your address to unlock Cloud Save.'
        );
        onNotify('Account created. Verify your email to activate Cloud Save.');
      } else if (authMode === 'login') {
        const loggedUser = await loginWithEmail(email, password);
        setPassword('');
        if (!loggedUser.emailVerified) {
          setInfoBanner('Signed in cleanly. Please verify your email address to enable Firestore Cloud Save.');
        } else {
          onNotify(`Signed in as ${loggedUser.email ?? 'Player'}.`);
        }
      } else {
        await sendPasswordReset(email);
        setInfoBanner(`Password reset email sent to ${email.trim()}. Check your inbox.`);
        onNotify('Password reset email dispatched.');
      }
    });
  };

  const handleGoogleLogin = () => {
    void runAction('google_auth', async () => {
      const loggedUser = await loginWithGoogle();
      onNotify(`Signed in with Google (${loggedUser.displayName ?? loggedUser.email ?? 'Player'}).`);
    });
  };

  const handleCheckVerified = () => {
    void runAction('verify_check', async () => {
      const ok = await fb.checkEmailVerification(state);
      if (ok) {
        setInfoBanner('Email verified! Cloud Save and multiplayer collections are now active.');
        onNotify('Email verified and Firebase profile connected.');
      } else {
        setErrorBanner('Email is not verified yet. Open the verification link in your email inbox first.');
      }
    });
  };

  const handleResendVerification = () => {
    void runAction('verify_resend', async () => {
      await fb.sendVerification();
      setInfoBanner('Verification email re-sent. Check your inbox or spam folder.');
    });
  };

  const handleCloudSync = () => {
    void runAction('cloud_sync', async () => {
      const ok = await fb.syncNow(state, false);
      if (ok) {
        await loadFirestoreSocialData();
        onNotify('Synced empire to Cloud Firestore.');
      }
    });
  };

  const handleCreateAlliance = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fb.user || !fb.profile) return;
    void runAction('create_alliance', async () => {
      await createFirebaseAlliance({
        uid: fb.user!.uid,
        username: fb.profile!.username,
        name: allianceName,
        tag: allianceTag,
        description: allianceDesc,
        currentAllianceId: fb.profile!.allianceId,
      });
      setAllianceName('');
      setAllianceTag('');
      setAllianceDesc('');
      await fb.refreshProfile(state);
      await loadFirestoreSocialData();
      onNotify('Alliance founded on Cloud Firestore.');
    });
  };

  const handleJoinAlliance = (ally: FirebaseAllianceItem) => {
    if (!fb.user || !fb.profile) return;
    void runAction(`join_${ally.id}`, async () => {
      await joinFirebaseAlliance({
        uid: fb.user!.uid,
        username: fb.profile!.username,
        allianceId: ally.id,
        allianceTag: ally.tag,
        currentAllianceId: fb.profile!.allianceId,
      });
      await fb.refreshProfile(state);
      await loadFirestoreSocialData();
      onNotify(`Joined alliance [${ally.tag}].`);
    });
  };

  const handleLeaveAlliance = () => {
    if (!fb.user || !fb.profile || !currentAlliance) return;
    void runAction('leave_alliance', async () => {
      await leaveFirebaseAlliance({
        uid: fb.user!.uid,
        allianceId: currentAlliance.id,
        memberCount: currentAlliance.memberCount,
        leaderUserId: currentAlliance.leaderUserId,
      });
      setConfirmLeaveAlliance(false);
      await fb.refreshProfile(state);
      await loadFirestoreSocialData();
      onNotify('Left cooperative alliance.');
    });
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fb.user || !fb.profile || !activeAllianceId || !chatInput.trim()) return;
    void runAction('send_chat', async () => {
      await postFirebaseAllianceMessage({
        uid: fb.user!.uid,
        username: fb.profile!.username,
        allianceId: activeAllianceId,
        text: chatInput,
      });
      setChatInput('');
    });
  };

  const handleFriendRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fb.user || !fb.profile || !friendUsername.trim()) return;
    void runAction('friend_req', async () => {
      await sendFirebaseFriendRequest({
        fromUid: fb.user!.uid,
        fromUsername: fb.profile!.username,
        targetUsername: friendUsername,
      });
      setFriendUsername('');
      await loadFirestoreSocialData();
      onNotify('Friend invitation sent.');
    });
  };

  const handleFriendRespond = (requestId: string, accept: boolean) => {
    void runAction(`friend_resp_${requestId}`, async () => {
      await respondFirebaseFriendRequest(requestId, accept);
      await loadFirestoreSocialData();
      onNotify(accept ? 'Friend request accepted.' : 'Friend request declined.');
    });
  };

  const handleUpdateCompany = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fb.user) return;
    void runAction('update_profile', async () => {
      await updateFirebaseCompanyProfile(fb.user!.uid, editCompanyName, editDisplayName);
      await fb.refreshProfile(state);
      await loadFirestoreSocialData();
      onNotify('Updated Firebase player profile.');
    });
  };

  const handleSendProfilePasswordReset = () => {
    if (!fb.user?.email) return;
    void runAction('profile_reset_pw', async () => {
      await sendPasswordReset(fb.user!.email!);
      setInfoBanner(`Password reset email sent to ${fb.user!.email}.`);
    });
  };

  const handleExportLocalSave = () => {
    const payload = JSON.stringify(state, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `business-empire-${fb.profile?.username ?? 'save'}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    onNotify('Exported save data JSON.');
  };

  const handleEventContribute = (eventId: string, defaultVal: number) => {
    if (!token) return;
    const rawStr = eventContribInputs[eventId] ?? String(defaultVal);
    const parsed = parsePositiveAmountInput(rawStr);
    if (!parsed.valid) {
      setErrorBanner(parsed.error ?? 'Enter a valid contribution amount.');
      return;
    }
    void runAction(`evt_contrib_${eventId}`, async () => {
      const receipt = await multiplayerApi.contributeEvent(token, eventId, parsed.amount);
      onApplyReceipt(receipt);
      onNotify(receipt.reason);
    });
  };

  const handleEventClaim = (eventId: string) => {
    if (!token) return;
    void runAction(`evt_claim_${eventId}`, async () => {
      const receipt = await multiplayerApi.claimEvent(token, eventId);
      onApplyReceipt(receipt);
      onNotify(receipt.reason);
    });
  };

  const currentAlliance = useMemo(
    () => alliances.find((a) => a.id === activeAllianceId) ?? null,
    [alliances, activeAllianceId]
  );

  const filteredLeaderboard = useMemo(() => {
    if (leaderboardScope === 'all') return leaderboard;
    if (leaderboardScope === 'friends') {
      const friendIds = new Set<string>();
      if (myUid) friendIds.add(myUid);
      for (const fr of friendRequests) {
        if (fr.status === 'accepted') {
          friendIds.add(fr.fromUserId);
          friendIds.add(fr.toUserId);
        }
      }
      return leaderboard.filter((e) => friendIds.has(e.uid));
    }
    if (leaderboardScope === 'alliance' && fb.profile?.allianceTag) {
      return leaderboard.filter((e) => e.allianceTag === fb.profile?.allianceTag);
    }
    return [];
  }, [leaderboard, leaderboardScope, myUid, friendRequests, fb.profile?.allianceTag]);

  const selfRankIndex = useMemo(() => {
    if (!myUid) return -1;
    return leaderboard.findIndex((e) => e.uid === myUid);
  }, [leaderboard, myUid]);

  const onlinePlayersCount = useMemo(
    () => leaderboard.filter((e) => e.online).length,
    [leaderboard]
  );

  const nowMs = workspace?.serverTimestamp ?? Date.now();
  const isVerifiedSignedIn = Boolean(fb.user && fb.emailVerified);

  return (
    <div className="space-y-5 animate-view-enter">
      {/* Header + Cloud Actions */}
      <PageHeader
        title="Cloud Profile & Multiplayer"
        subtitle="Firebase authentication, Cloud Firestore save sync, leaderboards, friends, and alliances."
        actions={
          <>
            {isVerifiedSignedIn && (
              <button
                type="button"
                data-testid="mp-sync-button"
                disabled={busyAction === 'cloud_sync' || !fb.networkOnline}
                onClick={handleCloudSync}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[var(--accent-emerald)] hover:bg-[#2FD8A6] disabled:opacity-60 text-[#080F20] text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {busyAction === 'cloud_sync' || fb.syncStatus === 'syncing'
                    ? 'Syncing...'
                    : fb.cloudRevision !== null
                      ? `Sync Cloud (Rev #${fb.cloudRevision})`
                      : 'Sync Cloud Save'}
                </span>
              </button>
            )}
            {fb.user && (
              <button
                type="button"
                data-testid="mp-logout-button"
                onClick={() => void fb.signOutAccount()}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer inline-flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            )}
          </>
        }
      />

      {/* Sub-Tabs */}
      <div
        role="tablist"
        aria-label="Multiplayer sections"
        className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] overflow-x-auto max-w-full"
      >
        {(
          [
            { id: 'overview', label: 'Leagues & Events' },
            { id: 'leaderboard', label: 'Leaderboard' },
            { id: 'alliances', label: 'Alliances & Co-op' },
            { id: 'social', label: 'Friends & Social' },
            { id: 'account', label: 'Account & Cloud Save' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={subTab === tab.id}
            data-testid={`mp-tab-${tab.id}`}
            onClick={() => setSubTab(tab.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              subTab === tab.id
                ? 'bg-[var(--accent-blue)] text-[#080F20] font-bold'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {errorBanner && (
        <div
          role="alert"
          data-testid="mp-error-banner"
          className="rounded-xl border border-[#F16B75]/45 bg-[#F16B75]/12 px-4 py-2.5 text-xs text-[#F68D95] flex items-center justify-between gap-2"
        >
          <span>{errorBanner}</span>
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() => setErrorBanner(null)}
            className="text-[#F68D95] hover:text-[var(--text-primary)] cursor-pointer p-1"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {infoBanner && (
        <div
          role="status"
          data-testid="mp-info-banner"
          className="rounded-xl border border-[#24C78A]/40 bg-[#24C78A]/12 px-4 py-2.5 text-xs text-[#4CE0A8] flex items-center justify-between gap-2"
        >
          <span>{infoBanner}</span>
          <button
            type="button"
            aria-label="Dismiss notice"
            onClick={() => setInfoBanner(null)}
            className="text-[#4CE0A8] hover:text-[var(--text-primary)] cursor-pointer p-1"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Email Verification Pending Card */}
      {fb.user && !fb.emailVerified && (
        <SectionCard
          testId="mp-verify-email-card"
          className="border-[#EAB45B]/45"
          contentClassName="space-y-3"
        >
          <div className="flex items-center gap-2 text-[var(--accent-gold)] text-xs font-semibold uppercase tracking-wider">
            <MailCheck className="w-4 h-4" aria-hidden="true" />
            <span>Email Verification Required</span>
          </div>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            Signed in as{' '}
            <span className="font-semibold text-[var(--text-primary)]">{fb.user.email}</span>.
            Click the verification link sent to your inbox to activate Cloud Firestore save sync, leaderboards, and alliances. Your local single-player progress remains safe.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="mp-check-verified-btn"
              disabled={busyAction === 'verify_check'}
              onClick={handleCheckVerified}
              className="min-h-[38px] px-3.5 py-2 rounded-lg bg-[var(--accent-emerald)] hover:bg-[#2FD8A6] text-[#080F20] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>I&apos;ve Verified — Check Status</span>
            </button>
            <button
              type="button"
              data-testid="mp-resend-verified-btn"
              disabled={busyAction === 'verify_resend'}
              onClick={handleResendVerification}
              className="min-h-[38px] px-3.5 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-[var(--accent-blue)] text-[var(--text-primary)] text-xs font-semibold cursor-pointer"
            >
              Resend Verification Email
            </button>
          </div>
        </SectionCard>
      )}

      {/* Firebase Authentication Gate (shown cleanly when signed out) */}
      {!fb.user && (
        <SectionCard contentClassName="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--accent-gold)]">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>Firebase Authentication</span>
            </div>
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
              {authMode === 'register'
                ? 'Create Your Tycoon Account'
                : authMode === 'reset'
                  ? 'Reset Account Password'
                  : 'Sign In for Cloud Save & Online'}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Sign in with Email/Password or Google to sync your Business Empire to Cloud Firestore, join alliances, add friends, and appear on the live leaderboard. Single-player progression continues seamlessly offline.
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {(
                [
                  { id: 'login', label: 'Sign In' },
                  { id: 'register', label: 'Create Account' },
                  { id: 'reset', label: 'Reset Password' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  data-testid={`mp-mode-${m.id}`}
                  onClick={() => setAuthMode(m.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                    authMode === m.id
                      ? 'bg-[var(--accent-blue)] text-[#080F20] font-bold border-[var(--accent-blue)]'
                      : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                data-testid="mp-google-signin"
                disabled={busyAction === 'google_auth' || !fb.authReady}
                onClick={handleGoogleLogin}
                className="w-full min-h-[40px] px-4 py-2 rounded-lg bg-[#F4F7FC] hover:bg-white disabled:opacity-60 text-[#080F20] text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                <span>{busyAction === 'google_auth' ? 'Connecting Google...' : 'Continue with Google'}</span>
              </button>
            </div>
          </div>

          <form onSubmit={handleFirebaseAuthSubmit} className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className={authMode === 'reset' ? 'sm:col-span-2' : ''}>
              <label htmlFor="mp-email" className="block text-xs text-[var(--text-secondary)] mb-1">
                Email Address
              </label>
              <input
                id="mp-email"
                data-testid="mp-input-email"
                type="email"
                required
                placeholder="alex@empire.example"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent-blue)]"
              />
            </div>

            {authMode !== 'reset' && (
              <div>
                <label htmlFor="mp-password" className="block text-xs text-[var(--text-secondary)] mb-1">
                  Password
                </label>
                <input
                  id="mp-password"
                  data-testid="mp-input-password"
                  type="password"
                  required
                  minLength={6}
                  placeholder="At least 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent-blue)]"
                />
              </div>
            )}

            {authMode === 'register' && (
              <>
                <div>
                  <label htmlFor="mp-username" className="block text-xs text-[var(--text-secondary)] mb-1">
                    Username
                  </label>
                  <input
                    id="mp-username"
                    data-testid="mp-input-username"
                    type="text"
                    required
                    minLength={3}
                    maxLength={24}
                    pattern="^[a-zA-Z0-9_-]+$"
                    placeholder="alex_tycoon"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent-blue)]"
                  />
                </div>

                <div>
                  <label htmlFor="mp-displayname" className="block text-xs text-[var(--text-secondary)] mb-1">
                    Display Name
                  </label>
                  <input
                    id="mp-displayname"
                    data-testid="mp-input-displayname"
                    type="text"
                    required
                    minLength={2}
                    maxLength={40}
                    placeholder="Alex Mercer"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent-blue)]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="mp-company" className="block text-xs text-[var(--text-secondary)] mb-1">
                    Corporation Name
                  </label>
                  <input
                    id="mp-company"
                    data-testid="mp-input-company"
                    type="text"
                    required
                    minLength={2}
                    maxLength={40}
                    placeholder="Vanguard Global Holdings"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent-blue)]"
                  />
                </div>
              </>
            )}

            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-[11px] text-[var(--text-secondary)]">
                {authMode === 'login' ? (
                  <button
                    type="button"
                    onClick={() => setAuthMode('reset')}
                    className="text-[var(--accent-blue)] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                ) : (
                  'Protected by Firebase Authentication & verified Firestore security rules.'
                )}
              </span>
              <button
                type="submit"
                data-testid="mp-auth-submit"
                disabled={busyAction === 'auth' || !fb.authReady}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-[var(--accent-emerald)] hover:bg-[#2FD8A6] disabled:opacity-60 text-[#080F20] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
              >
                {busyAction === 'auth'
                  ? 'Connecting...'
                  : authMode === 'register'
                    ? 'Create Account'
                    : authMode === 'reset'
                      ? 'Send Reset Link'
                      : 'Sign In'}
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      {/* Top KPI Summary Strip */}
      <section aria-label="Multiplayer summary" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <MetricCard
          label="Global Leaderboard Rank"
          testId="mp-player-rank"
          value={
            isVerifiedSignedIn && selfRankIndex >= 0
              ? `#${selfRankIndex + 1} / ${leaderboard.length}`
              : isVerifiedSignedIn
                ? 'Syncing...'
                : 'Guest'
          }
          detail={fb.profile ? fb.profile.companyName : 'Sign in for ranked leagues'}
          tone="gold"
          icon={<Trophy className="w-4 h-4" />}
        />
        <MetricCard
          label="Season Division"
          value={<span className="font-display">{LEAGUE_META[currentLeague].label}</span>}
          detail={fb.profile?.allianceTag ? `Alliance [${fb.profile.allianceTag}]` : 'No Alliance'}
          tone="blue"
          icon={<ShieldCheck className="w-4 h-4" />}
        />
        <MetricCard
          label="Cloud Save Status"
          value={<NumberDisplay value={localSummary.netWorth} inspectable />}
          detail={
            fb.syncStatus === 'synced' && fb.cloudRevision !== null
              ? `${formatRate(localSummary.incomePerSec)} · Cloud r${fb.cloudRevision}`
              : fb.syncStatus === 'offline_queued'
                ? 'Offline (saved locally)'
                : `${formatRate(localSummary.incomePerSec)} · Local`
          }
          tone="emerald"
          icon={<Cloud className="w-4 h-4" />}
        />
        <MetricCard
          label="Firestore Directory"
          value={
            isVerifiedSignedIn
              ? `${leaderboard.length} ${leaderboard.length === 1 ? 'Player' : 'Players'}`
              : 'Private'
          }
          detail={
            isVerifiedSignedIn
              ? `${onlinePlayersCount} online · ${alliances.length} ${alliances.length === 1 ? 'alliance' : 'alliances'}`
              : 'Sign in to browse'
          }
          tone="neutral"
          icon={<Users className="w-4 h-4" />}
        />
      </section>

      {/* SUB-TAB 1: LEAGUES & SERVER EVENTS */}
      {subTab === 'overview' && (
        <div className="space-y-5">
          {loading && !workspace && (
            <SectionCard className="text-center text-xs text-[var(--text-secondary)]">
              Loading server event status...
            </SectionCard>
          )}

          {workspace && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
                  <Globe2 className="w-4 h-4 text-[var(--accent-blue)]" aria-hidden="true" />
                  <span>Competitive Seasonal Events</span>
                </h2>
                <button
                  type="button"
                  onClick={() => void onRefreshWorkspace()}
                  className="text-xs font-medium text-[var(--accent-blue)] hover:underline cursor-pointer"
                >
                  Refresh Feed
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {workspace.events.map((evt) => {
                  const pct = Math.min(100, (evt.globalProgress / Math.max(1, evt.targetTotal)) * 100);
                  const remainSec = Math.max(0, Math.floor((evt.endsAt - nowMs) / 1000));
                  const val = eventContribInputs[evt.id] ?? String(evt.minPersonalTarget);
                  const valParsed = parsePositiveAmountInput(val);

                  return (
                    <SectionCard
                      key={evt.id}
                      testId={`mp-event-${evt.id}`}
                      contentClassName="space-y-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                            {evt.title}
                          </h3>
                          <p className="text-xs text-[var(--text-secondary)] mt-0.5">{evt.subtitle}</p>
                        </div>
                        <StatusBadge
                          tone="gold"
                          icon={<Clock className="w-3.5 h-3.5" aria-hidden="true" />}
                          label={`${formatDuration(remainSec)} left`}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs gap-2">
                          <span className="text-[var(--text-secondary)]">{evt.metricLabel}</span>
                          <span className="font-mono-num text-[var(--text-primary)] font-semibold">
                            {formatCurrency(evt.globalProgress)} / {formatCurrency(evt.targetTotal)} ({pct.toFixed(0)}%)
                          </span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-[var(--bg-secondary)] overflow-hidden border border-[var(--border-subtle)]">
                          <div
                            className="h-full bg-[var(--accent-blue)] transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-[var(--border-subtle)]">
                        <div>
                          <span className="text-[var(--text-secondary)]">Your Contribution</span>
                          <div className="font-mono-num font-bold text-[var(--text-primary)]">
                            {formatCurrency(evt.myContribution)} / {formatCurrency(evt.minPersonalTarget)} min
                          </div>
                        </div>
                        <div>
                          <span className="text-[var(--text-secondary)]">Completion Grant</span>
                          <div className="font-mono-num font-bold text-[var(--accent-emerald)]">
                            +{formatCurrency(evt.rewardCash)} · +{evt.rewardRp} RP
                          </div>
                        </div>
                      </div>

                      {token && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={`Contribution amount for ${evt.title}`}
                            value={val}
                            onChange={(e) =>
                              setEventContribInputs((prev) => ({ ...prev, [evt.id]: e.target.value }))
                            }
                            className="w-28 min-h-[36px] px-2.5 py-1.5 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-xs font-mono-num text-[var(--text-primary)] focus:border-[var(--accent-blue)] focus:outline-none"
                          />
                          <button
                            type="button"
                            data-testid={`mp-event-contrib-${evt.id}`}
                            disabled={!valParsed.valid || busyAction === `evt_contrib_${evt.id}`}
                            onClick={() => handleEventContribute(evt.id, evt.minPersonalTarget)}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[var(--accent-blue)] hover:bg-[#52B6F6] disabled:opacity-50 text-xs font-bold text-[#080F20] transition-colors cursor-pointer disabled:cursor-not-allowed"
                          >
                            Contribute Cash
                          </button>
                          <button
                            type="button"
                            data-testid={`mp-event-claim-${evt.id}`}
                            disabled={!evt.canClaim || busyAction === `evt_claim_${evt.id}`}
                            onClick={() => handleEventClaim(evt.id)}
                            className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ml-auto ${
                              evt.claimed
                                ? 'bg-[#24C78A]/15 text-[var(--status-positive)] border border-[#24C78A]/40'
                                : evt.canClaim
                                  ? 'bg-[var(--accent-gold)] hover:bg-[#E1BC6A] text-[#080F20] cursor-pointer'
                                  : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)]/60 border border-[var(--border-subtle)] cursor-not-allowed'
                            }`}
                          >
                            {evt.claimed ? 'Claimed' : 'Claim Reward'}
                          </button>
                        </div>
                      )}
                    </SectionCard>
                  );
                })}
              </div>
            </section>
          )}

          {/* Competitive Leagues */}
          <SectionCard
            title="Seasonal League Divisions"
            contentClassName="grid grid-cols-2 sm:grid-cols-5 gap-3"
          >
            {LEAGUE_DIVISIONS.map((tier) => {
              const isCurrent = currentLeague === tier.id;
              return (
                <div
                  key={tier.id}
                  className={`rounded-xl border p-3.5 space-y-1 ${
                    isCurrent
                      ? 'border-[#38A9F4]/65 bg-[#38A9F4]/12'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-secondary)]'
                  }`}
                >
                  <div className="text-xs font-bold text-[var(--text-primary)]">{tier.name}</div>
                  <div className="font-mono-num text-[11px] text-[var(--text-secondary)]">
                    Net Worth {formatCurrency(tier.minNetWorth)}+
                  </div>
                  <div className="font-mono-num text-[11px] text-[var(--accent-emerald)]">
                    Tier Target {formatCurrency(tier.seasonRewardCash)}
                  </div>
                </div>
              );
            })}
          </SectionCard>
        </div>
      )}

      {/* SUB-TAB 2: FIRESTORE LEADERBOARD */}
      {subTab === 'leaderboard' && (
        <SectionCard
          title="Cloud Firestore Global Leaderboard"
          description="Top verified empires ranked by net worth (live query bounded to top 50)"
          action={
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'all', label: 'Global' },
                  { id: 'friends', label: 'Friends' },
                  { id: 'alliance', label: 'Alliance' },
                ] as const
              ).map((scope) => (
                <button
                  key={scope.id}
                  type="button"
                  onClick={() => setLeaderboardScope(scope.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    leaderboardScope === scope.id
                      ? 'bg-[var(--accent-blue)] text-[#080F20] font-bold'
                      : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)]'
                  }`}
                >
                  {scope.label}
                </button>
              ))}
            </div>
          }
        >
          {!isVerifiedSignedIn ? (
            <EmptyState
              icon={<Trophy className="w-5 h-5" />}
              title="Sign in to View Leaderboard"
              description="Sign in with a verified Firebase account above to inspect the live leaderboard."
            />
          ) : filteredLeaderboard.length === 0 ? (
            <EmptyState
              icon={<Users className="w-5 h-5" />}
              title="No Matching Entries"
              description="No leaderboard entries match this filter yet."
            />
          ) : (
            <div className="overflow-x-auto -mx-2 px-2">
              <table className="w-full min-w-[680px] text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)] text-xs">
                    <th className="py-3 px-4 font-medium">Rank</th>
                    <th className="py-3 px-4 font-medium">Corporation</th>
                    <th className="py-3 px-3 font-medium">Owner</th>
                    <th className="py-3 px-3 font-medium">League</th>
                    <th className="py-3 px-3 font-medium text-right">Units</th>
                    <th className="py-3 px-3 font-medium text-right">Income / s</th>
                    <th className="py-3 px-3 font-medium text-right">Net Worth</th>
                    <th className="py-3 px-4 font-medium text-right">Prestige</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]/60">
                  {filteredLeaderboard.map((entry, idx) => (
                    <tr
                      key={entry.uid}
                      className={
                        entry.uid === myUid
                          ? 'bg-[#19C995]/10 text-[var(--text-primary)]'
                          : 'text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]/40 transition-colors'
                      }
                    >
                      <td className="py-3 px-4 font-mono-num font-bold text-[var(--accent-gold)]">
                        #{idx + 1}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[var(--text-primary)]">
                          {entry.allianceTag ? `[${entry.allianceTag}] ` : ''}
                          {entry.companyName}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="text-[var(--text-primary)]">{entry.username}</span>
                        {entry.online && (
                          <span className="ml-2 text-[11px] font-semibold text-[var(--status-positive)]">
                            Online
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs">
                        <StatusBadge
                          label={LEAGUE_META[entry.league].label}
                          tone={LEAGUE_META[entry.league].tone}
                        />
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num">
                        {entry.businessesOwned.toLocaleString('en-US')}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num text-[var(--status-positive)]">
                        {formatRate(entry.incomePerSec)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num font-semibold">
                        <NumberDisplay value={entry.netWorth} inspectable />
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-[var(--accent-gold)]">
                        {entry.prestigePoints}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}

      {/* SUB-TAB 3: FIRESTORE ALLIANCES & REAL-TIME CHAT */}
      {subTab === 'alliances' && (
        <div className="space-y-5">
          {!isVerifiedSignedIn ? (
            <EmptyState
              icon={<Handshake className="w-5 h-5" />}
              title="Alliances & Co-op"
              description="Sign in with a verified Firebase account to found or join cooperative alliances."
            />
          ) : !currentAlliance ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <SectionCard
                className="lg:col-span-5"
                title="Found New Alliance"
                contentClassName="space-y-4"
              >
                <form onSubmit={handleCreateAlliance} className="space-y-3">
                  <div>
                    <label htmlFor="ally-name" className="block text-xs text-[var(--text-secondary)] mb-1">
                      Alliance Name
                    </label>
                    <input
                      id="ally-name"
                      data-testid="mp-alliance-name"
                      type="text"
                      required
                      minLength={3}
                      maxLength={32}
                      placeholder="Atlantic Trade Guild"
                      value={allianceName}
                      onChange={(e) => setAllianceName(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60"
                    />
                  </div>
                  <div>
                    <label htmlFor="ally-tag" className="block text-xs text-[var(--text-secondary)] mb-1">
                      Tag (2–5 chars)
                    </label>
                    <input
                      id="ally-tag"
                      data-testid="mp-alliance-tag"
                      type="text"
                      required
                      minLength={2}
                      maxLength={5}
                      placeholder="ATG"
                      value={allianceTag}
                      onChange={(e) => setAllianceTag(e.target.value.toUpperCase())}
                      className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-sm font-mono-num text-[var(--text-primary)] uppercase placeholder:text-[var(--text-secondary)]/60"
                    />
                  </div>
                  <div>
                    <label htmlFor="ally-desc" className="block text-xs text-[var(--text-secondary)] mb-1">
                      Charter Summary
                    </label>
                    <input
                      id="ally-desc"
                      type="text"
                      maxLength={140}
                      placeholder="Cooperating across global markets"
                      value={allianceDesc}
                      onChange={(e) => setAllianceDesc(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60"
                    />
                  </div>
                  <button
                    type="submit"
                    data-testid="mp-create-alliance-btn"
                    disabled={busyAction === 'create_alliance'}
                    className="w-full min-h-[40px] py-2 rounded-lg bg-[var(--accent-emerald)] hover:bg-[#2FD8A6] disabled:opacity-60 text-[#080F20] text-xs font-bold cursor-pointer"
                  >
                    Create Alliance
                  </button>
                </form>
              </SectionCard>

              <SectionCard
                className="lg:col-span-7"
                title={`Active Alliances (${alliances.length})`}
              >
                {alliances.length === 0 ? (
                  <EmptyState
                    icon={<Users className="w-5 h-5" />}
                    title="No Alliances Created Yet"
                    description="Found the first cooperative alliance using the form on the left."
                  />
                ) : (
                  <div className="space-y-3">
                    {alliances.map((ally) => (
                      <div
                        key={ally.id}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--text-primary)] text-sm">
                            [{ally.tag}] {ally.name}
                          </div>
                          <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                            {ally.description}
                          </p>
                          <div className="font-mono-num text-[11px] text-[var(--text-secondary)] mt-1">
                            {ally.memberCount} / 25 members
                          </div>
                        </div>
                        <button
                          type="button"
                          data-testid={`mp-join-alliance-${ally.tag}`}
                          disabled={ally.memberCount >= 25 || busyAction === `join_${ally.id}`}
                          onClick={() => handleJoinAlliance(ally)}
                          className="min-h-[38px] px-3.5 py-2 rounded-lg bg-[var(--accent-blue)] hover:bg-[#52B6F6] disabled:bg-[var(--surface-card)] disabled:text-[var(--text-secondary)]/60 text-[#080F20] text-xs font-bold cursor-pointer whitespace-nowrap"
                        >
                          Join Alliance
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </SectionCard>
            </div>
          ) : (
            <div className="space-y-5">
              <SectionCard contentClassName="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs font-mono-num text-[var(--accent-gold)] font-semibold">
                    COOPERATIVE ALLIANCE · {currentAlliance.memberCount} / 25 MEMBERS
                  </div>
                  <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
                    [{currentAlliance.tag}] {currentAlliance.name}
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">{currentAlliance.description}</p>
                </div>

                <button
                  type="button"
                  data-testid="mp-leave-alliance-btn"
                  disabled={busyAction === 'leave_alliance'}
                  onClick={() => setConfirmLeaveAlliance(true)}
                  className="min-h-[38px] px-3.5 py-2 rounded-lg border border-[#F16B75]/40 bg-[#F16B75]/12 hover:bg-[#F16B75]/22 text-[#F68D95] text-xs font-semibold cursor-pointer shrink-0"
                >
                  Leave Alliance
                </button>
              </SectionCard>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <SectionCard
                  className="lg:col-span-5"
                  title={`Roster (${allianceMembers.length})`}
                >
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {allianceMembers.map((m) => (
                      <div key={m.userId} className="py-2 flex items-center justify-between text-xs">
                        <span className="font-semibold text-[var(--text-primary)]">{m.username}</span>
                        <span className="capitalize text-[var(--accent-gold)]">{m.role}</span>
                      </div>
                    ))}
                  </div>
                </SectionCard>

                <SectionCard
                  className="lg:col-span-7"
                  title="Live Firestore Alliance Chat"
                  contentClassName="flex flex-col gap-3"
                >
                  <div
                    data-testid="mp-alliance-chat-log"
                    className="h-72 overflow-y-auto rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] p-3 space-y-2.5"
                  >
                    {allianceMessages.length === 0 ? (
                      <p className="text-xs text-[var(--text-secondary)] text-center py-6">
                        No messages yet. Say hello to your alliance.
                      </p>
                    ) : (
                      allianceMessages.map((entry) => (
                        <div key={entry.id} className="text-xs space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[var(--accent-blue)]">
                              {entry.username}
                            </span>
                            <span className="font-mono-num text-[10px] text-[var(--text-secondary)]">
                              {new Date(entry.createdAtMs).toLocaleTimeString()}
                            </span>
                          </div>
                          <p className="text-[var(--text-primary)] break-words">{entry.text}</p>
                        </div>
                      ))
                    )}
                  </div>
                  <form onSubmit={handleSendChat} className="flex items-center gap-2">
                    <label htmlFor="mp-chat-input" className="sr-only">
                      Alliance chat message
                    </label>
                    <input
                      id="mp-chat-input"
                      type="text"
                      data-testid="mp-chat-input"
                      maxLength={280}
                      placeholder="Coordinate strategies with alliance members..."
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      className="flex-1 min-h-[38px] px-3 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60"
                    />
                    <button
                      type="submit"
                      data-testid="mp-chat-send"
                      disabled={busyAction === 'send_chat' || !chatInput.trim()}
                      className="min-h-[38px] px-3.5 py-2 rounded-lg bg-[var(--accent-blue)] hover:bg-[#52B6F6] disabled:bg-[var(--bg-secondary)] disabled:text-[var(--text-secondary)]/60 text-[#080F20] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Send</span>
                    </button>
                  </form>
                </SectionCard>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 4: FIRESTORE FRIENDS */}
      {subTab === 'social' && (
        <SectionCard
          title="Friends & Invitations"
          contentClassName="space-y-4"
        >
          {!isVerifiedSignedIn ? (
            <EmptyState
              icon={<UserPlus className="w-5 h-5" />}
              title="Friends & Social Network"
              description="Sign in with a verified Firebase account to add friends by username and manage invitations."
            />
          ) : (
            <>
              <form onSubmit={handleFriendRequest} className="flex flex-wrap items-center gap-2 max-w-md">
                <label htmlFor="mp-friend-username" className="sr-only">
                  Friend username
                </label>
                <input
                  id="mp-friend-username"
                  type="text"
                  data-testid="mp-friend-username"
                  placeholder="Add player by exact username..."
                  value={friendUsername}
                  onChange={(e) => setFriendUsername(e.target.value)}
                  className="flex-1 min-w-[200px] min-h-[38px] px-3 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60"
                />
                <button
                  type="submit"
                  data-testid="mp-friend-send-btn"
                  disabled={!friendUsername.trim() || busyAction === 'friend_req'}
                  className="min-h-[38px] px-3.5 py-2 rounded-lg bg-[var(--accent-blue)] hover:bg-[#52B6F6] disabled:bg-[var(--bg-secondary)] disabled:text-[var(--text-secondary)]/60 text-[#080F20] text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  Send Invite
                </button>
              </form>

              {friendRequests.length === 0 ? (
                <EmptyState
                  icon={<UserPlus className="w-5 h-5" />}
                  title="No Friend Connections Yet"
                  description="Send an invite by entering another player's exact username above."
                />
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {friendRequests.map((fr) => {
                    const peerName =
                      fr.direction === 'incoming' ? fr.fromUsername : fr.toUsername;
                    return (
                      <div key={fr.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="font-semibold text-[var(--text-primary)] min-w-0 truncate">
                          {peerName}
                        </div>
                        {fr.status === 'pending' && fr.direction === 'incoming' ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleFriendRespond(fr.id, true)}
                              className="px-2.5 py-1.5 rounded-lg bg-[var(--accent-emerald)] text-[#080F20] font-bold cursor-pointer inline-flex items-center gap-1"
                            >
                              <Check className="w-3 h-3" /> Accept
                            </button>
                            <button
                              type="button"
                              onClick={() => handleFriendRespond(fr.id, false)}
                              className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                            >
                              Decline
                            </button>
                          </div>
                        ) : fr.status === 'pending' ? (
                          <StatusBadge label="Pending Approval" tone="warning" />
                        ) : (
                          <div className="flex items-center gap-3">
                            <StatusBadge label="Connected" tone="positive" />
                            <button
                              type="button"
                              onClick={() => handleFriendRespond(fr.id, false)}
                              className="text-[var(--text-secondary)] hover:text-[var(--status-negative)] cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </SectionCard>
      )}

      {/* SUB-TAB 5: ACCOUNT & CLOUD SAVE SECURITY */}
      {subTab === 'account' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <SectionCard
            className="lg:col-span-6"
            title="Account & Profile Settings"
            contentClassName="space-y-4"
          >
            {!isVerifiedSignedIn || !fb.profile ? (
              <p className="text-xs text-[var(--text-secondary)]">
                Sign in with a verified Firebase account to manage your online identity and Cloud Firestore profile.
              </p>
            ) : (
              <>
                <div className="rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] p-3.5 space-y-1 text-xs">
                  <div className="text-[var(--text-secondary)]">
                    Username:{' '}
                    <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                      {fb.profile.username}
                    </span>
                  </div>
                  <div className="text-[var(--text-secondary)]">
                    Email: <span className="text-[var(--text-primary)]">{fb.user?.email}</span>
                  </div>
                </div>

                <form onSubmit={handleUpdateCompany} className="space-y-3">
                  <div>
                    <label htmlFor="mp-edit-displayname" className="block text-xs text-[var(--text-secondary)] mb-1">
                      Display Name
                    </label>
                    <input
                      id="mp-edit-displayname"
                      type="text"
                      minLength={2}
                      maxLength={40}
                      value={editDisplayName}
                      onChange={(e) => setEditDisplayName(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
                    />
                  </div>
                  <div>
                    <label htmlFor="mp-edit-company" className="block text-xs text-[var(--text-secondary)] mb-1">
                      Corporation Name
                    </label>
                    <input
                      id="mp-edit-company"
                      type="text"
                      minLength={2}
                      maxLength={40}
                      value={editCompanyName}
                      onChange={(e) => setEditCompanyName(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busyAction === 'update_profile'}
                    className="min-h-[38px] px-4 py-2 rounded-lg bg-[var(--accent-blue)] hover:bg-[#52B6F6] text-[#080F20] text-xs font-bold cursor-pointer"
                  >
                    Save Profile Changes
                  </button>
                </form>

                {fb.user?.providerData.some((p) => p.providerId === 'password') && (
                  <div className="pt-3 border-t border-[var(--border-subtle)]">
                    <button
                      type="button"
                      onClick={handleSendProfilePasswordReset}
                      className="w-full min-h-[38px] py-2 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-[var(--accent-blue)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer inline-flex items-center justify-center gap-2"
                    >
                      <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Send Password Reset Email</span>
                    </button>
                  </div>
                )}
              </>
            )}
          </SectionCard>

          <SectionCard
            className="lg:col-span-6"
            title="Cloud Save & Backup Portability"
            contentClassName="space-y-4"
          >
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Your local <code className="text-[var(--accent-emerald)]">business_empire_v2</code> save always stays active. When signed in, your full empire state also syncs to Cloud Firestore with monotonic revision locking so an older browser never silently overwrites newer cloud progress.
            </p>
            <div className="flex flex-wrap gap-2">
              {isVerifiedSignedIn && (
                <>
                  <button
                    type="button"
                    disabled={fb.syncStatus === 'syncing' || !fb.networkOnline}
                    onClick={handleCloudSync}
                    className="min-h-[38px] px-3.5 py-2 rounded-lg bg-[var(--accent-emerald)] hover:bg-[#2FD8A6] text-[#080F20] text-xs font-bold cursor-pointer"
                  >
                    Push Save to Cloud
                  </button>
                  <button
                    type="button"
                    disabled={fb.syncStatus === 'syncing' || busyAction === 'restore_cloud' || !fb.networkOnline}
                    onClick={() =>
                      void runAction('restore_cloud', async () => {
                        await fb.restoreCloudSave();
                        await loadFirestoreSocialData();
                      })
                    }
                    className="min-h-[38px] px-3.5 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-[var(--accent-blue)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
                  >
                    Restore From Cloud
                  </button>
                </>
              )}
              <button
                type="button"
                data-testid="mp-export-account"
                onClick={handleExportLocalSave}
                className="min-h-[38px] px-3.5 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-[var(--accent-blue)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer inline-flex items-center gap-2"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Export Save JSON</span>
              </button>
            </div>
          </SectionCard>
        </div>
      )}

      {/* Confirm Leave Alliance */}
      {confirmLeaveAlliance && currentAlliance && (
        <ConfirmDialog
          title={`Leave [${currentAlliance.tag}] ${currentAlliance.name}?`}
          titleId="leave-alliance-dialog-title"
          subtitle={
            currentAlliance.memberCount <= 1
              ? 'You are the last member — leaving will disband this alliance'
              : 'Remove your corporation from this cooperative alliance'
          }
          testId="confirm-leave-alliance-dialog"
          onClose={() => setConfirmLeaveAlliance(false)}
          accentBorderClass="border-[#F16B75]/45"
          icon={
            <div className="w-11 h-11 rounded-xl bg-[#F16B75]/14 border border-[#F16B75]/35 flex items-center justify-center text-[var(--status-negative)]">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
          }
          footer={
            <>
              <button
                type="button"
                onClick={() => setConfirmLeaveAlliance(false)}
                className="min-h-[42px] px-4 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--bg-secondary)] text-[var(--text-primary)] text-xs font-semibold cursor-pointer"
              >
                Stay in Alliance
              </button>
              <button
                type="button"
                data-testid="confirm-leave-alliance-btn"
                disabled={busyAction === 'leave_alliance'}
                onClick={handleLeaveAlliance}
                className="min-h-[42px] px-4 py-2 rounded-lg bg-[var(--status-negative)] hover:bg-[#F5828B] text-[#080F20] text-xs font-bold cursor-pointer"
              >
                Leave Alliance
              </button>
            </>
          }
        >
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
            You will lose access to alliance chat and member roster until you join or found another alliance.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
