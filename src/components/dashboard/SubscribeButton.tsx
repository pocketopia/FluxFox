'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CreditCard, Loader2 } from 'lucide-react';
import { createClient } from '@/utils/supabase/client';

export type SubscriptionPlan = 'monthly' | 'annual';

export interface SubscribeButtonProps {
  plan: SubscriptionPlan;
  label: string;
}

const MOBILE_WEBVIEW_UA_TOKEN = 'FluxFoxMobileApp';

interface PurchaseResultMessage {
  type: 'PURCHASE_RESULT';
  success: boolean;
  plan?: SubscriptionPlan;
  receiptData?: string;
  productId?: string;
  error?: string;
}

function isPurchaseResultMessage(value: unknown): value is PurchaseResultMessage {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { type?: unknown }).type === 'PURCHASE_RESULT' &&
    typeof (value as { success?: unknown }).success === 'boolean'
  );
}

function isRunningInFluxFoxWebView(): boolean {
  if (typeof window === 'undefined') return false;
  const hasBridge = typeof (window as unknown as { ReactNativeWebView?: unknown }).ReactNativeWebView !== 'undefined';
  const hasUa = typeof navigator !== 'undefined' && navigator.userAgent.includes(MOBILE_WEBVIEW_UA_TOKEN);
  return hasBridge || hasUa;
}

export default function SubscribeButton({ plan, label }: SubscribeButtonProps) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isWebView, setIsWebView] = useState(false);

  useEffect(() => {
    setIsWebView(isRunningInFluxFoxWebView());
  }, []);

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      let parsed: unknown = event.data;
      if (typeof parsed === 'string') {
        try {
          parsed = JSON.parse(parsed);
        } catch {
          return;
        }
      }

      if (!isPurchaseResultMessage(parsed)) return;

      setIsSubmitting(false);

      if (parsed.success) {
        setErrorMessage(null);
        if (parsed.receiptData) {
          fetch('/api/apple/verify-receipt', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer cookie_session',
            },
            body: JSON.stringify({
              receiptData: parsed.receiptData,
              productId: parsed.productId,
              plan: parsed.plan || plan,
            }),
          })
            .catch(() => null)
            .finally(() => {
              router.refresh();
            });
        } else {
          router.refresh();
        }
      } else {
        setErrorMessage(parsed.error || 'Your Apple purchase could not be completed.');
      }
    }

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [router]);

  const handleAppleIAPSubscribe = useCallback(async () => {
    let accessToken = 'cookie_session';
    try {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session?.access_token) {
        accessToken = session.access_token;
      }
    } catch {}

    const webView = (
      window as unknown as {
        ReactNativeWebView?: { postMessage: (message: string) => void };
      }
    ).ReactNativeWebView;

    if (!webView) {
      throw new Error('The native Apple StoreKit bridge is initializing. Use the Membership tab below or tap again.');
    }

    webView.postMessage(
      JSON.stringify({ type: 'PURCHASE', plan, supabaseAccessToken: accessToken })
    );
  }, [plan]);

  const handleStripeCheckoutSubscribe = useCallback(async () => {
    const res = await fetch('/api/stripe/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan }),
    });

    const data = (await res.json().catch(() => null)) as { url?: string; error?: string } | null;

    if (!res.ok || !data?.url) {
      throw new Error(data?.error || 'Failed to start checkout. Please try again.');
    }

    window.location.href = data.url;
  }, [plan]);

  async function handleSubscribe() {
    if (isSubmitting) return;
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      if (isWebView || isRunningInFluxFoxWebView()) {
        await handleAppleIAPSubscribe();
      } else {
        await handleStripeCheckoutSubscribe();
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Something went wrong starting checkout.');
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col items-stretch sm:items-end gap-1.5">
      <button
        id={`subscribe-button-${plan}`}
        type="button"
        onClick={handleSubscribe}
        disabled={isSubmitting}
        className="min-h-[46px] px-4 py-2.5 rounded-xl flex items-center justify-center gap-2 bg-gradient-to-r from-red-600 to-amber-500 hover:from-red-500 hover:to-amber-400 text-white font-black text-xs uppercase tracking-wider border border-white/25 shadow-lg cursor-pointer disabled:opacity-50"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Opening Apple StoreKit...
          </>
        ) : (
          <>
            <CreditCard className="w-4 h-4" />
            {label}
          </>
        )}
      </button>
      {errorMessage && <p className="text-xs text-red-400 text-right max-w-xs">{errorMessage}</p>}
    </div>
  );
}
