import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { DASHBOARD_HERO_URL } from '../data/seedData';

type AuthMode = 'signin' | 'register' | 'reset';

function StudyXMark() {
  return (
    <svg width="32" height="32" viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <rect
        x="1"
        y="1"
        width="26"
        height="26"
        rx="7"
        fill="#0F1830"
        stroke="url(#sx-auth-border)"
        strokeWidth="1.5"
      />
      <path d="M8.5 8.5L19.5 19.5" stroke="#3B82F6" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M19.5 8.5L8.5 19.5" stroke="#8B5CF6" strokeWidth="2.4" strokeLinecap="round" />
      <defs>
        <linearGradient id="sx-auth-border" x1="0" y1="0" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3B82F6" />
          <stop offset="1" stopColor="#8B5CF6" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function EmailVerificationGate() {
  const { user, authBusy, authError, resendVerification, refreshUser, logout } = useAuth();
  const [notice, setNotice] = useState('');

  const handleResend = async () => {
    setNotice('');
    const result = await resendVerification();
    if (result.ok) {
      setNotice('Verification email sent. Check your inbox and spam folder.');
    }
  };

  const handleCheck = async () => {
    setNotice('');
    const verified = await refreshUser();
    if (!verified) {
      setNotice('Your email is still unverified. Click the link in your inbox, then try again.');
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#060B18] p-4 text-slate-100 sm:p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0F1830] p-7 sm:p-8">
        <div className="flex items-center gap-3">
          <StudyXMark />
          <div>
            <p className="text-sm font-bold tracking-[0.14em] text-white">STUDY X</p>
            <p className="text-xs text-slate-400">Account verification required</p>
          </div>
        </div>

        <div className="mt-6 flex h-12 w-12 items-center justify-center rounded-xl border border-blue-500/30 bg-blue-500/10 text-blue-400">
          <Mail className="h-6 w-6" />
        </div>

        <h1 className="mt-4 text-xl font-semibold text-white">Verify your student email</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">
          We sent a verification link to{' '}
          <span className="font-medium text-white">{user?.email}</span>. Cloud Firestore security
          rules require a verified email before creating or updating private student records.
        </p>

        {authError && (
          <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
            {authError}
          </div>
        )}
        {notice && (
          <div className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
            {notice}
          </div>
        )}

        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            disabled={authBusy}
            onClick={handleCheck}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#3B82F6] text-sm font-semibold text-white transition-colors hover:bg-[#2563EB] disabled:opacity-60"
          >
            <CheckCircle2 className="h-4 w-4" />
            I&apos;ve Verified — Continue
          </button>
          <button
            type="button"
            disabled={authBusy}
            onClick={handleResend}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#0B1224] text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-60"
          >
            <RefreshCw className="h-4 w-4" />
            Resend Verification Email
          </button>
          <button
            type="button"
            disabled={authBusy}
            onClick={() => void logout()}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-lg text-sm font-medium text-slate-400 transition-colors hover:bg-slate-800/60 hover:text-white disabled:opacity-60"
          >
            <LogOut className="h-4 w-4" />
            Sign Out &amp; Switch Student
          </button>
        </div>
      </div>
    </div>
  );
}

export function AuthPage() {
  const {
    authBusy,
    authError,
    emailProviderDisabled,
    clearAuthError,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    sendPasswordReset,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [heroFailed, setHeroFailed] = useState(false);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setFormError('');
    setResetMessage('');
    clearAuthError();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setResetMessage('');
    clearAuthError();

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFormError('Enter a valid student email address.');
      return;
    }

    if (mode === 'reset') {
      const result = await sendPasswordReset(trimmedEmail);
      if (result.ok) {
        setResetMessage(
          'If an account exists for that email address, a password reset link has been sent. Check your inbox and spam folder.',
        );
      }
      return;
    }

    if (mode === 'register') {
      if (name.trim().length < 2) {
        setFormError('Enter the student full name (at least 2 characters).');
        return;
      }
      if (password.length < 6) {
        setFormError('Password must be at least 6 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setFormError('Passwords do not match.');
        return;
      }
      await registerWithEmail(name, trimmedEmail, password);
    } else {
      if (!password) {
        setFormError('Enter your password.');
        return;
      }
      await signInWithEmail(trimmedEmail, password);
    }
  };

  const activeError = formError || authError;

  return (
    <div className="grid min-h-screen bg-[#060B18] text-slate-100 lg:grid-cols-12">
      {/* Left architectural showcase */}
      <div className="relative hidden overflow-hidden border-r border-slate-800/80 lg:col-span-6 lg:flex lg:flex-col lg:justify-between lg:p-12 xl:col-span-7">
        {!heroFailed ? (
          <img
            src={DASHBOARD_HERO_URL}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setHeroFailed(true)}
            className="absolute inset-0 h-full w-full object-cover opacity-55"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#060B18] via-[#101C3A] to-[#1B1442]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-tr from-[#060B18] via-[#060B18]/85 to-[#060B18]/45" />

        <div className="relative flex items-center gap-3">
          <StudyXMark />
          <div>
            <span className="block text-base font-bold tracking-[0.16em] text-white">STUDY X</span>
            <span className="block text-xs text-blue-300">Learn. Analyse. Improve. Dominate.</span>
          </div>
        </div>

        <div className="relative max-w-xl">
          <h1 className="text-4xl leading-tight font-semibold tracking-tight text-white">
            Isolated academic workspaces for every student.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-300">
            Track board and competitive curricula from Classes 1–12 with independent progress
            audits, timed examinations, study planning, and analytics backed by Firebase
            Authentication and Cloud Firestore.
          </p>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-[#0B1224]/75 p-4 backdrop-blur-sm">
              <ShieldCheck className="h-5 w-5 text-blue-400" />
              <p className="mt-2.5 text-sm font-semibold text-white">Strict Per-Student Isolation</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Firestore security rules lock every profile, audit, exam attempt, and schedule to
                its authenticated owner ID.
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#0B1224]/75 p-4 backdrop-blur-sm">
              <UserCheck className="h-5 w-5 text-violet-400" />
              <p className="mt-2.5 text-sm font-semibold text-white">Multi-Student Concurrency</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Supports 10+ simultaneous students independently without shared global state or
                browser-only storage.
              </p>
            </div>
          </div>
        </div>

        <p className="relative text-xs text-slate-400">
          Universal Education Ecosystem · Classes 1–12 &amp; Competitive Exams
        </p>
      </div>

      {/* Right auth form */}
      <div className="flex flex-col items-center justify-center px-4 py-10 sm:px-8 lg:col-span-6 xl:col-span-5">
        <div className="w-full max-w-md">
          {/* Mobile header */}
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <StudyXMark />
            <div>
              <span className="block text-base font-bold tracking-[0.16em] text-white">STUDY X</span>
              <span className="block text-xs text-blue-300">Learn. Analyse. Improve. Dominate.</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#0F1830] p-6 sm:p-8">
            <div className="flex rounded-lg border border-slate-800 bg-[#0B1224] p-1">
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className={`flex-1 rounded-md py-2 text-sm font-medium transition-colors ${
                  mode === 'signin'
                    ? 'bg-[#3B82F6] text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`flex-1 rounded-md py-2 text-sm font-medium transition-colors ${
                  mode === 'register'
                    ? 'bg-[#3B82F6] text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Create Account
              </button>
            </div>

            <h2 className="mt-6 text-xl font-semibold text-white">
              {mode === 'signin'
                ? 'Sign in to your workspace'
                : mode === 'register'
                  ? 'Register a student account'
                  : 'Reset your password'}
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              {mode === 'signin'
                ? 'Each student account loads only its own Cloud Firestore records.'
                : mode === 'register'
                  ? 'Creates an isolated academic profile secured by Firebase Auth.'
                  : 'Enter your student email to receive a secure Firebase password-reset link.'}
            </p>

            {mode !== 'reset' && (
              <>
                {/* Google Sign-In */}
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void signInWithGoogle()}
                  className="mt-6 flex h-11 w-full items-center justify-center gap-2.5 rounded-lg border border-slate-700 bg-[#0B1224] px-4 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
                >
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                  Continue with Google
                </button>

                <div className="my-5 flex items-center gap-3 text-xs text-slate-500">
                  <div className="h-px flex-1 bg-slate-800" />
                  <span>or use email credentials</span>
                  <div className="h-px flex-1 bg-slate-800" />
                </div>
              </>
            )}

            <form onSubmit={(e) => void handleSubmit(e)} noValidate className={`${mode === 'reset' ? 'mt-5 ' : ''}space-y-4`}>
              {mode === 'register' && (
                <div>
                  <label htmlFor="auth-name" className="mb-1 block text-xs font-medium text-slate-300">
                    Student Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    autoComplete="name"
                    placeholder="e.g. Rohan Verma"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="h-10 w-full rounded-lg border border-slate-700 bg-[#0B1224] px-3 text-sm text-white placeholder-slate-500 focus:border-[#3B82F6] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="mb-1 block text-xs font-medium text-slate-300">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    placeholder="student1@school.edu"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-10 w-full rounded-lg border border-slate-700 bg-[#0B1224] pr-3 pl-9 text-sm text-white placeholder-slate-500 focus:border-[#3B82F6] focus:outline-none"
                  />
                </div>
              </div>

              {mode !== 'reset' && (
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300">
                      Password
                    </label>
                    {mode === 'signin' && (
                      <button
                        type="button"
                        onClick={() => switchMode('reset')}
                        className="text-xs font-medium text-blue-400 hover:text-blue-300 hover:underline"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                      placeholder={mode === 'register' ? 'Minimum 6 characters' : 'Enter password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-10 w-full rounded-lg border border-slate-700 bg-[#0B1224] pr-10 pl-9 text-sm text-white placeholder-slate-500 focus:border-[#3B82F6] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-white"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              )}

              {mode === 'register' && (
                <div>
                  <label htmlFor="auth-confirm" className="mb-1 block text-xs font-medium text-slate-300">
                    Confirm Password
                  </label>
                  <input
                    id="auth-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Re-enter password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="h-10 w-full rounded-lg border border-slate-700 bg-[#0B1224] px-3 text-sm text-white placeholder-slate-500 focus:border-[#3B82F6] focus:outline-none"
                  />
                </div>
              )}

              {activeError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-red-300"
                >
                  {activeError}
                </div>
              )}

              {resetMessage && (
                <div
                  role="status"
                  className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-300"
                >
                  {resetMessage}
                </div>
              )}

              {emailProviderDisabled && (
                <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-amber-200">
                  Tip: Open Firebase Console → Authentication → Sign-in method → enable{' '}
                  <strong>Email/Password</strong> to register multiple test student accounts with
                  email and password.
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="flex h-11 w-full items-center justify-center rounded-lg bg-[#3B82F6] text-sm font-semibold text-white transition-colors hover:bg-[#2563EB] disabled:opacity-60"
              >
                {authBusy
                  ? mode === 'reset'
                    ? 'Sending link...'
                    : 'Authenticating...'
                  : mode === 'signin'
                    ? 'Sign In'
                    : mode === 'register'
                      ? 'Create Student Account'
                      : 'Send Reset Link'}
              </button>

              {mode === 'reset' && (
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="w-full py-1.5 text-center text-xs font-medium text-slate-400 hover:text-white"
                >
                  Back to Sign In
                </button>
              )}
            </form>
          </div>

          <p className="mt-5 text-center text-xs text-slate-500">
            Student data is stored securely in Cloud Firestore, never shared across accounts.
          </p>
        </div>
      </div>
    </div>
  );
}
