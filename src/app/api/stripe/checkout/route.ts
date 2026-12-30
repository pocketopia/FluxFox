import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { getFallbackSessionUser } from '@/lib/fallbackSession';
import { getStripeClient, getSubscriptionPriceId, StripeConfigError, type SubscriptionPlan } from '@/lib/stripe';

const TRIAL_PERIOD_DAYS = 7;

export const dynamic = 'force-dynamic';

interface ApiErrorResponse {
  error: string;
}

interface CheckoutSuccessResponse {
  url: string;
}

export async function POST(request: Request): Promise<NextResponse<CheckoutSuccessResponse | ApiErrorResponse>> {
  let targetUserId: string | null = null;
  let targetEmail: string | null = null;

  try {
    const supabase = await createClient();
    const { data, error: authError } = await supabase.auth.getUser();
    if (!authError && data?.user?.id && data.user.email) {
      targetUserId = data.user.id;
      targetEmail = data.user.email;
    }
  } catch {}

  if (!targetUserId || !targetEmail) {
    const fbUser = await getFallbackSessionUser();
    if (fbUser?.id && fbUser.email) {
      targetUserId = fbUser.id;
      targetEmail = fbUser.email;
    }
  }

  if (!targetUserId || !targetEmail) {
    return NextResponse.json({ error: 'No authenticated session was found.' }, { status: 401 });
  }

  const origin = new URL(request.url).origin;

  let requestedPlan: SubscriptionPlan = 'monthly';
  try {
    const body = (await request.json().catch(() => null)) as { plan?: string } | null;
    if (body?.plan === 'annual') requestedPlan = 'annual';
  } catch {
    requestedPlan = 'monthly';
  }

  let stripe;
  let priceId: string;
  try {
    stripe = getStripeClient();
    priceId = getSubscriptionPriceId(requestedPlan);
  } catch (err) {
    if (err instanceof StripeConfigError) {
      return NextResponse.json({ error: err.message }, { status: 500 });
    }
    return NextResponse.json({ error: 'Failed to initialize the Stripe client.' }, { status: 500 });
  }

  try {
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer_email: targetEmail,
      client_reference_id: targetUserId,
      line_items: [{ price: priceId, quantity: 1 }],
      subscription_data: { trial_period_days: TRIAL_PERIOD_DAYS },
      success_url: `${origin}/dashboard?checkout=success`,
      cancel_url: `${origin}/dashboard?checkout=cancelled`,
      metadata: { supabase_user_id: targetUserId, plan: requestedPlan },
    });

    if (!session.url) {
      return NextResponse.json(
        { error: 'Stripe created the Checkout Session but returned no redirect URL.' },
        { status: 500 }
      );
    }

    return NextResponse.json({ url: session.url }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      {
        error: `Failed to create the Stripe Checkout Session: ${
          err instanceof Error ? err.message : 'unknown Stripe error'
        }`,
      },
      { status: 500 }
    );
  }
}
