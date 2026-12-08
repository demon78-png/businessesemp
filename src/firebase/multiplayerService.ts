import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  limitToLast,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { firebaseAuth, firestoreDb, handleFirestoreError, OperationType } from './config';
import {
  buildCloudSaveSummary,
  sanitizeUsernameBase,
} from './cloudSaveHelpers';
import {
  clearPendingFirebaseProfileMetadata,
  loadPendingFirebaseProfileMetadata,
} from './authService';
import type { GameState } from '../types/game';
import type { LeagueId } from '../types/multiplayer';

export interface FirebaseUserProfile {
  uid: string;
  username: string;
  usernameLower: string;
  displayName: string;
  companyName: string;
  allianceId: string;
  allianceTag: string;
  online: boolean;
  lastActiveAtMs: number;
  createdAtMs: number;
}

export interface FirebaseLeaderboardItem {
  uid: string;
  username: string;
  companyName: string;
  league: LeagueId;
  netWorth: number;
  incomePerSec: number;
  businessesOwned: number;
  prestigePoints: number;
  allianceTag: string;
  online: boolean;
}

export interface FirebaseFriendRequestItem {
  id: string;
  fromUserId: string;
  toUserId: string;
  fromUsername: string;
  toUsername: string;
  status: 'pending' | 'accepted';
  direction: 'incoming' | 'outgoing';
}

export interface FirebaseAllianceItem {
  id: string;
  name: string;
  tag: string;
  description: string;
  leaderUserId: string;
  memberCount: number;
}

export interface FirebaseAllianceMemberItem {
  userId: string;
  allianceId: string;
  username: string;
  role: 'leader' | 'member';
}

export interface FirebaseAllianceMessageItem {
  id: string;
  userId: string;
  username: string;
  text: string;
  createdAtMs: number;
}

export function computeFirebaseLeague(netWorth: number): LeagueId {
  if (netWorth >= 100_000_000) return 'diamond';
  if (netWorth >= 5_000_000) return 'platinum';
  if (netWorth >= 250_000) return 'gold';
  if (netWorth >= 25_000) return 'silver';
  return 'bronze';
}

function toMillis(ts: unknown, fallback = Date.now()): number {
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as { toMillis?: unknown }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return fallback;
}

