'use client';

import { useState } from 'react';
import { AlertTriangle, ArrowLeft, Trash2, CheckCircle2 } from 'lucide-react';
import { AI_CONSENT_STORAGE_KEY } from '@/components/dashboard/AiDataConsentModal';

export default function DeleteAccountPage() {
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleted, setDeleted] = useState(false);

  const isConfirmed = confirmChecked || confirmText.trim().toUpperCase() === 'DELETE';

  async function handleDeleteAccount() {
    if (!isConfirmed || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/account/delete', { method: 'POST' });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        throw new Error(data?.error || 'Unable to delete account. Make sure you are signed in.');
      }
      try {
        window.localStorage.removeItem(AI_CONSENT_STORAGE_KEY);
        window.sessionStorage.removeItem('fluxfox-onboarding-draft-v1');
      } catch {}
      setDeleted(true);
      setTimeout(() => {
        window.location.href = '/login?deleted=1';
      }, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Account deletion failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-zinc-900/95 border-2 border-red-600 shadow-[0_0_40px_rgba(239,68,68,0.3)] rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <a
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-400 hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Console
          </a>
          <span className="px-2.5 py-0.5 rounded bg-red-500/20 border border-red-500/40 text-red-400 text-[10px] font-black uppercase tracking-widest">
            Permanent Account Deletion
          </span>
        </div>

        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-red-600/20 border border-red-500/40 text-red-500 shrink-0">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-black text-white tracking-tight">Delete FluxFox Account</h1>
            <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
              Permanently erases your FluxFox operator account, Google Calendar connection tokens, AI receptionist
              prompt configuration, and call history. This action cannot be undone.
            </p>
          </div>
        </div>

        {deleted ? (
          <div
            id="account-deleted-confirmation"
            className="p-4 rounded-xl bg-emerald-950/70 border-2 border-emerald-500 text-emerald-200 text-xs font-bold flex items-start gap-2.5"
          >
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <div>
              <p className="text-sm font-black text-white">Account Permanently Deleted</p>
              <p className="mt-0.5">
                Your FluxFox account and all associated personal data have been permanently erased. Redirecting to
                sign-in...
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 text-[11px] text-zinc-400 leading-relaxed">
              Note: If you have an active Apple ID subscription, you can also manage or cancel auto-renewal in{' '}
              <strong className="text-zinc-200">iOS Settings &rarr; Apple ID &rarr; Subscriptions</strong>.
            </div>

            <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-zinc-950 border-2 border-red-500/50 cursor-pointer select-none">
              <input
                id="confirm-delete-checkbox"
                type="checkbox"
                checked={confirmChecked}
                onChange={(e) => setConfirmChecked(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-red-600 rounded"
              />
              <span className="text-xs text-zinc-200 font-semibold leading-snug">
                I understand that deleting my account permanently erases my FluxFox profile, AI receptionist settings,
                and stored data.
              </span>
            </label>

            <div>
              <label htmlFor="confirm-delete-input" className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                Or type DELETE below to confirm
              </label>
              <input
                id="confirm-delete-input"
                type="text"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder="DELETE"
                className="w-full bg-zinc-950 border-2 border-zinc-800 focus:border-red-500 focus:outline-none rounded-lg px-3.5 py-2.5 text-sm text-white font-mono"
              />
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-950/70 border border-red-500/50 text-xs text-red-300">
                {error}
              </div>
            )}

            <button
              id="confirm-permanent-delete-button"
              type="button"
              disabled={!isConfirmed || submitting}
              onClick={handleDeleteAccount}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white font-black text-xs uppercase tracking-wider rounded-xl border border-white/25 shadow-lg cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              {submitting ? 'Permanently Erasing Account...' : 'Permanently Delete My Account'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
