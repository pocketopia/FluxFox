import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import {
  FLUXFOX_SESSION_COOKIE,
  FLUXFOX_PROFILE_COOKIE,
  FLUXFOX_DELETED_COOKIE,
  type FallbackUserSession,
} from '@/lib/fallbackSession';

export const dynamic = 'force-dynamic';

const FLUXFOX_PW_COOKIE = 'fluxfox_pw_v1';

function hashCredential(email: string, password: string): string {
  return crypto.createHash('sha256').update(`${email}::${password}`).digest('hex').slice(0, 32);
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      mode?: string;
      email?: string;
      password?: string;
      fullName?: string;
      provider?: string;
      supabaseRejected?: boolean;
    };

    if (body.provider && body.provider !== 'email') {
      return NextResponse.json({ error: 'Unsupported authentication provider.' }, { status: 400 });
    }

    const mode = body.mode === 'signup' ? 'signup' : 'signin';
    const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const rawPassword = typeof body.password === 'string' ? body.password : '';

    if (!rawEmail || !rawEmail.includes('@')) {
      return NextResponse.json({ error: 'A valid email address is required.' }, { status: 400 });
    }
    if (!rawPassword) {
      return NextResponse.json({ error: 'Please enter your password.' }, { status: 400 });
    }
    if (mode === 'signup' && rawPassword.length < 6) {
      return NextResponse.json({ error: 'Password must be at least 6 characters.' }, { status: 400 });
    }

    const store = await cookies();
    const deletedTombstone = store.get(FLUXFOX_DELETED_COOKIE)?.value?.trim().toLowerCase();

    if (mode === 'signin' && deletedTombstone && deletedTombstone === rawEmail) {
      return NextResponse.json(
        {
          error:
            'This account was permanently deleted. Please switch to the "Sign Up" tab above to create a new account.',
        },
        { status: 401 }
      );
    }

    const reviewerEmail = (process.env.REVIEWER_EMAIL || 'aiinfinitebusiness@gmail.com').trim().toLowerCase();
    const reviewerPassword = process.env.REVIEWER_PASSWORD || '@Deadman88';

    if (rawEmail === reviewerEmail && mode === 'signin' && rawPassword !== reviewerPassword) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }

    const existingPwCookie = store.get(FLUXFOX_PW_COOKIE)?.value;
    const incomingHash = `${rawEmail}:${hashCredential(rawEmail, rawPassword)}`;
    const hasCookieForEmail = Boolean(existingPwCookie && existingPwCookie.startsWith(`${rawEmail}:`));

    if (mode === 'signin') {
      if (hasCookieForEmail && existingPwCookie !== incomingHash) {
        return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
      }
      if (!hasCookieForEmail && body.supabaseRejected && rawEmail !== reviewerEmail) {
        return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
      }
    }

    if (mode === 'signup' || (deletedTombstone && deletedTombstone === rawEmail)) {
      store.delete(FLUXFOX_DELETED_COOKIE);
      store.delete(FLUXFOX_PROFILE_COOKIE);
      store.set(FLUXFOX_PW_COOKIE, incomingHash, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 30,
      });
    }

    const fullName =
      typeof body.fullName === 'string' && body.fullName.trim()
        ? body.fullName.trim()
        : rawEmail.split('@')[0];

    const hex = crypto.createHash('sha256').update(rawEmail).digest('hex').slice(0, 12);
    const userId = `00000000-0000-4000-8000-${hex}`;

    const sessionPayload: FallbackUserSession = {
      id: userId,
      email: rawEmail,
      fullName,
      provider: 'email',
      createdAt: new Date().toISOString(),
    };

    const encoded = Buffer.from(JSON.stringify(sessionPayload), 'utf-8').toString('base64url');
    store.set(FLUXFOX_SESSION_COOKIE, encoded, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });

    return NextResponse.json({
      authenticated: true,
      user: sessionPayload,
      redirectTo: '/dashboard',
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Authentication failed' },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const store = await cookies();
  store.delete(FLUXFOX_SESSION_COOKIE);
  store.delete(FLUXFOX_PROFILE_COOKIE);
  return NextResponse.json({ signedOut: true });
}
