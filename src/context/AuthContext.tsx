import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  type User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { auth, googleProvider, testConnection } from '../lib/firebase';

interface AuthActionResult {
  ok: boolean;
  error?: string;
  needsVerification?: boolean;
}

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  emailProviderDisabled: boolean;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<AuthActionResult>;
  signInWithEmail: (email: string, password: string) => Promise<AuthActionResult>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<AuthActionResult>;
  sendPasswordReset: (email: string) => Promise<AuthActionResult>;
  resendVerification: () => Promise<AuthActionResult>;
  refreshUser: () => Promise<boolean>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function extractAuthCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error && typeof (error as { code: unknown }).code === 'string') {
    return (error as { code: string }).code;
  }
  return '';
}

function mapAuthError(error: unknown): { message: string; emailDisabled: boolean } {
  const code = extractAuthCode(error);
  switch (code) {
    case 'auth/operation-not-allowed':
      return {
        message:
          'Email/Password sign-in is not enabled yet in Firebase Console. Enable it under Authentication -> Sign-in method -> Email/Password, or continue with Google Sign-In.',
        emailDisabled: true,
      };
    case 'auth/email-already-in-use':
      return {
        message: 'An account with this email address already exists. Please sign in instead.',
        emailDisabled: false,
      };
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return {
        message: 'Incorrect email or password. Double-check your credentials and try again.',
        emailDisabled: false,
      };
    case 'auth/user-disabled':
      return {
        message: 'This student account has been disabled. Contact your administrator for help.',
        emailDisabled: false,
      };
    case 'auth/missing-email':
      return {
        message: 'Enter your registered email address first.',
        emailDisabled: false,
      };
    case 'auth/requires-recent-login':
      return {
        message: 'For your security, please sign out and sign in again before completing this action.',
        emailDisabled: false,
      };
    case 'auth/weak-password':
      return {
        message: 'Password is too weak. Use at least 6 characters (8+ with letters and numbers recommended).',
        emailDisabled: false,
      };
    case 'auth/invalid-email':
      return {
        message: 'Enter a valid email address.',
        emailDisabled: false,
      };
    case 'auth/popup-closed-by-user':
      return {
        message: 'Google sign-in popup was closed before completing.',
        emailDisabled: false,
      };
    case 'auth/popup-blocked':
      return {
        message: 'Your browser blocked the sign-in popup. Allow popups for this site and try again.',
        emailDisabled: false,
      };
    case 'auth/too-many-requests':
      return {
        message: 'Too many attempts. Wait a few minutes before trying again.',
        emailDisabled: false,
      };
    case 'auth/network-request-failed':
      return {
        message: 'Network error while reaching Firebase Authentication. Check your connection and retry.',
        emailDisabled: false,
      };
    default:
      return {
        message: error instanceof Error ? error.message : 'Authentication failed. Please try again.',
        emailDisabled: false,
      };
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [emailProviderDisabled, setEmailProviderDisabled] = useState(false);

  useEffect(() => {
    void testConnection();
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<AuthActionResult> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      return { ok: true };
    } catch (error) {
      const mapped = mapAuthError(error);
      setAuthError(mapped.message);
      if (mapped.emailDisabled) setEmailProviderDisabled(true);
      return { ok: false, error: mapped.message };
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string): Promise<AuthActionResult> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
      if (!credential.user.emailVerified) {
        return { ok: true, needsVerification: true };
      }
      return { ok: true };
    } catch (error) {
      const mapped = mapAuthError(error);
      setAuthError(mapped.message);
      if (mapped.emailDisabled) setEmailProviderDisabled(true);
      return { ok: false, error: mapped.message };
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const registerWithEmail = useCallback(
    async (name: string, email: string, password: string): Promise<AuthActionResult> => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const trimmedName = name.trim();
        if (trimmedName) {
          await updateProfile(credential.user, { displayName: trimmedName });
        }
        try {
          await sendEmailVerification(credential.user);
        } catch (verifyError) {
          console.warn('Could not send initial verification email:', verifyError);
        }
        await credential.user.reload();
        setUser(auth.currentUser ? Object.assign(Object.create(Object.getPrototypeOf(auth.currentUser)), auth.currentUser) : credential.user);
        return { ok: true, needsVerification: !credential.user.emailVerified };
      } catch (error) {
        const mapped = mapAuthError(error);
        setAuthError(mapped.message);
        if (mapped.emailDisabled) setEmailProviderDisabled(true);
        return { ok: false, error: mapped.message };
      } finally {
        setAuthBusy(false);
      }
    },
    [],
  );

  const sendPasswordReset = useCallback(async (email: string): Promise<AuthActionResult> => {
    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      const msg = 'Enter a valid email address.';
      setAuthError(msg);
      return { ok: false, error: msg };
    }
    setAuthBusy(true);
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, trimmed);
      return { ok: true };
    } catch (error) {
      const code = extractAuthCode(error);
      // Avoid account enumeration when Firebase returns user-not-found
      if (code === 'auth/user-not-found') {
        return { ok: true };
      }
      const mapped = mapAuthError(error);
      setAuthError(mapped.message);
      if (mapped.emailDisabled) setEmailProviderDisabled(true);
      return { ok: false, error: mapped.message };
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const resendVerification = useCallback(async (): Promise<AuthActionResult> => {
    if (!auth.currentUser) {
      return { ok: false, error: 'No signed-in student account found.' };
    }
    setAuthBusy(true);
    setAuthError(null);
    try {
      await sendEmailVerification(auth.currentUser);
      return { ok: true };
    } catch (error) {
      const mapped = mapAuthError(error);
      setAuthError(mapped.message);
      return { ok: false, error: mapped.message };
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const refreshUser = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    setAuthBusy(true);
    setAuthError(null);
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      const current = auth.currentUser;
      setUser(current ? Object.assign(Object.create(Object.getPrototypeOf(current)), current) : null);
      return Boolean(current?.emailVerified);
    } catch (error) {
      const mapped = mapAuthError(error);
      setAuthError(mapped.message);
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authReady,
      authBusy,
      authError,
      emailProviderDisabled,
      clearAuthError,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      sendPasswordReset,
      resendVerification,
      refreshUser,
      logout,
    }),
    [
      user,
      authReady,
      authBusy,
      authError,
      emailProviderDisabled,
      clearAuthError,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      sendPasswordReset,
      resendVerification,
      refreshUser,
      logout,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