async function resolveAvailableUsername(desiredRaw: string, uid: string): Promise<string> {
  const base = sanitizeUsernameBase(desiredRaw, uid);
  const candidates = [
    base,
    `${base.slice(0, 18)}_${uid.slice(0, 4)}`,
    `tycoon_${uid.slice(0, 10)}`,
  ];

  for (const candidate of candidates) {
    const lower = candidate.toLowerCase();
    const path = `usernames/${lower}`;
    try {
      const snap = await getDoc(doc(firestoreDb, 'usernames', lower));
      if (!snap.exists() || snap.data()?.uid === uid) {
        return candidate;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }
  return `tycoon_${uid.slice(0, 14)}`;
}

export async function ensureVerifiedUserDocuments(
  user: User,
  gameState: GameState
): Promise<FirebaseUserProfile> {
  if (!user.emailVerified) {
    throw new Error('Email verification is required before initializing Firestore player profile.');
  }

  const uid = user.uid;
  const userPath = `users/${uid}`;
  const summary = buildCloudSaveSummary(gameState);
  const league = computeFirebaseLeague(summary.netWorth);

  try {
    const userRef = doc(firestoreDb, 'users', uid);
    const existingSnap = await getDoc(userRef);

    if (existingSnap.exists()) {
      const d = existingSnap.data() as Record<string, unknown>;
      const username = typeof d.username === 'string' ? d.username : sanitizeUsernameBase(user.displayName ?? 'tycoon', uid);
      const usernameLower = typeof d.usernameLower === 'string' ? d.usernameLower : username.toLowerCase();
      const displayName = typeof d.displayName === 'string' ? d.displayName : (user.displayName ?? username).slice(0, 40);
      const companyName = typeof d.companyName === 'string' ? d.companyName : `${displayName} Holdings`.slice(0, 40);
      const allianceId = typeof d.allianceId === 'string' ? d.allianceId : '';
      const allianceTag = typeof d.allianceTag === 'string' ? d.allianceTag : '';

      const batch = writeBatch(firestoreDb);
      batch.update(userRef, {
        online: true,
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const lbRef = doc(firestoreDb, 'leaderboardEntries', uid);
      const lbSnap = await getDoc(lbRef);
      if (lbSnap.exists()) {
        batch.update(lbRef, {
          companyName,
          league,
          netWorth: summary.netWorth,
          incomePerSec: summary.incomePerSec,
          businessesOwned: summary.totalBusinessesOwned,
          prestigePoints: summary.prestigePoints,
          allianceTag,
          online: true,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(lbRef, {
          uid,
          username,
          companyName,
          league,
          netWorth: summary.netWorth,
          incomePerSec: summary.incomePerSec,
          businessesOwned: summary.totalBusinessesOwned,
          prestigePoints: summary.prestigePoints,
          allianceTag,
          online: true,
          isPublic: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      clearPendingFirebaseProfileMetadata();

      return {
        uid,
        username,
        usernameLower,
        displayName,
        companyName,
        allianceId,
        allianceTag,
        online: true,
        lastActiveAtMs: Date.now(),
        createdAtMs: toMillis(d.createdAt),
      };
    }

    const pendingMeta = loadPendingFirebaseProfileMetadata();
    const rawEmailPrefix = (user.email ?? '').split('@')[0] || 'tycoon';
    const desiredName =
      pendingMeta?.username ||
      user.displayName ||
      rawEmailPrefix;

    const username = await resolveAvailableUsername(desiredName, uid);
    const usernameLower = username.toLowerCase();

    const displayNameRaw = (
      pendingMeta?.displayName ||
      user.displayName ||
      username
    ).trim();
    const displayName = (displayNameRaw.length >= 2 ? displayNameRaw : username).slice(0, 40);

    const companyNameRaw = (
      pendingMeta?.companyName ||
      `${displayName} Holdings`
    ).trim();
    const companyName = (companyNameRaw.length >= 2 ? companyNameRaw : `${username} Corp`).slice(0, 40);

    const emailValue = (user.email && user.email.length >= 3 ? user.email : `${uid}@local.user`).slice(0, 160);

    const batch = writeBatch(firestoreDb);
    batch.set(userRef, {
      uid,
      username,
      usernameLower,
      displayName,
      companyName,
      allianceId: '',
      allianceTag: '',
      online: true,
      lastActiveAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(firestoreDb, 'users', uid, 'private', 'info'), {
      uid,
      email: emailValue,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(firestoreDb, 'usernames', usernameLower), {
      uid,
      username,
      usernameLower,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(firestoreDb, 'leaderboardEntries', uid), {
      uid,
      username,
      companyName,
      league,
      netWorth: summary.netWorth,
      incomePerSec: summary.incomePerSec,
      businessesOwned: summary.totalBusinessesOwned,
      prestigePoints: summary.prestigePoints,
      allianceTag: '',
      online: true,
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    clearPendingFirebaseProfileMetadata();

    return {
      uid,
      username,
      usernameLower,
      displayName,
      companyName,
      allianceId: '',
      allianceTag: '',
      online: true,
      lastActiveAtMs: Date.now(),
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function updateFirebasePresence(uid: string, online: boolean): Promise<void> {
  const user = firebaseAuth.currentUser;
  if (!user || user.uid !== uid || !user.emailVerified) return;

  const path = `users/${uid}`;
  try {
    const batch = writeBatch(firestoreDb);
    batch.update(doc(firestoreDb, 'users', uid), {
      online,
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(firestoreDb, 'leaderboardEntries', uid), {
      online,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch {
    // Ignore transient presence errors cleanly during unload/reconnect
    void path;
  }
}

export async function syncFirebaseLeaderboardMetrics(
  uid: string,
  gameState: GameState
): Promise<void> {
  const user = firebaseAuth.currentUser;
  if (!user || user.uid !== uid || !user.emailVerified) return;

  const summary = buildCloudSaveSummary(gameState);
  const league = computeFirebaseLeague(summary.netWorth);
  const path = `leaderboardEntries/${uid}`;

  try {
    await updateDoc(doc(firestoreDb, 'leaderboardEntries', uid), {
      league,
      netWorth: summary.netWorth,
      incomePerSec: summary.incomePerSec,
      businessesOwned: summary.totalBusinessesOwned,
      prestigePoints: summary.prestigePoints,
      online: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateFirebaseCompanyProfile(
  uid: string,
  companyNameRaw: string,
  displayNameRaw?: string
): Promise<void> {
  const companyName = companyNameRaw.trim();
  if (companyName.length < 2 || companyName.length > 40) {
    throw new Error('Company name must be 2–40 characters.');
  }
  const path = `users/${uid}`;
  try {
    const batch = writeBatch(firestoreDb);
    const userUpdates: Record<string, unknown> = {
      companyName,
      updatedAt: serverTimestamp(),
    };
    if (displayNameRaw && displayNameRaw.trim().length >= 2 && displayNameRaw.trim().length <= 40) {
      userUpdates.displayName = displayNameRaw.trim();
    }
    batch.update(doc(firestoreDb, 'users', uid), userUpdates);
    batch.update(doc(firestoreDb, 'leaderboardEntries', uid), {
      companyName,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchFirebaseLeaderboard(
  maxEntries = 50
): Promise<FirebaseLeaderboardItem[]> {
  const path = 'leaderboardEntries';
  try {
    // Query only on isPublic so Firestore's automatic single-field index works without a manual composite index
    const fetchCap = Math.max(maxEntries, 200);
    const q = query(
      collection(firestoreDb, path),
      where('isPublic', '==', true),
      limit(fetchCap)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          uid: String(data.uid ?? d.id),
          username: String(data.username ?? 'player'),
          companyName: String(data.companyName ?? 'Corporation'),
          league: (data.league as LeagueId) ?? 'bronze',
          netWorth: Number(data.netWorth ?? 0),
          incomePerSec: Number(data.incomePerSec ?? 0),
          businessesOwned: Number(data.businessesOwned ?? 0),
          prestigePoints: Number(data.prestigePoints ?? 0),
          allianceTag: String(data.allianceTag ?? ''),
          online: Boolean(data.online),
        };
      })
      .sort((a, b) => b.netWorth - a.netWorth || b.incomePerSec - a.incomePerSec)
      .slice(0, maxEntries);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function sendFirebaseFriendRequest(params: {
  fromUid: string;
  fromUsername: string;
  targetUsername: string;
}): Promise<void> {
  const targetClean = params.targetUsername.trim().toLowerCase();
  if (!targetClean) {
    throw new Error('Enter a player username.');
  }
  if (!/^[a-z0-9_-]{3,24}$/.test(targetClean)) {
    throw new Error('Username must be 3–24 characters using letters, numbers, underscores, or hyphens.');
  }

  const usernamePath = `usernames/${targetClean}`;
  let targetUid = '';
  let resolvedTargetUsername = '';

  try {
    const snap = await getDoc(doc(firestoreDb, 'usernames', targetClean));
    if (!snap.exists()) {
      throw new Error(`No Firebase player found with username "${params.targetUsername.trim()}".`);
    }
    const data = snap.data() as { uid?: string; username?: string };
    targetUid = String(data.uid ?? '');
    resolvedTargetUsername = String(data.username ?? params.targetUsername.trim());
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('No Firebase player found')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, usernamePath);
  }

  if (!targetUid || targetUid === params.fromUid) {
    throw new Error('You cannot send a friend invitation to yourself.');
  }

  const requestId = `${params.fromUid}__${targetUid}`;
  const reqPath = `friendRequests/${requestId}`;
  try {
    const existingList = await fetchFirebaseFriendRequests(params.fromUid);
    const existingRel = existingList.find(
      (r) =>
        (r.fromUserId === params.fromUid && r.toUserId === targetUid) ||
        (r.fromUserId === targetUid && r.toUserId === params.fromUid)
    );
    if (existingRel) {
      throw new Error(
        existingRel.status === 'accepted'
          ? `You are already connected with ${resolvedTargetUsername}.`
          : `A pending friend invitation with ${resolvedTargetUsername} already exists.`
      );
    }

    await addDocOrSetFriendRequest(requestId, {
      fromUserId: params.fromUid,
      toUserId: targetUid,
      fromUsername: params.fromUsername,
      toUsername: resolvedTargetUsername,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.startsWith('You are already connected') ||
        error.message.startsWith('A pending friend invitation'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, reqPath);
  }
}

async function addDocOrSetFriendRequest(
  requestId: string,
  payload: {
    fromUserId: string;
    toUserId: string;
    fromUsername: string;
    toUsername: string;
  }
): Promise<void> {
  await setDoc(doc(firestoreDb, 'friendRequests', requestId), {
    ...payload,
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function fetchFirebaseFriendRequests(
  uid: string
): Promise<FirebaseFriendRequestItem[]> {
  const path = 'friendRequests';
  try {
    const outgoingQ = query(
      collection(firestoreDb, path),
      where('fromUserId', '==', uid),
      limit(50)
    );
    const incomingQ = query(
      collection(firestoreDb, path),
      where('toUserId', '==', uid),
      limit(50)
    );

    const [outSnap, inSnap] = await Promise.all([getDocs(outgoingQ), getDocs(incomingQ)]);
    const items: FirebaseFriendRequestItem[] = [];

    for (const d of outSnap.docs) {
      const data = d.data() as Record<string, unknown>;
      items.push({
        id: d.id,
        fromUserId: String(data.fromUserId ?? ''),
        toUserId: String(data.toUserId ?? ''),
        fromUsername: String(data.fromUsername ?? ''),
        toUsername: String(data.toUsername ?? ''),
        status: data.status === 'accepted' ? 'accepted' : 'pending',
        direction: 'outgoing',
      });
    }

    for (const d of inSnap.docs) {
      const data = d.data() as Record<string, unknown>;
      items.push({
        id: d.id,
        fromUserId: String(data.fromUserId ?? ''),
        toUserId: String(data.toUserId ?? ''),
        fromUsername: String(data.fromUsername ?? ''),
        toUsername: String(data.toUsername ?? ''),
        status: data.status === 'accepted' ? 'accepted' : 'pending',
        direction: 'incoming',
      });
    }

    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function respondFirebaseFriendRequest(
  requestId: string,
  accept: boolean
): Promise<void> {
  const path = `friendRequests/${requestId}`;
  try {
    const ref = doc(firestoreDb, 'friendRequests', requestId);
    if (accept) {
      await updateDoc(ref, {
        status: 'accepted',
        updatedAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(ref);
    }
  } catch (error) {
    handleFirestoreError(error, accept ? OperationType.UPDATE : OperationType.DELETE, path);
  }
}

export async function fetchFirebaseAlliances(): Promise<FirebaseAllianceItem[]> {
  const path = 'alliances';
  try {
    const q = query(collection(firestoreDb, path), where('isPublic', '==', true), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        name: String(data.name ?? 'Alliance'),
        tag: String(data.tag ?? 'ALLY'),
        description: String(data.description ?? ''),
        leaderUserId: String(data.leaderUserId ?? ''),
        memberCount: Number(data.memberCount ?? 1),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchFirebaseAllianceById(
  allianceId: string
): Promise<FirebaseAllianceItem | null> {
  const cleanId = allianceId.trim();
  if (!cleanId || !/^[a-zA-Z0-9_-]{1,128}$/.test(cleanId)) {
    return null;
  }
  const path = `alliances/${cleanId}`;
  try {
    const snap = await getDoc(doc(firestoreDb, 'alliances', cleanId));
    if (!snap.exists()) {
      return null;
    }
    const data = snap.data() as Record<string, unknown>;
    return {
      id: snap.id,
      name: String(data.name ?? 'Alliance'),
      tag: String(data.tag ?? 'ALLY'),
      description: String(data.description ?? ''),
      leaderUserId: String(data.leaderUserId ?? ''),
      memberCount: Number(data.memberCount ?? 1),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createFirebaseAlliance(params: {
  uid: string;
  username: string;
  name: string;
  tag: string;
  description: string;
  currentAllianceId?: string;
}): Promise<FirebaseAllianceItem> {
  if (params.currentAllianceId && params.currentAllianceId.trim().length > 0) {
    throw new Error('Leave your current alliance before founding a new one.');
  }
  const cleanName = params.name.trim();
  const cleanTag = params.tag.trim().toUpperCase();
  const cleanDesc = params.description.trim() || 'Cooperative global syndicate alliance.';

  if (cleanName.length < 3 || cleanName.length > 32) {
    throw new Error('Alliance name must be 3–32 characters.');
  }
  if (!/^[A-Z0-9]{2,5}$/.test(cleanTag)) {
    throw new Error('Alliance tag must be 2–5 uppercase letters or numbers.');
  }

  const allianceRef = doc(collection(firestoreDb, 'alliances'));
  const path = `alliances/${allianceRef.id}`;

  try {
    const batch = writeBatch(firestoreDb);
    batch.set(allianceRef, {
      name: cleanName,
      tag: cleanTag,
      description: cleanDesc.slice(0, 140),
      leaderUserId: params.uid,
      memberCount: 1,
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(firestoreDb, 'alliances', allianceRef.id, 'members', params.uid), {
      userId: params.uid,
      allianceId: allianceRef.id,
      username: params.username,
      role: 'leader',
      joinedAt: serverTimestamp(),
    });
    batch.update(doc(firestoreDb, 'users', params.uid), {
      allianceId: allianceRef.id,
      allianceTag: cleanTag,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(firestoreDb, 'leaderboardEntries', params.uid), {
      allianceTag: cleanTag,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    return {
      id: allianceRef.id,
      name: cleanName,
      tag: cleanTag,
      description: cleanDesc.slice(0, 140),
      leaderUserId: params.uid,
      memberCount: 1,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function joinFirebaseAlliance(params: {
  uid: string;
  username: string;
  allianceId: string;
  allianceTag: string;
  currentAllianceId?: string;
}): Promise<void> {
  if (params.currentAllianceId && params.currentAllianceId.trim().length > 0) {
    throw new Error('Leave your current alliance before joining another one.');
  }
  const path = `alliances/${params.allianceId}`;
  try {
    const batch = writeBatch(firestoreDb);
    batch.update(doc(firestoreDb, 'alliances', params.allianceId), {
      memberCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(firestoreDb, 'alliances', params.allianceId, 'members', params.uid), {
      userId: params.uid,
      allianceId: params.allianceId,
      username: params.username,
      role: 'member',
      joinedAt: serverTimestamp(),
    });
    batch.update(doc(firestoreDb, 'users', params.uid), {
      allianceId: params.allianceId,
      allianceTag: params.allianceTag,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(firestoreDb, 'leaderboardEntries', params.uid), {
      allianceTag: params.allianceTag,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function leaveFirebaseAlliance(params: {
  uid: string;
  allianceId: string;
  memberCount: number;
  leaderUserId: string;
}): Promise<void> {
  if (params.leaderUserId === params.uid && params.memberCount > 1) {
    throw new Error('Alliance leader cannot leave while other members remain in the alliance.');
  }
  const path = `alliances/${params.allianceId}`;
  try {
    const batch = writeBatch(firestoreDb);
    if (params.leaderUserId === params.uid && params.memberCount <= 1) {
      batch.delete(doc(firestoreDb, 'alliances', params.allianceId));
    } else {
      batch.update(doc(firestoreDb, 'alliances', params.allianceId), {
        memberCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    }
    batch.delete(doc(firestoreDb, 'alliances', params.allianceId, 'members', params.uid));
    batch.update(doc(firestoreDb, 'users', params.uid), {
      allianceId: '',
      allianceTag: '',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(firestoreDb, 'leaderboardEntries', params.uid), {
      allianceTag: '',
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchFirebaseAllianceMembers(
  allianceId: string
): Promise<FirebaseAllianceMemberItem[]> {
  const path = `alliances/${allianceId}/members`;
  try {
    const snap = await getDocs(query(collection(firestoreDb, path), limit(25)));
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        userId: String(data.userId ?? d.id),
        allianceId: String(data.allianceId ?? allianceId),
        username: String(data.username ?? 'member'),
        role: data.role === 'leader' ? 'leader' : 'member',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeFirebaseAllianceMessages(
  allianceId: string,
  onMessages: (items: FirebaseAllianceMessageItem[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `alliances/${allianceId}/messages`;
  const q = query(
    collection(firestoreDb, path),
    orderBy('createdAt', 'asc'),
    limitToLast(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: FirebaseAllianceMessageItem[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          userId: String(data.userId ?? ''),
          username: String(data.username ?? 'member'),
          text: String(data.text ?? ''),
          createdAtMs: toMillis(data.createdAt),
        };
      });
      onMessages(list);
    },
    (error) => {
      // Do not throw inside onSnapshot error callback (e.g. when membership ends while leaving alliance)
      if (onError) {
        onError(error);
      }
    }
  );
}

export async function postFirebaseAllianceMessage(params: {
  uid: string;
  username: string;
  allianceId: string;
  text: string;
}): Promise<void> {
  const clean = params.text.trim();
  if (clean.length < 1 || clean.length > 280) {
    throw new Error('Message must be 1–280 characters.');
  }
  const path = `alliances/${params.allianceId}/messages`;
  try {
    await addDoc(collection(firestoreDb, path), {
      userId: params.uid,
      allianceId: params.allianceId,
      username: params.username,
      text: clean,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
