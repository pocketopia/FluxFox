'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ShieldAlert, CheckCircle2, Lock, ExternalLink, XCircle } from 'lucide-react';

export const AI_CONSENT_STORAGE_KEY = 'fluxfox_ai_data_consent_v1';

let memoryAiConsentGranted = false;

export function hasGrantedAiConsent(): boolean {
  if (memoryAiConsentGranted) return true;
  if (typeof window === 'undefined') return false;
  try {
    const granted = window.localStorage.getItem(AI_CONSENT_STORAGE_KEY) === 'granted';
    if (granted) memoryAiConsentGranted = true;
    return granted;
  } catch {
    return memoryAiConsentGranted;
  }
}

export function setAiConsentState(granted: boolean): void {
  memoryAiConsentGranted = granted;
  if (typeof window === 'undefined') return;
  try {
    if (granted) {
      window.localStorage.setItem(AI_CONSENT_STORAGE_KEY, 'granted');
    } else {
      window.localStorage.removeItem(AI_CONSENT_STORAGE_KEY);
    }
  } catch {}
  try {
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
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setChecked(true);
    }
  }, [isOpen]);

  if (!isOpen || !mounted) return null;

  const handleApproveClick = () => {
    if (!checked) return;
    setAiConsentState(true);
    onApprove();
  };

  const handleDeclineClick = () => {
    setAiConsentState(false);
    onDecline();
  };

  const modalNode = (
    <div
      id="ai-data-consent-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-consent-title"
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 bg-black/90 backdrop-blur-md overflow-y-auto"
    >
      <div className="max-w-lg w-full bg-zinc-950 border-2 border-red-600 shadow-[0_0_55px_rgba(239,68,68,0.4)] rounded-2xl p-5 sm:p-7 space-y-5 text-zinc-100 max-h-[88vh] overflow-y-auto my-auto">
        <div className="flex items-start gap-3.5 border-b border-zinc-800 pb-4">
          <div className="p-3 rounded-xl bg-red-600/20 border border-red-500/50 text-red-400 shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="min-w-0 space-y-1.5">
            <span className="inline-block px-2.5 py-1 rounded-md bg-red-500/20 border border-red-500/40 text-red-300 text-[10px] font-black uppercase tracking-widest">
              Permission Required
            </span>
            <h2 id="ai-consent-title" className="text-lg sm:text-xl font-black text-white leading-snug">
              Third-Party AI Data Sharing &amp; Permission
            </h2>
          </div>
        </div>

        <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
          Before FluxFox generates your AI receptionist prompt or deploys your live voice assistant, please review and
          authorize how your data is transmitted to our third-party AI and telephony processors:
        </p>

        <div className="space-y-3.5 text-xs">
          <div className="p-4 rounded-xl bg-zinc-900/90 border border-red-500/40 space-y-2">
            <p className="font-black text-amber-400 uppercase tracking-wider text-[11px]">
              1. What Data Will Be Sent
            </p>
            <ul className="list-disc list-outside pl-4 space-y-1.5 text-zinc-300 leading-relaxed">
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

          <div className="p-4 rounded-xl bg-zinc-900/90 border border-amber-500/40 space-y-2">
            <p className="font-black text-amber-400 uppercase tracking-wider text-[11px]">
              2. Who Your Data Is Sent To (Third-Party AI &amp; Subprocessors)
            </p>
            <ul className="list-disc list-outside pl-4 space-y-1.5 text-zinc-300 leading-relaxed">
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

          <div className="p-4 rounded-xl bg-zinc-900/60 border border-zinc-800 text-[11px] text-zinc-400 leading-relaxed">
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

        <label
          htmlFor="ai-consent-checkbox"
          className="flex items-start gap-3 p-4 rounded-xl bg-zinc-900 border border-zinc-700 cursor-pointer select-none"
        >
          <input
            id="ai-consent-checkbox"
            type="checkbox"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
            className="mt-0.5 w-5 h-5 accent-red-600 rounded shrink-0"
          />
          <span className="text-xs sm:text-sm text-zinc-200 font-medium leading-relaxed">
            I understand what data is sent and who receives it, and I give my permission for FluxFox to share this data
            with Vapi, OpenAI, Google Gemini, Twilio, and Google Calendar to operate my AI receptionist.
          </span>
        </label>

        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <button
            id="ai-consent-approve-button"
            type="button"
            disabled={!checked}
            onClick={handleApproveClick}
            className="flex-1 min-h-[52px] px-5 py-3 flex items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-red-600 to-amber-500 hover:from-red-500 hover:to-amber-400 active:scale-[0.99] disabled:opacity-40 text-white font-black text-xs sm:text-sm uppercase tracking-wider border border-white/30 shadow-lg cursor-pointer touch-manipulation"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>I Consent &amp; Allow AI Sharing</span>
          </button>
          <button
            id="ai-consent-decline-button"
            type="button"
            onClick={handleDeclineClick}
            className="min-h-[52px] px-5 py-3 flex items-center justify-center gap-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 active:scale-[0.99] border border-zinc-700 text-zinc-300 font-bold text-xs sm:text-sm uppercase tracking-wider cursor-pointer touch-manipulation"
          >
            <XCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>Decline</span>
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modalNode, document.body);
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
      className={`w-full max-w-full overflow-hidden p-4 sm:p-5 rounded-xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs ${
        granted
          ? 'bg-zinc-950/90 border-emerald-500/50 text-zinc-200'
          : 'bg-red-950/40 border-red-500/80 text-zinc-100'
      }`}
    >
      <div className="flex items-start gap-3 min-w-0">
        {granted ? (
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
        ) : (
          <Lock className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
        )}
        <div className="space-y-1 min-w-0">
          <p className="font-bold text-white leading-snug">
            Third-Party AI Data Sharing:{' '}
            <span className={granted ? 'text-emerald-400' : 'text-amber-400'}>
              {granted ? 'PERMISSION GRANTED' : 'PERMISSION REQUIRED'}
            </span>
          </p>
          <p className="text-xs text-zinc-400 leading-relaxed">
            {granted
              ? 'Authorized to share required business & call data with Vapi, OpenAI, Google Gemini, Twilio, and Google Calendar.'
              : 'Review what business & caller data is transmitted to Vapi, OpenAI, Google Gemini, and Twilio before AI processing.'}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onRequestReview}
          className="min-h-[42px] px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-amber-500/60 text-amber-300 font-bold text-xs uppercase tracking-wider cursor-pointer touch-manipulation"
        >
          {granted ? 'Review Disclosure' : 'Review & Grant Permission'}
        </button>
        {granted && (
          <button
            type="button"
            onClick={() => setAiConsentState(false)}
            className="min-h-[42px] px-4 py-2.5 rounded-xl bg-red-950/70 hover:bg-red-900/70 border border-red-500/60 text-red-200 font-bold text-xs uppercase tracking-wider cursor-pointer touch-manipulation"
          >
            Revoke
          </button>
        )}
      </div>
    </div>
  );
}
