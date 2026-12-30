import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { provisionPhoneNumber, relinkOwnedPhoneNumber, TwilioApiError } from '@/lib/twilio';
import { linkPhoneNumberToAssistant, updateAssistantTimezone, VapiApiError } from '@/lib/vapi';
import { getTimezoneFromAreaCode } from '@/utils/timezone';
import { isSubscriptionActive, requireActiveSubscription } from '@/lib/subscription';
import {
  getFallbackSessionUser,
  getFallbackUserProfile,
  FLUXFOX_PROFILE_COOKIE,
} from '@/lib/fallbackSession';

export const dynamic = 'force-dynamic';

interface ProvisionRequestBody {
  areaCode?: unknown;
  phoneNumber?: unknown;
}

interface ProvisionSuccessResponse {
  provisioned: true;
  phoneNumber: string;
  sid: string;
  timezone: string;
}

interface ApiErrorResponse {
  error: string;
  code?: 'SUBSCRIPTION_REQUIRED';
}

export async function POST(request: Request): Promise<NextResponse<ProvisionSuccessResponse | ApiErrorResponse>> {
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

  let vapiAssistantId: string | null = null;
  let savedPhoneNumber: string | null = null;

  if (supabase && user) {
    const paywall = await requireActiveSubscription(supabase, user.id);
    if (paywall) return paywall;

    const { data: profile, error: profileError } = await supabase
      .from('users')
      .select('vapi_assistant_id, twilio_phone_number')
      .eq('id', user.id)
      .single();

    if (profileError || !profile) {
      return NextResponse.json(
        { error: `Failed to load your account profile: ${profileError?.message ?? 'no profile row found'}.` },
        { status: 500 }
      );
    }
    vapiAssistantId = (profile.vapi_assistant_id as string | null) ?? null;
    savedPhoneNumber = (profile.twilio_phone_number as string | null) ?? null;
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
    vapiAssistantId = fbProf.vapi_assistant_id;
    savedPhoneNumber = fbProf.twilio_phone_number;
  }

  if (!vapiAssistantId) {
    return NextResponse.json(
      { error: 'No Vapi assistant found on your account. Deploy your AI receptionist before provisioning a phone number.' },
      { status: 400 }
    );
  }

  let body: ProvisionRequestBody;
  try {
    body = (await request.json()) as ProvisionRequestBody;
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 });
  }

  const { areaCode, phoneNumber: requestedNumber } = body;
  const existingNumber =
    typeof requestedNumber === 'string' && requestedNumber.trim() ? requestedNumber.trim() : savedPhoneNumber;

  if (!existingNumber && (typeof areaCode !== 'string' || !/^\d{3}$/.test(areaCode.trim()))) {
    return NextResponse.json(
      { error: 'An `areaCode` string of exactly 3 digits (e.g. "415") is required in the request body.' },
      { status: 400 }
    );
  }

  let provisioned;
  try {
    provisioned = existingNumber
      ? await relinkOwnedPhoneNumber(existingNumber)
      : await provisionPhoneNumber(areaCode as string, vapiAssistantId);
  } catch (err) {
    if (err instanceof TwilioApiError) {
      const status = err.status && err.status >= 400 && err.status < 500 ? 400 : 500;
      return NextResponse.json({ error: err.message }, { status });
    }
    return NextResponse.json({ error: 'Failed to provision the Twilio phone number.' }, { status: 500 });
  }

  try {
    await linkPhoneNumberToAssistant(provisioned.phoneNumber, vapiAssistantId);
  } catch (err) {
    const message =
      err instanceof VapiApiError ? err.message : 'Failed to link the phone number to your Vapi assistant.';
    return NextResponse.json(
      { error: `Phone number ${provisioned.phoneNumber} is in Twilio, but linking it to Vapi failed: ${message}` },
      { status: 500 }
    );
  }

  const timezoneAreaCode = provisioned.phoneNumber.replace(/^\+1/, '').slice(0, 3);
  const timezone = getTimezoneFromAreaCode(timezoneAreaCode);
  const origin = new URL(request.url).origin;

  try {
    await updateAssistantTimezone(vapiAssistantId, timezone, origin);
  } catch (err) {
    const message =
      err instanceof VapiApiError ? err.message : 'Failed to sync the assistant timezone.';
    return NextResponse.json(
      { error: `Phone number ${provisioned.phoneNumber} was purchased, but timezone sync failed: ${message}` },
      { status: 500 }
    );
  }

  if (supabase && user) {
    const { error: updateError } = await supabase
      .from('users')
      .update({ twilio_phone_number: provisioned.phoneNumber })
      .eq('id', user.id);

    if (updateError) {
      return NextResponse.json(
        { error: `Phone number ${provisioned.phoneNumber} was purchased but failed to save: ${updateError.message}` },
        { status: 500 }
      );
    }
  } else if (fbUser) {
    const fbProf = await getFallbackUserProfile(fbUser);
    const nextProf = { ...fbProf, twilio_phone_number: provisioned.phoneNumber };
    const store = await cookies();
    store.set(
      FLUXFOX_PROFILE_COOKIE,
      Buffer.from(JSON.stringify(nextProf), 'utf-8').toString('base64url'),
      { httpOnly: true, path: '/', sameSite: 'lax', maxAge: 60 * 60 * 24 * 30 }
    );
  }

  return NextResponse.json(
    { provisioned: true, phoneNumber: provisioned.phoneNumber, sid: provisioned.sid, timezone },
    { status: 200 }
  );
}
