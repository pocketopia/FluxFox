import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getFallbackSessionUser, getFallbackUserProfile, FLUXFOX_PROFILE_COOKIE } from '@/lib/fallbackSession';
import { isSubscriptionActive, requireActiveSubscription } from '@/lib/subscription';
import { createClient } from '@/utils/supabase/server';
import { deployVapiAssistant, VapiApiError } from '@/lib/vapi';

export const dynamic = 'force-dynamic';

interface DeployRequestBody {
  industry?: unknown;
  companyName?: unknown;
  businessName?: unknown;
  systemPrompt?: unknown;
  businessAddress?: unknown;
}

interface DeploySuccessResponse {
  deployed: true;
  vapiAssistantId: string;
  assistantName: string;
}

interface ApiErrorResponse {
  error: string;
  code?: 'SUBSCRIPTION_REQUIRED';
}

export async function POST(request: Request): Promise<NextResponse<DeploySuccessResponse | ApiErrorResponse>> {
  let supabase: Awaited<ReturnType<typeof createClient>> | null = null;
  let user: { id: string; email?: string } | null = null;

  try {
    supabase = await createClient();
    const { data, error: authError } = await supabase.auth.getUser();
    if (!authError && data?.user) user = data.user;
  } catch {
    supabase = null;
    user = null;
  }

  const fbUser = !user ? await getFallbackSessionUser() : null;
  if (!user && !fbUser) {
    return NextResponse.json({ error: 'No authenticated session was found.' }, { status: 401 });
  }

  if (supabase && user) {
    const paywall = await requireActiveSubscription(supabase, user.id);
    if (paywall) return paywall;
  } else if (fbUser) {
    const fbProf = await getFallbackUserProfile(fbUser);
    if (!isSubscriptionActive(fbProf.subscription_status)) {
      return NextResponse.json(
        {
          error: 'An active subscription or 7-day free trial is required to go live. Start your free trial from Billing.',
          code: 'SUBSCRIPTION_REQUIRED',
        },
        { status: 402 }
      );
    }
  }

  let body: DeployRequestBody;
  try {
    body = (await request.json()) as DeployRequestBody;
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 });
  }

  const { industry, companyName, businessName, systemPrompt, businessAddress } = body;
  const resolvedAddress =
    typeof businessAddress === 'string' && businessAddress.trim() ? businessAddress.trim().slice(0, 300) : undefined;

  if (typeof industry !== 'string' || !industry.trim()) {
    return NextResponse.json(
      { error: 'An `industry` string (e.g. "plumber", "roofer") is required in the request body.' },
      { status: 400 }
    );
  }

  const resolvedCompanyName =
    typeof companyName === 'string' && companyName.trim()
      ? companyName
      : typeof businessName === 'string' && businessName.trim()
        ? businessName
        : undefined;

  const resolvedSystemPrompt = typeof systemPrompt === 'string' && systemPrompt.trim() ? systemPrompt : undefined;
  const origin = new URL(request.url).origin;

  let assistant;
  try {
    assistant = await deployVapiAssistant({
      industry,
      companyName: resolvedCompanyName,
      systemPrompt: resolvedSystemPrompt,
      businessAddress: resolvedAddress,
      baseUrl: origin,
    });
  } catch (err) {
    if (err instanceof VapiApiError) {
      const status = err.status && err.status >= 400 && err.status < 500 ? 400 : 500;
      return NextResponse.json({ error: err.message }, { status });
    }
    return NextResponse.json({ error: 'Failed to deploy the Vapi assistant.' }, { status: 500 });
  }

  if (!supabase || !user) {
    if (fbUser) {
      const fbProf = await getFallbackUserProfile(fbUser);
      const nextProf = {
        ...fbProf,
        vapi_assistant_id: assistant.id,
        business_name: resolvedCompanyName?.trim() || null,
        business_industry: industry.trim(),
        business_address: resolvedAddress ?? null,
        vapi_system_prompt: resolvedSystemPrompt ?? null,
      };
      const store = await cookies();
      store.set(
        FLUXFOX_PROFILE_COOKIE,
        Buffer.from(JSON.stringify(nextProf), 'utf-8').toString('base64url'),
        { httpOnly: true, path: '/', sameSite: 'lax', maxAge: 60 * 60 * 24 * 30 }
      );
    }
    return NextResponse.json(
      { deployed: true, vapiAssistantId: assistant.id, assistantName: assistant.name },
      { status: 200 }
    );
  }

  const { error: updateError } = await supabase
    .from('users')
    .update({
      vapi_assistant_id: assistant.id,
      business_name: resolvedCompanyName?.trim() || null,
      business_industry: industry.trim(),
      business_address: resolvedAddress ?? null,
      vapi_system_prompt: resolvedSystemPrompt ?? null,
    })
    .eq('id', user.id);

  if (updateError) {
    return NextResponse.json(
      { error: `Assistant was created (${assistant.id}) but failed to save to your account: ${updateError.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json(
    { deployed: true, vapiAssistantId: assistant.id, assistantName: assistant.name },
    { status: 200 }
  );
}
