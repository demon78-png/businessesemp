import { getApp, getApps, initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  setPersistence,
  type Auth,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import firebaseAppletConfig from '../../firebase-applet-config.json';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function readEnvOverride(value: string | undefined, fallback: string): string {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;
}

function isUrlLike(value: string | undefined): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim().toLowerCase();
  return trimmed.startsWith('https://') || trimmed.startsWith('http://');
}

const envProjectId = readEnvOverride(import.meta.env.VITE_FIREBASE_PROJECT_ID, '');
const envDatabaseIdRaw = readEnvOverride(import.meta.env.VITE_FIREBASE_DATABASE_ID, '');
const envDatabaseUrlRaw = readEnvOverride(import.meta.env.VITE_FIREBASE_DATABASE_URL, '');

const usingCustomEnvProject =
  envProjectId.length > 0 && envProjectId !== firebaseAppletConfig.projectId;

const resolvedDatabaseUrl = isUrlLike(envDatabaseUrlRaw)
  ? envDatabaseUrlRaw
  : isUrlLike(envDatabaseIdRaw)
    ? envDatabaseIdRaw
    : undefined;

const resolvedFirebaseConfig: FirebaseOptions = {
  apiKey: readEnvOverride(import.meta.env.VITE_FIREBASE_API_KEY, firebaseAppletConfig.apiKey),
  authDomain: readEnvOverride(
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    firebaseAppletConfig.authDomain
  ),
  projectId: envProjectId || firebaseAppletConfig.projectId,
  storageBucket: readEnvOverride(
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    firebaseAppletConfig.storageBucket
  ),
  messagingSenderId: readEnvOverride(
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    firebaseAppletConfig.messagingSenderId
  ),
  appId: readEnvOverride(import.meta.env.VITE_FIREBASE_APP_ID, firebaseAppletConfig.appId),
  ...(resolvedDatabaseUrl ? { databaseURL: resolvedDatabaseUrl } : {}),
};

export const firebaseProjectId: string = resolvedFirebaseConfig.projectId ?? '';

// Prevent Realtime Database URLs accidentally placed in VITE_FIREBASE_DATABASE_ID from breaking Firestore.
export const firebaseDatabaseId: string =
  envDatabaseIdRaw && !isUrlLike(envDatabaseIdRaw)
    ? envDatabaseIdRaw
    : usingCustomEnvProject
      ? '(default)'
      : firebaseAppletConfig.firestoreDatabaseId || '(default)';

export const firebaseApp: FirebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(resolvedFirebaseConfig);

export const firebaseAuth: Auth = getAuth(firebaseApp);

if (typeof window !== 'undefined') {
  void setPersistence(firebaseAuth, browserLocalPersistence).catch(() => {
    // Browser storage may restrict IndexedDB/localStorage in private browsing contexts
  });
}

let dbInstance: Firestore;
try {
  dbInstance = initializeFirestore(
    firebaseApp,
    {
      experimentalAutoDetectLongPolling: true,
      ignoreUndefinedProperties: true,
    },
    firebaseDatabaseId
  );
} catch {
  dbInstance = getFirestore(firebaseApp, firebaseDatabaseId);
}

export const firestoreDb: Firestore = dbInstance;

export interface ConnectionCheckResult {
  online: boolean;
  message: string | null;
}

let bootConnectionPromise: Promise<ConnectionCheckResult> | null = null;

export function testFirestoreConnection(): Promise<ConnectionCheckResult> {
  if (bootConnectionPromise) {
    return bootConnectionPromise;
  }

  bootConnectionPromise = (async () => {
    try {
      await getDocFromServer(doc(firestoreDb, 'test', 'connection'));
      return { online: true, message: null };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.includes('the client is offline')) {
        console.error('Please check your Firebase configuration.');
        return {
          online: false,
          message: 'Firebase Firestore client is offline. Check network connectivity or Firebase config.',
        };
      }
      // Permission denied on synthetic probe proves the Firestore backend responded
      return { online: true, message: null };
    }
  })();

  return bootConnectionPromise;
}

if (typeof window !== 'undefined') {
  void testFirestoreConnection();
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = firebaseAuth.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
