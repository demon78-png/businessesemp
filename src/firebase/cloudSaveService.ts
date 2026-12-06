import { doc, getDoc, serverTimestamp, setDoc, updateDoc, type Timestamp } from 'firebase/firestore';
import { firebaseAuth, firestoreDb, handleFirestoreError, OperationType } from './config';
import {
  buildCloudSavePayload,
  computeCloudSyncFingerprint,
  parseAndValidateCloudSave,
  type CloudSaveSnapshot,
} from './cloudSaveHelpers';
import type { GameState } from '../types/game';

const CLOUD_SAVE_META_KEY = 'business_empire_cloud_meta_v1';

export interface LocalCloudSyncMeta {
  uid: string;
  revision: number;
  lastSyncedFingerprint: string;
  lastSyncedAt: number;
}

export function loadLocalCloudMeta(uid: string): LocalCloudSyncMeta | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CLOUD_SAVE_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalCloudSyncMeta>;
    if (!parsed || parsed.uid !== uid || typeof parsed.revision !== 'number') {
      return null;
    }
    return {
      uid: parsed.uid,
      revision: parsed.revision,
      lastSyncedFingerprint:
        typeof parsed.lastSyncedFingerprint === 'string' ? parsed.lastSyncedFingerprint : '',
      lastSyncedAt: typeof parsed.lastSyncedAt === 'number' ? parsed.lastSyncedAt : 0,
    };
  } catch {
    return null;
  }
}

export function saveLocalCloudMeta(meta: LocalCloudSyncMeta): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CLOUD_SAVE_META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota issues
  }
}

export async function loadCloudSave(uid: string): Promise<CloudSaveSnapshot | null> {
  const path = `users/${uid}/saves/empire`;
  try {
    const ref = doc(firestoreDb, 'users', uid, 'saves', 'empire');
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      return null;
    }
    const data = snap.data();
    return parseAndValidateCloudSave(data);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function pushCloudSave(params: {
  uid: string;
  state: GameState;
  knownCloudRevision: number | null;
}): Promise<{ revision: number; fingerprint: string; clientSavedAt: number }> {
  const user = firebaseAuth.currentUser;
  if (!user || user.uid !== params.uid || !user.emailVerified) {
    throw new Error('Verified Firebase session required before writing cloud saves.');
  }

  const path = `users/${params.uid}/saves/empire`;
  const ref = doc(firestoreDb, 'users', params.uid, 'saves', 'empire');
  const nowMs = Date.now();
  const fingerprint = computeCloudSyncFingerprint(params.state);

  try {
    // Always verify remote revision first when known revision is uncertain so stale devices never fail silently
    const remoteSnap = await getDoc(ref);
    if (!remoteSnap.exists()) {
      const payload = buildCloudSavePayload({
        ownerId: params.uid,
        state: params.state,
        nextRevision: 1,
        clientSavedAt: nowMs,
      });

      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      saveLocalCloudMeta({
        uid: params.uid,
        revision: 1,
        lastSyncedFingerprint: fingerprint,
        lastSyncedAt: nowMs,
      });

      return { revision: 1, fingerprint, clientSavedAt: nowMs };
    }

    const remoteData = remoteSnap.data() as {
      revision?: number;
      createdAt?: Timestamp;
    };
    const remoteRevision =
      typeof remoteData.revision === 'number' && Number.isFinite(remoteData.revision)
        ? Math.floor(remoteData.revision)
        : 0;

    if (
      params.knownCloudRevision !== null &&
      remoteRevision > params.knownCloudRevision
    ) {
      throw new Error('CLOUD_REVISION_CONFLICT');
    }

    const nextRevision = remoteRevision + 1;
    const payload = buildCloudSavePayload({
      ownerId: params.uid,
      state: params.state,
      nextRevision,
      clientSavedAt: nowMs,
    });

    await updateDoc(ref, {
      revision: payload.revision,
      schemaVersion: payload.schemaVersion,
      clientSavedAt: payload.clientSavedAt,
      summary: payload.summary,
      state: payload.state,
      updatedAt: serverTimestamp(),
    });

    saveLocalCloudMeta({
      uid: params.uid,
      revision: nextRevision,
      lastSyncedFingerprint: fingerprint,
      lastSyncedAt: nowMs,
    });

    return { revision: nextRevision, fingerprint, clientSavedAt: nowMs };
  } catch (error) {
    if (error instanceof Error && error.message === 'CLOUD_REVISION_CONFLICT') {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
