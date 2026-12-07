'use client';

import { useEffect, useState } from 'react';
import { ShieldAlert, CheckCircle2, Lock, ExternalLink, XCircle } from 'lucide-react';

export const AI_CONSENT_STORAGE_KEY = 'fluxfox_ai_data_consent_v1';

export function hasGrantedAiConsent(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(AI_CONSENT_STORAGE_KEY) === 'granted';
  } catch {
    return false;
  }
}

export function setAiConsentState(granted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (granted) {
      window.localStorage.setItem(AI_CONSENT_STORAGE_KEY, 'granted');
    } else {
      window.localStorage.removeItem(AI_CONSENT_STORAGE_KEY);
    }
    window.dispatchEvent(new CustomEvent('fluxfox-ai-consent-updated', { detail: { granted } }));
  } catch {}
}

export interface AiDataConsentModalProps {
  isOpen: boolean;
  onApprove: () => void;
  onDecline: () => void;
}

export function AiDataConsentModal({ isOpen, onApprove, onDecline }: AiDataConsentModalProps) {
  const [checked, setChecked] = useState(true);

  if (!isOpen) return null;

  return (
    <div
      id="ai-data-consent-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-consent-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
    >
      <div className="max-w-lg w-full bg-zinc-950 border-2 border-red-600 shadow-[0_0_45px_rgba(239,68,68,0.35)] rounded-2xl p-6 space-y-4 text-zinc-100 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start gap-3 border-b border-zinc-800 pb-3">
          <div className="p-2.5 rounded-xl bg-red-600/20 border border-red-500/50 text-red-400 shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <span className="px-2 py-0.5 rounded bg-red-500/20 border border-red-500/40 text-red-300 text-[10px] font-black uppercase tracking-widest">
              Permission Required Before AI Processing
            </span>
            <h2 id="ai-consent-title" className="text-lg font-black text-white mt-1">
              Third-Party AI Data Sharing &amp; Permission
            </h2>
          </div>
        </div>

        <p className="text-xs text-zinc-300 leading-relaxed">
          Before FluxFox generates your AI receptionist prompt or deploys your live voice assistant, please review and
          authorize how your data is transmitted to our third-party AI and telephony processors:
        </p>

        <div className="space-y-3 text-xs">
          <div className="p-3.5 rounded-xl bg-zinc-900/90 border border-red-500/40 space-y-1.5">
            <p className="font-black text-amber-400 uppercase tracking-wider text-[11px]">
              1. What Data Will Be Sent
            </p>
            <ul className="list-disc list-inside space-y-1 text-zinc-300">
              <li>
                <strong className="text-white">Business Profile Inputs:</strong> Your company name, trade/industry,
                optional business street address, and custom system prompt instructions.
              </li>
              <li>
                <strong className="text-white">Live Call Audio &amp; Transcripts:</strong> Inbound caller voice audio,
                generated call transcripts, caller phone numbers, and appointment requests.
              </li>
              <li>
                <strong className="text-white">Calendar Availability:</strong> Free/busy appointment slots from your
                connected Google Calendar when booking customer appointments.
              </li>
            </ul>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-900/90 border border-amber-500/40 space-y-1.5">
            <p className="font-black text-amber-400 uppercase tracking-wider text-[11px]">
              2. Who Your Data Is Sent To (Third-Party AI &amp; Subprocessors)
            </p>
            <ul className="list-disc list-inside space-y-1 text-zinc-300">
              <li>
                <strong className="text-white">Vapi (vapi.ai):</strong> Real-time voice AI orchestration, speech-to-text
                transcription, and neural voice synthesis.
              </li>
              <li>
                <strong className="text-white">OpenAI (openai.com) &amp; Google Gemini:</strong> Large Language Model
                (LLM) natural language processing used to configure receptionist prompts and answer caller questions.
              </li>
              <li>
                <strong className="text-white">Twilio (twilio.com):</strong> Business phone number routing, voice call
                transport, and SMS appointment confirmations.
              </li>
              <li>
                <strong className="text-white">Google Calendar API:</strong> Creating and checking appointment events on
                your behalf.
              </li>
            </ul>
          </div>

          <div className="p-3 rounded-xl bg-zinc-900/60 border border-zinc-800 text-[11px] text-zinc-400 leading-relaxed">
            <strong className="text-zinc-200">Equal Data Protection Guarantee:</strong> All third-party AI providers
            listed above are contractually and technically bound to provide the same or equal protection of your
            personal data as FluxFox. Your data is encrypted in transit (TLS), is never sold, and is never used to
            train public third-party AI models. Review full details in our{' '}
            <a href="/privacy" className="text-amber-400 underline font-semibold inline-flex items-center gap-0.5">
              Privacy Policy <ExternalLink className="w-3 h-3" />
            </a>
            .
          </div>
        </div>

        <label className="flex items-start gap-2.5 p-3 rounded-xl bg-zinc-900 border border-zinc-700 cursor-pointer select-none">
          <input
            id="ai-consent-checkbox"
            type="checkbox"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
            className="mt-0.5 w-4 h-4 accent-red-600 rounded"
          />
          <span className="text-xs text-zinc-200 font-medium leading-snug">
            I understand what data is sent and who receives it, and I give my permission for FluxFox to share this data
            with Vapi, OpenAI, Google Gemini, Twilio, and Google Calendar to operate my AI receptionist.
          </span>
        </label>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            id="ai-consent-approve-button"
            type="button"
            disabled={!checked}
            onClick={() => {
              setAiConsentState(true);
              onApprove();
            }}
            className="flex-1 min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-red-600 to-amber-500 hover:from-red-500 hover:to-amber-400 disabled:opacity-40 text-white font-black text-xs uppercase tracking-wider border border-white/30 shadow-lg cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            I Consent &amp; Allow AI Data Sharing
          </button>
          <button
            id="ai-consent-decline-button"
            type="button"
            onClick={() => {
              setAiConsentState(false);
              onDecline();
            }}
            className="min-h-[46px] px-4 flex items-center justify-center gap-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 font-bold text-xs uppercase tracking-wider cursor-pointer"
          >
            <XCircle className="w-4 h-4 text-red-400" />
            Decline
          </button>
        </div>
      </div>
    </div>
  );
}

