'use client';

import { useState, useEffect, FormEvent } from 'react';
import { Lock, Mail, User, AlertCircle, ArrowRight, Loader2, CheckCircle2 } from 'lucide-react';
import { authenticateWithEmail } from '@/components/auth/authClient';

export default function EmailAuthCard() {
  const [hydrated, setHydrated] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wasDeleted, setWasDeleted] = useState(false);

  useEffect(() => {
    setHydrated(true);
    if (typeof window !== 'undefined' && window.location.search.includes('deleted=1')) {
      setWasDeleted(true);
    }
  }, []);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const formData = new FormData(e.currentTarget);
    const cleanEmail = (email || String(formData.get('email') || '')).trim();
    const resolvedPassword = password || String(formData.get('password') || '');
    const resolvedName = (fullName || String(formData.get('fullName') || '')).trim();

    if (!cleanEmail || !resolvedPassword) {
      setError('Please enter your email address and password.');
      return;
    }
    if (authMode === 'signup' && resolvedPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setIsLoading(true);
    try {
      await authenticateWithEmail({
        mode: authMode,
        email: cleanEmail,
        password: resolvedPassword,
        fullName: resolvedName,
      });
      window.location.assign('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in. Please try again.');
      setIsLoading(false);
    }
  };

  return (
    <div className="relative w-full max-w-md z-10">
      <div className="flex items-center justify-between px-3 py-1.5 mb-4 text-xs bg-zinc-900/90 border border-zinc-800 rounded-md text-zinc-400">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
          <span className="text-zinc-300 font-semibold tracking-wide">
            {authMode === 'signin' ? 'Secure Sign In' : 'Create Your FluxFox Account'}
          </span>
        </div>
        <span className="text-[10px] text-emerald-400 flex items-center gap-1">
          <CheckCircle2 className="w-3 h-3" /> Encrypted
        </span>
      </div>

      <div
        id="fluxfox-login-card"
        data-hydrated={hydrated ? 'true' : 'false'}
        className="bg-zinc-900/95 border border-zinc-800/90 rounded-xl p-6 sm:p-8 shadow-2xl backdrop-blur-xl relative"
      >
        <div className="absolute top-0 left-8 right-8 h-[2px] bg-gradient-to-r from-transparent via-amber-500 to-transparent opacity-80" />

        <div className="flex flex-col items-center mb-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            id="login-logo"
            src="/logo.png"
            alt="FluxFox"
            width={64}
            height={64}
            className="w-16 h-16 rounded-xl object-contain shadow-lg shadow-amber-500/25 mb-4"
          />
          <h1 className="text-xl font-bold text-white tracking-tight">
            {authMode === 'signin' ? 'Welcome back' : 'Create your account'}
          </h1>
          <p className="mt-1 text-sm text-zinc-500 text-center">
            {authMode === 'signin'
              ? 'Sign in to your FluxFox AI Receptionist dashboard'
              : 'Sign up in seconds to test and configure your AI receptionist'}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 mb-6 bg-zinc-950 border border-zinc-800 rounded-lg">
          <button
            id="tab-signin"
            type="button"
            onClick={() => { setAuthMode('signin'); setError(null); }}
            className={`py-2.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
              authMode === 'signin' ? 'bg-zinc-800 text-white shadow' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Sign In
          </button>
          <button
            id="tab-signup"
            type="button"
            onClick={() => { setAuthMode('signup'); setError(null); }}
            className={`py-2.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
              authMode === 'signup' ? 'bg-zinc-800 text-white shadow' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Sign Up
          </button>
        </div>

        {wasDeleted && (
          <div
            id="account-deleted-banner"
            className="mb-4 p-3 rounded-lg bg-emerald-950/60 border border-emerald-500/40 text-xs text-emerald-200 flex items-start gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>Your FluxFox account and personal data have been permanently deleted.</span>
          </div>
        )}

        {error && (
          <div
            id="login-error-alert"
            role="alert"
            className="mb-4 p-3 rounded-lg bg-red-950/70 border border-red-500/50 text-xs text-red-200 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form method="post" onSubmit={handleSubmit} className="space-y-4">
          {authMode === 'signup' && (
            <div>
              <label htmlFor="login-fullname" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Full Name or Business Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-fullname"
                  name="fullName"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full min-h-[44px] bg-zinc-950/80 border border-zinc-800 focus:border-amber-500 focus:outline-none rounded-lg pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-zinc-600"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="login-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full min-h-[44px] bg-zinc-950/80 border border-zinc-800 focus:border-amber-500 focus:outline-none rounded-lg pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-zinc-600"
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="login-password"
                name="password"
                type="password"
                required
                autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={authMode === 'signup' ? 'Create a password (6+ characters)' : 'Enter your password'}
                className="w-full min-h-[44px] bg-zinc-950/80 border border-zinc-800 focus:border-amber-500 focus:outline-none rounded-lg pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-zinc-600"
              />
            </div>
          </div>

          <button
            id="login-submit-button"
            type="submit"
            disabled={isLoading}
            className="w-full min-h-[46px] flex items-center justify-center gap-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-zinc-950 font-bold text-sm py-3 px-6 rounded-lg shadow-lg shadow-amber-500/20 transition-all cursor-pointer disabled:opacity-60"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{authMode === 'signin' ? 'Signing in...' : 'Creating account...'}</span>
              </>
            ) : (
              <>
                <span>{authMode === 'signin' ? 'Sign In to Console' : 'Create FluxFox Account'}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <p className="mt-5 text-center text-[11px] text-zinc-500 leading-relaxed">
          By continuing, you agree to our{' '}
          <a href="/terms" className="text-amber-400 underline">Terms of Use</a> and{' '}
          <a href="/privacy" className="text-amber-400 underline">Privacy Policy</a>.
        </p>
      </div>
    </div>
  );
}
