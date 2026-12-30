'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, ShieldCheck, RotateCcw } from 'lucide-react';
import SubscribeButton from '@/components/dashboard/SubscribeButton';

export const FREE_TRIAL_DAYS = 7;
export const MONTHLY_PRICE_DISPLAY = '$99.00';
export const ANNUAL_PRICE_DISPLAY = '$1,000.00';

export default function SubscriptionOffer() {
  const [isIosApp, setIsIosApp] = useState(false);

  useEffect(() => {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const hasBridge =
      typeof window !== 'undefined' &&
      typeof (window as unknown as { ReactNativeWebView?: unknown }).ReactNativeWebView !== 'undefined';
    setIsIosApp(ua.includes('FluxFoxMobileApp') || hasBridge);
  }, []);

  return (
    <div id="subscription-offer" className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div
          id="plan-card-monthly"
          className="p-4 rounded-lg bg-zinc-950/70 border border-zinc-800 focus-within:border-red-500 flex flex-col justify-between gap-3"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-black text-white uppercase tracking-wide">FluxFox Pro — Monthly</p>
              <span className="px-2 py-0.5 rounded bg-red-500/20 border border-red-500/40 text-red-300 text-[10px] font-bold">
                1 Month
              </span>
            </div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="text-2xl font-black text-white">{MONTHLY_PRICE_DISPLAY}</span>
              <span className="text-xs font-semibold text-zinc-400">/ month</span>
            </div>
            <p className="text-xs text-amber-400 font-semibold mt-1">Includes {FREE_TRIAL_DAYS}-Day Free Trial</p>
            <p className="text-[11px] text-zinc-400 mt-1">
              {FREE_TRIAL_DAYS} days free, then {MONTHLY_PRICE_DISPLAY}/month auto-renewing until cancelled.
            </p>
          </div>
          <SubscribeButton plan="monthly" label={`Try ${FREE_TRIAL_DAYS} Days Free • ${MONTHLY_PRICE_DISPLAY}/mo`} />
        </div>

        <div
          id="plan-card-annual"
          className="p-4 rounded-lg bg-zinc-950/70 border border-red-500/50 flex flex-col justify-between gap-3"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-black text-white uppercase tracking-wide">
                FluxFox Pro — Annual{' '}
                <span className="text-emerald-400 text-xs font-semibold ml-1">Save $188/yr</span>
              </p>
              <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-bold">
                1 Year
              </span>
            </div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="text-2xl font-black text-white">{ANNUAL_PRICE_DISPLAY}</span>
              <span className="text-xs font-semibold text-zinc-400">/ year ($83.33/mo)</span>
            </div>
            <p className="text-xs text-amber-400 font-semibold mt-1">Includes {FREE_TRIAL_DAYS}-Day Free Trial</p>
            <p className="text-[11px] text-zinc-400 mt-1">
              {FREE_TRIAL_DAYS} days free, then {ANNUAL_PRICE_DISPLAY}/year auto-renewing until cancelled.
            </p>
          </div>
          <SubscribeButton plan="annual" label={`Try ${FREE_TRIAL_DAYS} Days Free • ${ANNUAL_PRICE_DISPLAY}/yr`} />
        </div>
      </div>

      <ul className="space-y-1.5 text-xs text-zinc-300">
        <li className="flex items-start gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
          <span>Dedicated Twilio business phone number, 24/7 Vapi AI voice receptionist, and Google Calendar booking.</span>
        </li>
        <li className="flex items-start gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
          <span>Hear the interactive receptionist Test Demo above for free before subscribing.</span>
        </li>
      </ul>

      {isIosApp && (
        <div
          id="ios-restore-guidance"
          className="p-3 rounded-lg bg-zinc-900/80 border border-zinc-800 flex items-center gap-2.5 text-xs text-zinc-300"
        >
          <RotateCcw className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            Already subscribed with your Apple ID? Open the <strong>Membership</strong> tab below and tap{' '}
            <strong>Restore Apple ID Purchases</strong>.
          </span>
        </div>
      )}

      <div
        id="auto-renewal-terms"
        className="p-3 rounded-lg bg-zinc-950/60 border border-zinc-800 flex items-start gap-2.5"
      >
        <ShieldCheck className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" />
        <p className="text-[11px] leading-relaxed text-zinc-400">
          Try FluxFox free for {FREE_TRIAL_DAYS} days on either plan. After the {FREE_TRIAL_DAYS}-day free trial,
          FluxFox Pro — Monthly renews automatically at {MONTHLY_PRICE_DISPLAY}/month and FluxFox Pro — Annual renews
          automatically at {ANNUAL_PRICE_DISPLAY}/year unless cancelled at least 24 hours before the trial or current
          billing period ends.{' '}
          {isIosApp
            ? 'Payment is charged to your Apple ID account at confirmation of purchase. Manage or cancel anytime in iOS Settings → Apple ID → Subscriptions.'
            : 'Payment is charged to your selected payment method at confirmation of purchase, and you can manage or cancel anytime from your account billing settings.'}{' '}
          Your account is charged for renewal within 24 hours prior to the end of the current period. Any unused
          portion of a free trial is forfeited when purchasing a subscription. By subscribing you agree to our{' '}
          <a href="/terms" className="text-amber-400 underline">Terms of Use</a>,{' '}
          <a
            href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-amber-400 underline"
          >
            Apple Standard EULA
          </a>
          , and <a href="/privacy" className="text-amber-400 underline">Privacy Policy</a>. Need to remove your data?{' '}
          <a href="/account/delete" className="text-red-400 underline font-semibold">Delete Account</a>.
        </p>
      </div>
    </div>
  );
}