export function AiConsentStatusBanner({ onRequestReview }: { onRequestReview: () => void }) {
  const [granted, setGranted] = useState(false);

  useEffect(() => {
    setGranted(hasGrantedAiConsent());
    const sync = () => setGranted(hasGrantedAiConsent());
    window.addEventListener('fluxfox-ai-consent-updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('fluxfox-ai-consent-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return (
    <div
      id="ai-consent-status-bar"
      className={`w-full max-w-full overflow-hidden p-3.5 rounded-xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
        granted
          ? 'bg-zinc-950/90 border-emerald-500/50 text-zinc-200'
          : 'bg-red-950/40 border-red-500/80 text-zinc-100'
      }`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        {granted ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
        ) : (
          <Lock className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
        )}
        <div>
          <p className="font-bold text-white">
            Third-Party AI Data Sharing Permission:{' '}
            <span className={granted ? 'text-emerald-400' : 'text-amber-400'}>
              {granted ? 'GRANTED (Vapi, OpenAI, Google Gemini & Twilio)' : 'PERMISSION REQUIRED BEFORE AI USE'}
            </span>
          </p>
          <p className="text-[11px] text-zinc-400 mt-0.5">
            Discloses what business &amp; caller data is sent to Vapi, OpenAI, Google Gemini, and Twilio before AI
            processing.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onRequestReview}
          className="px-3 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-amber-500/60 text-amber-300 font-bold text-[11px] uppercase tracking-wider cursor-pointer"
        >
          {granted ? 'Review Disclosure' : 'Review & Grant Permission'}
        </button>
        {granted && (
          <button
            type="button"
            onClick={() => setAiConsentState(false)}
            className="px-3 py-2 rounded-lg bg-red-950/70 hover:bg-red-900/70 border border-red-500/60 text-red-200 font-bold text-[11px] uppercase tracking-wider cursor-pointer"
          >
            Revoke
          </button>
        )}
      </div>
    </div>
  );
}
