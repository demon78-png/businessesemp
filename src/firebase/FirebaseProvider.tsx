import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  firebaseAuth,
  firebaseDatabaseId,
  firebaseProjectId,
  testFirestoreConnection,
} from './config';
import {
  loadCloudSave,
  loadLocalCloudMeta,
  pushCloudSave,
  saveLocalCloudMeta,
} from './cloudSaveService';
import {
  assessCloudSaveSync,
  buildCloudSaveSummary,
  computeCloudSyncFingerprint,
  type CloudSaveSnapshot,
  type CloudSaveSummary,
} from './cloudSaveHelpers';
import {
  ensureVerifiedUserDocuments,
  syncFirebaseLeaderboardMetrics,
  updateFirebasePresence,
  type FirebaseUserProfile,
} from './multiplayerService';
import { logoutFirebase, refreshAuthUser, resendVerificationEmail } from './authService';
import type { GameState } from '../types/game';

export type CloudSyncStatus =
  | 'local_only'
  | 'needs_verification'
  | 'syncing'
  | 'synced'
  | 'offline_queued'
  | 'conflict'
  | 'error';

export interface CloudConflictState {
  localSummary: CloudSaveSummary;
  localClientSavedAt: number;
  cloudSnapshot: CloudSaveSnapshot;
}

