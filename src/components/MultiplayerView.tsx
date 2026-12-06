import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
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

const LEAGUE_STYLES: Record<LeagueId, { badge: string; label: string }> = {
  bronze: { badge: 'text-amber-400 border-amber-500/40 bg-amber-500/10', label: 'Bronze' },
  silver: { badge: 'text-slate-200 border-slate-500/40 bg-slate-500/15', label: 'Silver' },
  gold: { badge: 'text-yellow-300 border-yellow-400/50 bg-yellow-400/15', label: 'Gold' },
  platinum: { badge: 'text-cyan-300 border-cyan-400/50 bg-cyan-400/15', label: 'Platinum' },
  diamond: { badge: 'text-emerald-300 border-emerald-400/50 bg-emerald-400/15', label: 'Diamond' },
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

  // Firestore social & multiplayer state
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
      const [lbRows, frRows, allyRows] = await Promise.all([
        fetchFirebaseLeaderboard(50),
        fetchFirebaseFriendRequests(fb.user.uid),
        fetchFirebaseAlliances(),
      ]);
      setLeaderboard(lbRows);
      setFriendRequests(frRows);
      setAlliances(allyRows);
      if (fb.profile?.allianceId) {
        const mems = await fetchFirebaseAllianceMembers(fb.profile.allianceId);
        setAllianceMembers(mems);
      } else {
        setAllianceMembers([]);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load Firestore multiplayer directory.';
      setErrorBanner(msg);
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

  // Live bounded Firestore listener for member-only Alliance Chat
  useEffect(() => {
    if (!fb.user || !fb.emailVerified || !activeAllianceId) {
      setAllianceMessages([]);
      return;
    }

    const unsubscribe = subscribeFirebaseAllianceMessages(
      activeAllianceId,
      (msgs) => setAllianceMessages(msgs),
      (err) => {
        setErrorBanner(err instanceof Error ? err.message : 'Unable to stream alliance chat.');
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

  const handleEventContribute = (eventId: string) => {
    if (!token) return;
    const raw = Number(eventContribInputs[eventId] ?? '50');
    void runAction(`evt_contrib_${eventId}`, async () => {
      const receipt = await multiplayerApi.contributeEvent(token, eventId, raw);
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
    <div className="space-y-5">
      {/* Header + Cloud Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Cloud Profile &amp; Multiplayer
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Firebase authentication, Cloud Firestore save sync, leaderboards, friends, and alliances
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isVerifiedSignedIn && (
            <button
              type="button"
              data-testid="mp-sync-button"
              disabled={busyAction === 'cloud_sync' || !fb.networkOnline}
              onClick={handleCloudSync}
              className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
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
              className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-Tabs */}
      <div
        role="tablist"
        aria-label="Multiplayer sections"
        className="flex items-center gap-1 p-1 rounded-lg bg-[#0A1222] border border-slate-800/80 overflow-x-auto"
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
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              subTab === tab.id
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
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
          className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200 flex items-center justify-between gap-2"
        >
          <span>{errorBanner}</span>
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() => setErrorBanner(null)}
            className="text-rose-300 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {infoBanner && (
        <div
          role="status"
          data-testid="mp-info-banner"
          className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200 flex items-center justify-between gap-2"
        >
          <span>{infoBanner}</span>
          <button
            type="button"
            aria-label="Dismiss notice"
            onClick={() => setInfoBanner(null)}
            className="text-emerald-300 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Email Verification Pending Card */}
      {fb.user && !fb.emailVerified && (
        <section
          data-testid="mp-verify-email-card"
          className="rounded-xl border border-amber-500/40 bg-[#0F192D] p-5 space-y-3"
        >
          <div className="flex items-center gap-2 text-amber-400 text-xs font-semibold uppercase tracking-wider">
            <MailCheck className="w-4 h-4" aria-hidden="true" />
            <span>Email Verification Required</span>
          </div>
          <p className="text-sm text-slate-200">
            Signed in as <span className="font-semibold text-white">{fb.user.email}</span>. Click the verification link sent to your inbox to activate Cloud Firestore save sync, leaderboards, and alliances. Your local single-player progress remains safe.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="mp-check-verified-btn"
              disabled={busyAction === 'verify_check'}
              onClick={handleCheckVerified}
              className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>I&apos;ve Verified — Check Status</span>
            </button>
            <button
              type="button"
              data-testid="mp-resend-verified-btn"
              disabled={busyAction === 'verify_resend'}
              onClick={handleResendVerification}
              className="px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold cursor-pointer"
            >
              Resend Verification Email
            </button>
          </div>
        </section>
      )}

      {/* Firebase Authentication Gate (shown cleanly when signed out) */}
      {!fb.user && (
        <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>Firebase Authentication</span>
            </div>
            <h2 className="font-display text-xl font-bold text-white">
              {authMode === 'register'
                ? 'Create Your Tycoon Account'
                : authMode === 'reset'
                  ? 'Reset Account Password'
                  : 'Sign In for Cloud Save & Online'}
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Sign in with Email/Password or Google to sync your Business Empire to Cloud Firestore, join alliances, add friends, and appear on the live leaderboard. Single-player progression continues seamlessly offline.
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                data-testid="mp-mode-login"
                onClick={() => setAuthMode('login')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                  authMode === 'login'
                    ? 'bg-blue-600 text-white border-blue-500'
                    : 'bg-[#0A1222] text-slate-300 border-slate-800 hover:border-slate-700'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                data-testid="mp-mode-register"
                onClick={() => setAuthMode('register')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                  authMode === 'register'
                    ? 'bg-blue-600 text-white border-blue-500'
                    : 'bg-[#0A1222] text-slate-300 border-slate-800 hover:border-slate-700'
                }`}
              >
                Create Account
              </button>
              <button
                type="button"
                data-testid="mp-mode-reset"
                onClick={() => setAuthMode('reset')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                  authMode === 'reset'
                    ? 'bg-blue-600 text-white border-blue-500'
                    : 'bg-[#0A1222] text-slate-300 border-slate-800 hover:border-slate-700'
                }`}
              >
                Reset Password
              </button>
            </div>

            <div className="pt-2 border-t border-slate-800/70">
              <button
                type="button"
                data-testid="mp-google-signin"
                disabled={busyAction === 'google_auth' || !fb.authReady}
                onClick={handleGoogleLogin}
                className="w-full px-4 py-2 rounded-lg bg-slate-100 hover:bg-white disabled:opacity-60 text-slate-900 text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                <span>{busyAction === 'google_auth' ? 'Connecting Google...' : 'Continue with Google'}</span>
              </button>
            </div>
          </div>

          <form onSubmit={handleFirebaseAuthSubmit} className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className={authMode === 'reset' ? 'sm:col-span-2' : ''}>
              <label htmlFor="mp-email" className="block text-xs text-slate-300 mb-1">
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
                className="w-full px-3 py-2 rounded-lg bg-[#0A1222] border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>

            {authMode !== 'reset' && (
              <div>
                <label htmlFor="mp-password" className="block text-xs text-slate-300 mb-1">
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
                  className="w-full px-3 py-2 rounded-lg bg-[#0A1222] border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>
            )}

            {authMode === 'register' && (
              <>
                <div>
                  <label htmlFor="mp-username" className="block text-xs text-slate-300 mb-1">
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
                    className="w-full px-3 py-2 rounded-lg bg-[#0A1222] border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label htmlFor="mp-displayname" className="block text-xs text-slate-300 mb-1">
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
                    className="w-full px-3 py-2 rounded-lg bg-[#0A1222] border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="mp-company" className="block text-xs text-slate-300 mb-1">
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
                    className="w-full px-3 py-2 rounded-lg bg-[#0A1222] border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </>
            )}

            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-[11px] text-slate-400">
                {authMode === 'login' ? (
                  <button
                    type="button"
                    onClick={() => setAuthMode('reset')}
                    className="text-blue-400 hover:text-blue-300 underline cursor-pointer"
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
                className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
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
        </section>
      )}

      {/* Top KPI Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4 space-y-1">
          <p className="text-xs text-slate-400">Global Leaderboard Rank</p>
          <p data-testid="mp-player-rank" className="font-mono-num text-lg sm:text-xl font-bold text-amber-400">
            {isVerifiedSignedIn && selfRankIndex >= 0
              ? `#${selfRankIndex + 1} / ${leaderboard.length}`
              : isVerifiedSignedIn
                ? 'Syncing...'
                : 'Guest'}
          </p>
          <p className="text-[11px] text-slate-400 truncate">
            {fb.profile ? fb.profile.companyName : 'Sign in for ranked leagues'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4 space-y-1">
          <p className="text-xs text-slate-400">Season Division</p>
          <p className="font-display text-lg sm:text-xl font-bold text-blue-400">
            {LEAGUE_STYLES[currentLeague].label}
          </p>
          <p className="text-[11px] text-slate-400 font-mono-num">
            {fb.profile?.allianceTag ? `Alliance [${fb.profile.allianceTag}]` : 'No Alliance'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4 space-y-1">
          <p className="text-xs text-slate-400">Cloud Save Status</p>
          <p className="font-mono-num text-lg sm:text-xl font-bold text-emerald-400">
            {formatCurrency(localSummary.netWorth)}
          </p>
          <p className="text-[11px] text-slate-400 font-mono-num">
            {fb.syncStatus === 'synced' && fb.cloudRevision !== null
              ? `${formatRate(localSummary.incomePerSec)} · Cloud r${fb.cloudRevision}`
              : fb.syncStatus === 'offline_queued'
                ? 'Offline (saved locally)'
                : `${formatRate(localSummary.incomePerSec)} · Local`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4 space-y-1">
          <p className="text-xs text-slate-400">Firestore Directory</p>
          <p className="font-mono-num text-lg sm:text-xl font-bold text-white">
            {isVerifiedSignedIn
              ? `${leaderboard.length} ${leaderboard.length === 1 ? 'Player' : 'Players'}`
              : 'Private'}
          </p>
          <p className="text-[11px] text-slate-400 font-mono-num">
            {isVerifiedSignedIn
              ? `${onlinePlayersCount} online · ${alliances.length} ${alliances.length === 1 ? 'alliance' : 'alliances'}`
              : 'Sign in to browse'}
          </p>
        </div>
      </section>

      {/* SUB-TAB 1: LEAGUES & SERVER EVENTS */}
      {subTab === 'overview' && (
        <div className="space-y-5">
          {loading && !workspace && (
            <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-6 text-center text-xs text-slate-400">
              Loading server event status...
            </div>
          )}

          {workspace && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
                  <Globe2 className="w-4 h-4 text-blue-400" aria-hidden="true" />
                  <span>Competitive Seasonal Events</span>
                </h2>
                <button
                  type="button"
                  onClick={() => void onRefreshWorkspace()}
                  className="text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
                >
                  Refresh Feed
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {workspace.events.map((evt) => {
                  const pct = Math.min(100, (evt.globalProgress / Math.max(1, evt.targetTotal)) * 100);
                  const remainSec = Math.max(0, Math.floor((evt.endsAt - nowMs) / 1000));
                  const val = eventContribInputs[evt.id] ?? String(evt.minPersonalTarget);

                  return (
                    <div
                      key={evt.id}
                      data-testid={`mp-event-${evt.id}`}
                      className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 space-y-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="font-display text-base font-bold text-white">{evt.title}</h3>
                          <p className="text-xs text-slate-400 mt-0.5">{evt.subtitle}</p>
                        </div>
                        <span className="font-mono-num text-[11px] text-amber-400 whitespace-nowrap inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          {formatDuration(remainSec)} left
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-400">{evt.metricLabel}</span>
                          <span className="font-mono-num text-white font-semibold">
                            {formatCurrency(evt.globalProgress)} / {formatCurrency(evt.targetTotal)} ({pct.toFixed(0)}%)
                          </span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
                          <div
                            className="h-full bg-blue-500 transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs pt-1 border-t border-slate-800/70">
                        <div>
                          <span className="text-slate-400">Your Contribution</span>
                          <div className="font-mono-num font-bold text-slate-100">
                            {formatCurrency(evt.myContribution)} / {formatCurrency(evt.minPersonalTarget)} min
                          </div>
                        </div>
                        <div>
                          <span className="text-slate-400">Completion Grant</span>
                          <div className="font-mono-num font-bold text-emerald-400">
                            +{formatCurrency(evt.rewardCash)} · +{evt.rewardRp} RP
                          </div>
                        </div>
                      </div>

                      {token && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            type="number"
                            min={10}
                            step={10}
                            aria-label={`Contribution amount for ${evt.title}`}
                            value={val}
                            onChange={(e) =>
                              setEventContribInputs((prev) => ({ ...prev, [evt.id]: e.target.value }))
                            }
                            className="w-28 px-2.5 py-1.5 rounded-lg bg-[#0A1222] border border-slate-800 text-xs font-mono-num text-white"
                          />
                          <button
                            type="button"
                            data-testid={`mp-event-contrib-${evt.id}`}
                            disabled={busyAction === `evt_contrib_${evt.id}`}
                            onClick={() => handleEventContribute(evt.id)}
                            className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-colors cursor-pointer"
                          >
                            Contribute Cash
                          </button>
                          <button
                            type="button"
                            data-testid={`mp-event-claim-${evt.id}`}
                            disabled={!evt.canClaim || busyAction === `evt_claim_${evt.id}`}
                            onClick={() => handleEventClaim(evt.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ml-auto ${
                              evt.claimed
                                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
                                : evt.canClaim
                                  ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                                  : 'bg-slate-800/70 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            {evt.claimed ? 'Claimed' : 'Claim Reward'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Competitive Leagues */}
          <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 space-y-3">
            <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" aria-hidden="true" />
              <span>Seasonal League Divisions</span>
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {LEAGUE_DIVISIONS.map((tier) => {
                const isCurrent = currentLeague === tier.id;
                return (
                  <div
                    key={tier.id}
                    className={`rounded-lg border p-3 space-y-1 ${
                      isCurrent
                        ? 'border-blue-500/70 bg-blue-600/15'
                        : 'border-slate-800 bg-[#0A1222]'
                    }`}
                  >
                    <div className="text-xs font-bold text-white">{tier.name}</div>
                    <div className="font-mono-num text-[11px] text-slate-400">
                      Net Worth {formatCurrency(tier.minNetWorth)}+
                    </div>
                    <div className="font-mono-num text-[11px] text-emerald-400">
                      Tier Target {formatCurrency(tier.seasonRewardCash)}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* SUB-TAB 2: FIRESTORE LEADERBOARD */}
      {subTab === 'leaderboard' && (
        <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Cloud Firestore Global Leaderboard
              </h2>
              <p className="text-xs text-slate-400">
                Top verified empires ranked by net worth (live query bounded to top 50)
              </p>
            </div>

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
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    leaderboardScope === scope.id
                      ? 'bg-blue-600 text-white'
                      : 'bg-[#0A1222] text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  {scope.label}
                </button>
              ))}
            </div>
          </div>

          {!isVerifiedSignedIn ? (
            <div className="p-8 text-center text-sm text-slate-400">
              Sign in with a verified Firebase account above to inspect the live leaderboard.
            </div>
          ) : filteredLeaderboard.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              No leaderboard entries match this filter yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-800/80 text-slate-400 text-xs">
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
                <tbody className="divide-y divide-slate-800/70">
                  {filteredLeaderboard.map((entry, idx) => (
                    <tr
                      key={entry.uid}
                      className={entry.uid === myUid ? 'bg-emerald-500/10 text-white' : 'text-slate-200'}
                    >
                      <td className="py-3 px-4 font-mono-num font-bold text-amber-400">
                        #{idx + 1}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-white">
                          {entry.allianceTag ? `[${entry.allianceTag}] ` : ''}
                          {entry.companyName}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="text-slate-200">{entry.username}</span>
                        {entry.online && (
                          <span className="ml-2 text-[11px] font-semibold text-emerald-400">
                            Online
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs capitalize">
                        <span className={LEAGUE_STYLES[entry.league].badge + ' px-2 py-0.5 rounded border text-[11px]'}>
                          {LEAGUE_STYLES[entry.league].label}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num">
                        {entry.businessesOwned.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num text-emerald-400">
                        {formatRate(entry.incomePerSec)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num font-semibold">
                        {formatCurrency(entry.netWorth)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-amber-400">
                        {entry.prestigePoints}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* SUB-TAB 3: FIRESTORE ALLIANCES & REAL-TIME CHAT */}
      {subTab === 'alliances' && (
        <div className="space-y-5">
          {!isVerifiedSignedIn ? (
            <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-8 text-center text-sm text-slate-400">
              Sign in with a verified Firebase account to found or join cooperative alliances.
            </div>
          ) : !currentAlliance ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <section className="lg:col-span-5 rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 space-y-4">
                <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
                  <Handshake className="w-4 h-4 text-amber-400" aria-hidden="true" />
                  <span>Found New Alliance</span>
                </h2>
                <form onSubmit={handleCreateAlliance} className="space-y-3">
                  <div>
                    <label htmlFor="ally-name" className="block text-xs text-slate-300 mb-1">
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
                      className="w-full px-3 py-2 rounded-lg bg-[#0A1222] border border-slate-800 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="ally-tag" className="block text-xs text-slate-300 mb-1">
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
                      className="w-full px-3 py-2 rounded-lg bg-[#0A1222] border border-slate-800 text-sm font-mono-num text-white uppercase"
                    />
                  </div>
                  <div>
                    <label htmlFor="ally-desc" className="block text-xs text-slate-300 mb-1">
                      Charter Summary
                    </label>
                    <input
                      id="ally-desc"
                      type="text"
                      maxLength={140}
                      placeholder="Cooperating across global markets"
                      value={allianceDesc}
                      onChange={(e) => setAllianceDesc(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#0A1222] border border-slate-800 text-sm text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    data-testid="mp-create-alliance-btn"
                    disabled={busyAction === 'create_alliance'}
                    className="w-full py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 text-xs font-bold cursor-pointer"
                  >
                    Create Alliance
                  </button>
                </form>
              </section>

              <section className="lg:col-span-7 rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 space-y-4">
                <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-blue-400" aria-hidden="true" />
                  <span>Active Alliances ({alliances.length})</span>
                </h2>
                {alliances.length === 0 ? (
                  <p className="text-sm text-slate-400 py-6 text-center">
                    No alliances created yet. Found the first alliance on the left.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {alliances.map((ally) => (
                      <div
                        key={ally.id}
                        className="rounded-lg border border-slate-800 bg-[#0A1222] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-white text-sm">
                            [{ally.tag}] {ally.name}
                          </div>
                          <p className="text-xs text-slate-400 truncate mt-0.5">{ally.description}</p>
                          <div className="font-mono-num text-[11px] text-slate-300 mt-1">
                            {ally.memberCount} / 25 members
                          </div>
                        </div>
                        <button
                          type="button"
                          data-testid={`mp-join-alliance-${ally.tag}`}
                          disabled={ally.memberCount >= 25 || busyAction === `join_${ally.id}`}
                          onClick={() => handleJoinAlliance(ally)}
                          className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Join Alliance
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          ) : (
            <div className="space-y-5">
              <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs font-mono-num text-amber-400 font-semibold">
                    COOPERATIVE ALLIANCE · {currentAlliance.memberCount} / 25 MEMBERS
                  </div>
                  <h2 className="font-display text-xl font-bold text-white">
                    [{currentAlliance.tag}] {currentAlliance.name}
                  </h2>
                  <p className="text-xs text-slate-300">{currentAlliance.description}</p>
                </div>

                <button
                  type="button"
                  data-testid="mp-leave-alliance-btn"
                  disabled={busyAction === 'leave_alliance'}
                  onClick={handleLeaveAlliance}
                  className="px-3.5 py-2 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-xs font-semibold cursor-pointer shrink-0"
                >
                  Leave Alliance
                </button>
              </section>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <section className="lg:col-span-5 rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 space-y-3">
                  <h3 className="font-display text-sm font-semibold text-white">
                    Roster ({allianceMembers.length})
                  </h3>
                  <div className="divide-y divide-slate-800/70">
                    {allianceMembers.map((m) => (
                      <div key={m.userId} className="py-2 flex items-center justify-between text-xs">
                        <span className="font-semibold text-white">{m.username}</span>
                        <span className="capitalize text-amber-300">{m.role}</span>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="lg:col-span-7 rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 flex flex-col gap-3">
                  <h3 className="font-display text-sm font-semibold text-white">
                    Live Firestore Alliance Chat
                  </h3>
                  <div
                    data-testid="mp-alliance-chat-log"
                    className="h-72 overflow-y-auto rounded-lg bg-[#0A1222] border border-slate-800 p-3 space-y-2.5"
                  >
                    {allianceMessages.length === 0 ? (
                      <p className="text-xs text-slate-500 text-center py-6">
                        No messages yet. Say hello to your alliance.
                      </p>
                    ) : (
                      allianceMessages.map((entry) => (
                        <div key={entry.id} className="text-xs space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-blue-300">{entry.username}</span>
                            <span className="font-mono-num text-[10px] text-slate-500">
                              {new Date(entry.createdAtMs).toLocaleTimeString()}
                            </span>
                          </div>
                          <p className="text-slate-200 break-words">{entry.text}</p>
                        </div>
                      ))
                    )}
                  </div>
                  <form onSubmit={handleSendChat} className="flex items-center gap-2">
                    <input
                      type="text"
                      data-testid="mp-chat-input"
                      maxLength={280}
                      placeholder="Coordinate strategies with alliance members..."
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-lg bg-[#0A1222] border border-slate-800 text-xs text-white placeholder-slate-500"
                    />
                    <button
                      type="submit"
                      data-testid="mp-chat-send"
                      disabled={busyAction === 'send_chat' || !chatInput.trim()}
                      className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Send</span>
                    </button>
                  </form>
                </section>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 4: FIRESTORE FRIENDS */}
      {subTab === 'social' && (
        <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-blue-400" aria-hidden="true" />
            <span>Friends &amp; Invitations</span>
          </h2>

          {!isVerifiedSignedIn ? (
            <p className="text-sm text-slate-400 py-4">
              Sign in with a verified Firebase account to add friends by username and manage invitations.
            </p>
          ) : (
            <>
              <form onSubmit={handleFriendRequest} className="flex items-center gap-2 max-w-md">
                <input
                  type="text"
                  data-testid="mp-friend-username"
                  placeholder="Add player by exact username..."
                  value={friendUsername}
                  onChange={(e) => setFriendUsername(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-lg bg-[#0A1222] border border-slate-800 text-xs text-white placeholder-slate-500"
                />
                <button
                  type="submit"
                  data-testid="mp-friend-send-btn"
                  disabled={!friendUsername.trim() || busyAction === 'friend_req'}
                  className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Send Invite
                </button>
              </form>

              {friendRequests.length === 0 ? (
                <p className="text-xs text-slate-400 py-4">
                  No friend requests or connections yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-800/70">
                  {friendRequests.map((fr) => {
                    const peerName =
                      fr.direction === 'incoming' ? fr.fromUsername : fr.toUsername;
                    return (
                      <div key={fr.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div className="font-semibold text-white">{peerName}</div>
                        {fr.status === 'pending' && fr.direction === 'incoming' ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleFriendRespond(fr.id, true)}
                              className="px-2.5 py-1 rounded bg-emerald-500 text-slate-950 font-bold cursor-pointer inline-flex items-center gap-1"
                            >
                              <Check className="w-3 h-3" /> Accept
                            </button>
                            <button
                              type="button"
                              onClick={() => handleFriendRespond(fr.id, false)}
                              className="px-2.5 py-1 rounded bg-slate-800 text-slate-300 cursor-pointer"
                            >
                              Decline
                            </button>
                          </div>
                        ) : fr.status === 'pending' ? (
                          <span className="text-amber-400 text-[11px]">Pending Approval</span>
                        ) : (
                          <div className="flex items-center gap-3">
                            <span className="text-emerald-400 font-semibold">Connected</span>
                            <button
                              type="button"
                              onClick={() => handleFriendRespond(fr.id, false)}
                              className="text-slate-400 hover:text-rose-300 cursor-pointer"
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
        </section>
      )}

      {/* SUB-TAB 5: ACCOUNT & CLOUD SAVE SECURITY */}
      {subTab === 'account' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <section className="lg:col-span-6 rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-white">
              Account &amp; Profile Settings
            </h2>

            {!isVerifiedSignedIn || !fb.profile ? (
              <p className="text-xs text-slate-400">
                Sign in with a verified Firebase account to manage your online identity and Cloud Firestore profile.
              </p>
            ) : (
              <>
                <div className="rounded-lg bg-[#0A1222] border border-slate-800 p-3 space-y-1 text-xs">
                  <div className="text-slate-400">
                    Username: <span className="font-mono-num font-semibold text-white">{fb.profile.username}</span>
                  </div>
                  <div className="text-slate-400">
                    Email: <span className="text-slate-200">{fb.user?.email}</span>
                  </div>
                </div>

                <form onSubmit={handleUpdateCompany} className="space-y-3">
                  <div>
                    <label htmlFor="mp-edit-displayname" className="block text-xs text-slate-300 mb-1">
                      Display Name
                    </label>
                    <input
                      id="mp-edit-displayname"
                      type="text"
                      minLength={2}
                      maxLength={40}
                      value={editDisplayName}
                      onChange={(e) => setEditDisplayName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#0A1222] border border-slate-800 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="mp-edit-company" className="block text-xs text-slate-300 mb-1">
                      Corporation Name
                    </label>
                    <input
                      id="mp-edit-company"
                      type="text"
                      minLength={2}
                      maxLength={40}
                      value={editCompanyName}
                      onChange={(e) => setEditCompanyName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#0A1222] border border-slate-800 text-xs text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busyAction === 'update_profile'}
                    className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    Save Profile Changes
                  </button>
                </form>

                {fb.user?.providerData.some((p) => p.providerId === 'password') && (
                  <div className="pt-3 border-t border-slate-800/80">
                    <button
                      type="button"
                      onClick={handleSendProfilePasswordReset}
                      className="w-full py-2 px-3 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-800 text-xs font-semibold text-white cursor-pointer inline-flex items-center justify-center gap-2"
                    >
                      <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Send Password Reset Email</span>
                    </button>
                  </div>
                )}
              </>
            )}
          </section>

          <section className="lg:col-span-6 rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-white">
              Cloud Save &amp; Backup Portability
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Your local <code className="text-emerald-300">business_empire_v2</code> save always stays active. When signed in, your full empire state also syncs to Cloud Firestore with monotonic revision locking so an older browser never silently overwrites newer cloud progress.
            </p>
            <div className="flex flex-wrap gap-2">
              {isVerifiedSignedIn && (
                <>
                  <button
                    type="button"
                    disabled={fb.syncStatus === 'syncing' || !fb.networkOnline}
                    onClick={handleCloudSync}
                    className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer"
                  >
                    Push Save to Cloud
                  </button>
                  <button
                    type="button"
                    disabled={fb.syncStatus === 'syncing' || !fb.networkOnline}
                    onClick={() => void fb.restoreCloudSave()}
                    className="px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer"
                  >
                    Restore From Cloud
                  </button>
                </>
              )}
              <button
                type="button"
                data-testid="mp-export-account"
                onClick={handleExportLocalSave}
                className="px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-800 text-xs font-semibold text-white cursor-pointer inline-flex items-center gap-2"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Export Save JSON</span>
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
