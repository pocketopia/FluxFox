'use client';

import { useState } from 'react';
import { AlertTriangle, ArrowLeft, Trash2 } from 'lucide-react';

export default function DeleteAccountPage() {
  const [confirmText, setConfirmText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleted, setDeleted] = useState(false);

  async function handleDeleteAccount() {
    if (confirmText.trim().toUpperCase() !== 'DELETE') return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/account/delete', { method: 'POST' });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        throw new Error(data?.error || 'Unable to delete account. Make sure you are signed in.');
      }
      setDeleted(true);
      setTimeout(() => {
        window.location.href = '/login';
      }, 1800);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Account deletion failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-zinc-900/90 border-2 border-red-600/80 shadow-[0_0_35px_rgba(239,68,68,0.25)] rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <a
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-400 hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Console
          </a>
          <span className="px-2.5 py-0.5 rounded bg-red-500/20 border border-red-500/40 text-red-400 text-[10px] font-black uppercase tracking-widest">
            Danger Zone
          </span>
        </div>

        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-red-600/20 border border-red-500/40 text-red-500 shrink-0">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-black text-white tracking-tight">Delete FluxFox Account</h1>
            <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
              Permanently erases your FluxFox operator account, Google Calendar connection tokens, AI receptionist prompt configuration, and call history.
            </p>
          </div>
        </div>

        {deleted ? (
          <div className="p-4 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-xs font-semibold">
            Your account and associated data have been permanently deleted. Redirecting to sign-in...
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 text-[11px] text-zinc-400 leading-relaxed">
              Note: If you have an active Apple ID subscription, also cancel auto-renewal in{' '}
              <strong className="text-zinc-200">iOS Settings → Apple ID → Subscriptions</strong> so Apple does not bill future renewals.
            </div>

            <div>
              <label htmlFor="confirm-delete-input" className="block text-xs font-bold uppercase tracking-wider text-red-400 mb-1.5">
                Type DELETE to confirm permanent erasure
              </label>
              <input
                id="confirm-delete-input"
                type="text"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder="DELETE"
                className="w-full bg-zinc-950 border-2 border-zinc-800 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/40 rounded-lg px-3.5 py-2.5 text-sm font-mono text-white"
              />
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-950/70 border border-red-500/50 text-xs text-red-300">
                {error}
              </div>
            )}

            <button
              type="button"
              disabled={confirmText.trim().toUpperCase() !== 'DELETE' || submitting}
              onClick={handleDeleteAccount}
              className="w-full inline-flex items-center justify-center gap-2 bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white font-black text-xs uppercase tracking-wider py-3.5 px-4 rounded-xl shadow-lg shadow-red-600/30 focus:outline-none focus:ring-4 focus:ring-red-500 transition-all cursor-pointer"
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
