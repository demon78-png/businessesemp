import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { firebaseAuth } from './config';
import { formatCloudErrorMessage } from './cloudSaveHelpers';

export const PENDING_PROFILE_STORAGE_KEY = 'business_empire_pending_fb_profile_v1';

export interface PendingFirebaseProfileMetadata {
  username: string;
  displayName: string;
  companyName: string;
}

export function savePendingFirebaseProfileMetadata(
  meta: PendingFirebaseProfileMetadata
): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(PENDING_PROFILE_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadPendingFirebaseProfileMetadata(): PendingFirebaseProfileMetadata | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingFirebaseProfileMetadata>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      username: typeof parsed.username === 'string' ? parsed.username : '',
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName : '',
      companyName: typeof parsed.companyName === 'string' ? parsed.companyName : '',
    };
  } catch {
    return null;
  }
}

export function clearPendingFirebaseProfileMetadata(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(PENDING_PROFILE_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function validateUsernameInput(raw: string): { ok: true; value: string } | { ok: false; error: string } {
  const clean = raw.trim();
  if (clean.length < 3 || clean.length > 24 || !/^[a-zA-Z0-9_-]+$/.test(clean)) {
    return {
      ok: false,
      error: 'Username must be 3–24 characters using letters, numbers, underscores, or hyphens.',
    };
  }
  return { ok: true, value: clean };
}

export function mapFirebaseAuthError(error: unknown): string {
  return formatCloudErrorMessage(error);
}

export interface RegisterWithEmailInput {
  email: string;
  password: string;
  username: string;
  displayName: string;
  companyName: string;
}

export interface RegisterWithEmailResult {
  user: User;
  verificationSent: boolean;
}

export async function registerWithEmail(
  input: RegisterWithEmailInput
): Promise<RegisterWithEmailResult> {
  const email = input.email.trim();
  const displayName = input.displayName.trim() || input.username.trim();
  const companyName = input.companyName.trim() || `${displayName} Holdings`;
  const usernameCheck = validateUsernameInput(input.username);
  if (!usernameCheck.ok) {
    throw new Error(usernameCheck.error);
  }
  if (!email) {
    throw new Error('Email address is required.');
  }
  if (input.password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }
  if (displayName.length < 2 || displayName.length > 40) {
    throw new Error('Display name must be 2–40 characters.');
  }
  if (companyName.length < 2 || companyName.length > 40) {
    throw new Error('Company name must be 2–40 characters.');
  }

  savePendingFirebaseProfileMetadata({
    username: usernameCheck.value,
    displayName,
    companyName,
  });

  const cred = await createUserWithEmailAndPassword(firebaseAuth, email, input.password);
  await updateProfile(cred.user, { displayName });

  let verificationSent = false;
  try {
    await sendEmailVerification(cred.user);
    verificationSent = true;
  } catch {
    verificationSent = false;
  }

  return { user: cred.user, verificationSent };
}

export async function loginWithEmail(email: string, password: string): Promise<User> {
  const cleanEmail = email.trim();
  if (!cleanEmail || !password) {
    throw new Error('Enter both email and password.');
  }
  const cred = await signInWithEmailAndPassword(firebaseAuth, cleanEmail, password);
  return cred.user;
}

export async function loginWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(firebaseAuth, provider);
  return cred.user;
}

export async function sendPasswordReset(email: string): Promise<void> {
  const cleanEmail = email.trim();
  if (!cleanEmail) {
    throw new Error('Enter your account email to receive a password reset link.');
  }
  await sendPasswordResetEmail(firebaseAuth, cleanEmail);
}

export async function resendVerificationEmail(): Promise<void> {
  const user = firebaseAuth.currentUser;
  if (!user) {
    throw new Error('Sign in first to resend a verification email.');
  }
  await sendEmailVerification(user);
}

export async function refreshAuthUser(): Promise<User | null> {
  const user = firebaseAuth.currentUser;
  if (!user) return null;
  await user.reload();
  if (user.emailVerified) {
    await user.getIdToken(true);
  }
  return firebaseAuth.currentUser;
}

export async function logoutFirebase(): Promise<void> {
  await signOut(firebaseAuth);
}