interface FirebaseContextValue {
  authReady: boolean;
  user: User | null;
  emailVerified: boolean;
  networkOnline: boolean;
  firestoreReachable: boolean;
  projectId: string;
  databaseId: string;
  profile: FirebaseUserProfile | null;
  syncStatus: CloudSyncStatus;
  cloudRevision: number | null;
  lastCloudSyncAt: number | null;
  syncError: string | null;
  conflict: CloudConflictState | null;
  syncNow: (state: GameState, forceOverwrite?: boolean) => Promise<boolean>;
  restoreCloudSave: () => Promise<boolean>;
  resolveConflictWithCloud: () => void;
  resolveConflictWithLocal: (state: GameState) => Promise<void>;
  refreshProfile: (state: GameState) => Promise<void>;
  checkEmailVerification: (state: GameState) => Promise<boolean>;
  sendVerification: () => Promise<void>;
  signOutAccount: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

interface FirebaseProviderProps {
  children: React.ReactNode;
  getLatestGameState: () => GameState;
  onRestoreCloudGameState: (state: GameState) => void;
  onNotify?: (msg: string) => void;
}

export function FirebaseProvider({
  children,
  getLatestGameState,
  onRestoreCloudGameState,
  onNotify,
}: FirebaseProviderProps) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [networkOnline, setNetworkOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [firestoreReachable, setFirestoreReachable] = useState(true);
  const [profile, setProfile] = useState<FirebaseUserProfile | null>(null);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('local_only');
  const [cloudRevision, setCloudRevision] = useState<number | null>(null);
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<number | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<CloudConflictState | null>(null);

  const syncingInFlightRef = useRef(false);
  const lastPushedFingerprintRef = useRef<string | null>(null);
  const knownCloudRevRef = useRef<number | null>(null);
  const hydratedUidRef = useRef<string | null>(null);
  const latestStateGetterRef = useRef(getLatestGameState);
  latestStateGetterRef.current = getLatestGameState;
  const restoreCallbackRef = useRef(onRestoreCloudGameState);
  restoreCallbackRef.current = onRestoreCloudGameState;

  useEffect(() => {
    void testFirestoreConnection().then((res) => {
      setFirestoreReachable(res.online);
    });
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      setNetworkOnline(true);
      setSyncStatus((prev) =>
        prev === 'offline_queued' || prev === 'error' ? 'local_only' : prev
      );
      void testFirestoreConnection().then((res) => {
        setFirestoreReachable(res.online);
      });
    };
    const handleOffline = () => {
      setNetworkOnline(false);
      if (firebaseAuth.currentUser?.emailVerified) {
        setSyncStatus('offline_queued');
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const syncNow = useCallback(
    async (state: GameState, forceOverwrite = false): Promise<boolean> => {
      const activeUser = firebaseAuth.currentUser;
      if (!activeUser) {
        setSyncStatus('local_only');
        return false;
      }
      if (!activeUser.emailVerified) {
        setSyncStatus('needs_verification');
        return false;
      }
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('offline_queued');
        return false;
      }
      if (syncingInFlightRef.current) {
        return false;
      }

      const currentFp = computeCloudSyncFingerprint(state);
      if (!forceOverwrite && lastPushedFingerprintRef.current === currentFp && knownCloudRevRef.current !== null) {
        setSyncStatus('synced');
        return true;
      }

      syncingInFlightRef.current = true;
      setSyncStatus('syncing');
      setSyncError(null);

      try {
        const res = await pushCloudSave({
          uid: activeUser.uid,
          state,
          knownCloudRevision: forceOverwrite ? null : knownCloudRevRef.current,
        });
        knownCloudRevRef.current = res.revision;
        lastPushedFingerprintRef.current = res.fingerprint;
        setCloudRevision(res.revision);
        setLastCloudSyncAt(res.clientSavedAt);
        setConflict(null);
        setSyncStatus('synced');

        await syncFirebaseLeaderboardMetrics(activeUser.uid, state);
        return true;
      } catch (err) {
        if (err instanceof Error && err.message === 'CLOUD_REVISION_CONFLICT') {
          const remote = await loadCloudSave(activeUser.uid);
          if (remote) {
            setConflict({
              localSummary: buildCloudSaveSummary(state),
              localClientSavedAt: state.lastSavedAt,
              cloudSnapshot: remote,
            });
            setSyncStatus('conflict');
            return false;
          }
        }
        const msg = err instanceof Error ? err.message : 'Cloud sync failed.';
        setSyncError(msg);
        setSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline_queued' : 'error');
        return false;
      } finally {
        syncingInFlightRef.current = false;
      }
    },
    []
  );

  const hydrateVerifiedAccount = useCallback(
    async (firebaseUser: User) => {
      if (!firebaseUser.emailVerified) {
        setProfile(null);
        setSyncStatus('needs_verification');
        return;
      }
      if (hydratedUidRef.current === firebaseUser.uid) {
        return;
      }

      hydratedUidRef.current = firebaseUser.uid;
      setSyncStatus('syncing');
      setSyncError(null);

      try {
        const localState = latestStateGetterRef.current();
        const userProfile = await ensureVerifiedUserDocuments(firebaseUser, localState);
        setProfile(userProfile);

        const localMeta = loadLocalCloudMeta(firebaseUser.uid);
        const cloudSnap = await loadCloudSave(firebaseUser.uid);

        if (cloudSnap) {
          knownCloudRevRef.current = cloudSnap.revision;
          setCloudRevision(cloudSnap.revision);
          setLastCloudSyncAt(cloudSnap.updatedAtMs);
        } else {
          knownCloudRevRef.current = localMeta?.revision ?? null;
        }

        const decision = assessCloudSaveSync(
          localState,
          cloudSnap,
          localMeta?.revision ?? null
        );

        if (decision === 'in_sync' && cloudSnap) {
          const fp = computeCloudSyncFingerprint(localState);
          lastPushedFingerprintRef.current = fp;
          saveLocalCloudMeta({
            uid: firebaseUser.uid,
            revision: cloudSnap.revision,
            lastSyncedFingerprint: fp,
            lastSyncedAt: Date.now(),
          });
          setSyncStatus('synced');
        } else if (decision === 'pull_cloud' && cloudSnap) {
          restoreCallbackRef.current(cloudSnap.state);
          const fp = computeCloudSyncFingerprint(cloudSnap.state);
          lastPushedFingerprintRef.current = fp;
          knownCloudRevRef.current = cloudSnap.revision;
          saveLocalCloudMeta({
            uid: firebaseUser.uid,
            revision: cloudSnap.revision,
            lastSyncedFingerprint: fp,
            lastSyncedAt: Date.now(),
          });
          setSyncStatus('synced');
          onNotify?.(`Restored cloud save (Revision #${cloudSnap.revision}).`);
        } else if (decision === 'conflict' && cloudSnap) {
          setConflict({
            localSummary: buildCloudSaveSummary(localState),
            localClientSavedAt: localState.lastSavedAt,
            cloudSnapshot: cloudSnap,
          });
          setSyncStatus('conflict');
        } else {
          await syncNow(localState, true);
        }
      } catch (err) {
        hydratedUidRef.current = null;
        const msg = err instanceof Error ? err.message : 'Unable to connect Firebase player profile.';
        setSyncError(msg);
        setSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline_queued' : 'error');
      }
    },
    [onNotify, syncNow]
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(firebaseAuth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        hydratedUidRef.current = null;
        knownCloudRevRef.current = null;
        lastPushedFingerprintRef.current = null;
        setProfile(null);
        setCloudRevision(null);
        setLastCloudSyncAt(null);
        setConflict(null);
        setSyncError(null);
        setSyncStatus('local_only');
        return;
      }

      if (!nextUser.emailVerified) {
        hydratedUidRef.current = null;
        setProfile(null);
        setSyncStatus('needs_verification');
        return;
      }

      void hydrateVerifiedAccount(nextUser);
    });

    return unsubscribe;
  }, [hydrateVerifiedAccount]);

