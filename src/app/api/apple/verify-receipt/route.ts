import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { createClient as createServiceRoleClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/utils/supabase/server';
import {
  getFallbackSessionUser,
  getFallbackUserProfile,
  FLUXFOX_PROFILE_COOKIE,
} from '@/lib/fallbackSession';
import {
  AppleReceiptError,
  findActiveSubscriptionEntry,
  getAppleProductId,
  verifyAppleReceipt,
  type SubscriptionPlan,
} from '@/lib/apple';

export const dynamic = 'force-dynamic';

interface ApiErrorResponse {
  error: string;
}

interface VerifyReceiptSuccessResponse {
  status: 'active';
  plan: SubscriptionPlan;
  expiresAt: string;
}

interface VerifyReceiptRequestBody {
  receiptData?: string;
  productId?: string;
  plan?: string;
}

function getSupabaseServiceRoleClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) return null;
  return createServiceRoleClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function POST(
  request: Request
): Promise<NextResponse<VerifyReceiptSuccessResponse | ApiErrorResponse>> {
  const authHeader = request.headers.get('authorization');
  const accessToken = authHeader?.toLowerCase().startsWith('bearer ')
    ? authHeader.slice('bearer '.length).trim()
    : null;

  const serviceSupabase = getSupabaseServiceRoleClient();
  let userId: string | null = null;

  if (accessToken && accessToken !== 'cookie_session' && accessToken !== 'native_direct' && serviceSupabase) {
    try {
      const { data } = await serviceSupabase.auth.getUser(accessToken);
      if (data?.user?.id) userId = data.user.id;
    } catch {}
  }

  if (!userId) {
    try {
      const serverSupabase = await createServerSupabase();
      const { data } = await serverSupabase.auth.getUser();
      if (data?.user?.id) userId = data.user.id;
    } catch {}
  }

  const fbUser = await getFallbackSessionUser();
  if (!userId && fbUser?.id) {
    userId = fbUser.id;
  }

  const body = (await request.json().catch(() => null)) as VerifyReceiptRequestBody | null;
  const receiptData = body?.receiptData;
  const plan: SubscriptionPlan = body?.plan === 'annual' ? 'annual' : 'monthly';

  if (!receiptData || typeof receiptData !== 'string') {
    return NextResponse.json({ error: 'A base64 "receiptData" field is required.' }, { status: 400 });
  }

  let appleResponse;
  try {
    appleResponse = await verifyAppleReceipt(receiptData);
  } catch (err) {
    if (err instanceof AppleReceiptError) {
      return NextResponse.json({ error: err.message }, { status: err.status ? 400 : 500 });
    }
    return NextResponse.json({ error: 'Failed to verify the receipt with Apple.' }, { status: 500 });
  }

  const activeEntry = findActiveSubscriptionEntry(appleResponse);
  if (!activeEntry) {
    return NextResponse.json(
      { error: 'Apple verified the receipt, but it contains no currently-active FluxFox subscription.' },
      { status: 400 }
    );
  }

  let resolvedPlan: SubscriptionPlan = plan;
  if (activeEntry.product_id === getAppleProductId('annual') || activeEntry.product_id.includes('annual')) {
    resolvedPlan = 'annual';
  } else if (activeEntry.product_id === getAppleProductId('monthly') || activeEntry.product_id.includes('monthly')) {
    resolvedPlan = 'monthly';
  }

  if (serviceSupabase && userId) {
    try {
      const { error: fullErr } = await serviceSupabase
        .from('users')
        .update({
          subscription_status: 'active',
          apple_original_transaction_id: activeEntry.original_transaction_id,
          apple_product_id: activeEntry.product_id,
        })
        .eq('id', userId);
      if (fullErr) {
        await serviceSupabase.from('users').update({ subscription_status: 'active' }).eq('id', userId);
      }
    } catch {}
  }

  try {
    const store = await cookies();
    const baseProfile = fbUser ? await getFallbackUserProfile(fbUser) : {};
    const updatedProfile = {
      ...baseProfile,
      subscription_status: 'active',
      apple_original_transaction_id: activeEntry.original_transaction_id,
      apple_product_id: activeEntry.product_id,
    };
    store.set(
      FLUXFOX_PROFILE_COOKIE,
      Buffer.from(JSON.stringify(updatedProfile), 'utf-8').toString('base64url'),
      { httpOnly: true, path: '/', sameSite: 'lax', maxAge: 60 * 60 * 24 * 30 }
    );
  } catch {}

  return NextResponse.json(
    {
      status: 'active',
      plan: resolvedPlan,
      expiresAt: new Date(Number(activeEntry.expires_date_ms) || Date.now() + 7 * 86400000).toISOString(),
    },
    { status: 200 }
  );
}
