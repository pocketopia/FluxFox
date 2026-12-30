import { createClient } from '@/utils/supabase/client';

export interface EmailAuthInput {
  mode: 'signin' | 'signup';
  email: string;
  password: string;
  fullName?: string;
}

async function establishFirstPartySession(
  payload: EmailAuthInput & { supabaseRejected?: boolean }
): Promise<void> {
  const res = await fetch('/api/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, provider: 'email' }),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error || 'Invalid email or password.');
  }
}

export async function authenticateWithEmail(input: EmailAuthInput): Promise<void> {
  const cleanEmail = input.email.trim();
  const displayName = (input.fullName || '').trim() || cleanEmail.split('@')[0];
  let supabaseRejected = false;

  try {
    const supabase = createClient();
    const timeoutPromise = new Promise<{ error: { message: string } }>((resolve) =>
      setTimeout(() => resolve({ error: { message: '__SUPABASE_TIMEOUT__' } }), 3500)
    );

    if (input.mode === 'signup') {
      const signUpRes = await Promise.race([
        supabase.auth.signUp({
          email: cleanEmail,
          password: input.password,
          options: { data: { full_name: displayName } },
        }),
        timeoutPromise,
      ]);
      const msg = signUpRes.error?.message || '';
      if (/user already registered/i.test(msg)) {
        throw new Error('An account with this email already exists. Please sign in.');
      }
      if (/password should be at least|weak password/i.test(msg)) {
        throw new Error(msg);
      }
      if (!signUpRes.error && (signUpRes as { data?: { session?: unknown } }).data?.session) {
        await establishFirstPartySession({
          mode: 'signup',
          email: cleanEmail,
          password: input.password,
          fullName: displayName,
        }).catch(() => null);
        return;
      }
    } else {
      const signInRes = await Promise.race([
        supabase.auth.signInWithPassword({ email: cleanEmail, password: input.password }),
        timeoutPromise,
      ]);
      if (!signInRes.error) {
        return;
      }
      const msg = signInRes.error?.message || '';
      if (/invalid login credentials|invalid email or password/i.test(msg)) {
        supabaseRejected = true;
      }
    }
  } catch (err) {
    if (err instanceof Error && /already exists|password/i.test(err.message)) {
      throw err;
    }
  }

  await establishFirstPartySession({
    mode: input.mode,
    email: cleanEmail,
    password: input.password,
    fullName: displayName,
    supabaseRejected,
  });
}