  // Debounced background cloud save when tab is visible and online
  useEffect(() => {
    if (
      !user ||
      !user.emailVerified ||
      !networkOnline ||
      !firestoreReachable ||
      syncStatus === 'conflict' ||
      syncStatus === 'error'
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      if (
        !navigator.onLine ||
        (typeof document !== 'undefined' && document.visibilityState !== 'visible')
      ) {
        return;
      }
      const current = latestStateGetterRef.current();
      const fp = computeCloudSyncFingerprint(current);
      if (lastPushedFingerprintRef.current !== fp) {
        void syncNow(current, false);
      }
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [user, networkOnline, firestoreReachable, syncStatus, syncNow]);

  // Refresh online presence only when returning to an active visible tab
  // (firing Firestore writes on 'hidden' causes Chrome to abort the WebChannel Write XHR during suspension/unload)
  useEffect(() => {
    if (!user || !user.emailVerified) return;
    const uid = user.uid;
    let lastPresencePingAt = Date.now();

    const handleVisibility = () => {
      if (
        document.visibilityState !== 'visible' ||
        (typeof navigator !== 'undefined' && !navigator.onLine)
      ) {
        return;
      }
      const now = Date.now();
      if (now - lastPresencePingAt < 15_000) return;
      lastPresencePingAt = now;
      void updateFirebasePresence(uid, true);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [user]);

  const restoreCloudSave = useCallback(async (): Promise<boolean> => {
    const activeUser = firebaseAuth.currentUser;
    if (!activeUser || !activeUser.emailVerified) return false;

    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const cloudSnap = await loadCloudSave(activeUser.uid);
      if (!cloudSnap) {
        setSyncStatus('synced');
        onNotify?.('No cloud save found yet for this account.');
        return false;
      }
      restoreCallbackRef.current(cloudSnap.state);
      const fp = computeCloudSyncFingerprint(cloudSnap.state);
      lastPushedFingerprintRef.current = fp;
      knownCloudRevRef.current = cloudSnap.revision;
      setCloudRevision(cloudSnap.revision);
      setLastCloudSyncAt(cloudSnap.updatedAtMs);
      setConflict(null);
      saveLocalCloudMeta({
        uid: activeUser.uid,
        revision: cloudSnap.revision,
        lastSyncedFingerprint: fp,
        lastSyncedAt: Date.now(),
      });
      setSyncStatus('synced');
      onNotify?.(`Cloud save restored (Revision #${cloudSnap.revision}).`);
      return true;
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Unable to download cloud save.');
      setSyncStatus('error');
      return false;
    }
  }, [onNotify]);

  const resolveConflictWithCloud = useCallback(() => {
    if (!conflict || !user) return;
    restoreCallbackRef.current(conflict.cloudSnapshot.state);
    const fp = computeCloudSyncFingerprint(conflict.cloudSnapshot.state);
    lastPushedFingerprintRef.current = fp;
    knownCloudRevRef.current = conflict.cloudSnapshot.revision;
    setCloudRevision(conflict.cloudSnapshot.revision);
    setLastCloudSyncAt(conflict.cloudSnapshot.updatedAtMs);
    saveLocalCloudMeta({
      uid: user.uid,
      revision: conflict.cloudSnapshot.revision,
      lastSyncedFingerprint: fp,
      lastSyncedAt: Date.now(),
    });
    setConflict(null);
    setSyncStatus('synced');
    onNotify?.(`Loaded cloud save (Revision #${conflict.cloudSnapshot.revision}).`);
  }, [conflict, onNotify, user]);

  const resolveConflictWithLocal = useCallback(
    async (state: GameState) => {
      setConflict(null);
      await syncNow(state, true);
    },
    [syncNow]
  );

  const refreshProfile = useCallback(
    async (state: GameState) => {
      const activeUser = firebaseAuth.currentUser;
      if (!activeUser || !activeUser.emailVerified) return;
      const updated = await ensureVerifiedUserDocuments(activeUser, state);
      setProfile(updated);
    },
    []
  );

  const checkEmailVerification = useCallback(
    async (_state: GameState): Promise<boolean> => {
      const refreshed = await refreshAuthUser();
      if (!refreshed) return false;
      setUser(refreshed);
      if (refreshed.emailVerified) {
        hydratedUidRef.current = null;
        await hydrateVerifiedAccount(refreshed);
        return true;
      }
      return false;
    },
    [hydrateVerifiedAccount]
  );

  const sendVerification = useCallback(async () => {
    await resendVerificationEmail();
  }, []);

  const signOutAccount = useCallback(async () => {
    const uid = firebaseAuth.currentUser?.uid;
    if (uid && firebaseAuth.currentUser?.emailVerified) {
      await updateFirebasePresence(uid, false);
    }
    await logoutFirebase();
  }, []);

  const value = useMemo<FirebaseContextValue>(
    () => ({
      authReady,
      user,
      emailVerified: Boolean(user?.emailVerified),
      networkOnline,
      firestoreReachable,
      projectId: firebaseProjectId,
      databaseId: firebaseDatabaseId,
      profile,
      syncStatus,
      cloudRevision,
      lastCloudSyncAt,
      syncError,
      conflict,
      syncNow,
      restoreCloudSave,
      resolveConflictWithCloud,
      resolveConflictWithLocal,
      refreshProfile,
      checkEmailVerification,
      sendVerification,
      signOutAccount,
    }),
    [
      authReady,
      user,
      networkOnline,
      firestoreReachable,
      profile,
      syncStatus,
      cloudRevision,
      lastCloudSyncAt,
      syncError,
      conflict,
      syncNow,
      restoreCloudSave,
      resolveConflictWithCloud,
      resolveConflictWithLocal,
      refreshProfile,
      checkEmailVerification,
      sendVerification,
      signOutAccount,
    ]
  );

  return <FirebaseContext.Provider value={value}>{children}</FirebaseContext.Provider>;
}

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider.');
  }
  return ctx;
}
