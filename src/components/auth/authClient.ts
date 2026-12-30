import { createClient } from '@/utils/supabase/client';

export interface EmailAuthInput {
  mode: 'signin' | 'signup';
  email: string;
  password: string;
  fullName?: string;
}

async function establishFirstPartySession(payload: EmailAuthInput): Promise<void> {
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
  let explicitCredentialFailure: string | null = null;

  try {
    const supabase = createClient();
    const timeoutPromise = new Promise<{ error: { message: string } }>((resolve) =>
      setTimeout(() => resolve({ error: { message: '__SUPABASE_TIMEOUT__' } }), 2500)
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
      if (!signUpRes.error && (signUpRes as { data?: { session?: unknown } }).data?.session) {
        return;
      }
      const msg = signUpRes.error?.message || '';
      if (/user already registered|password should be at least|weak password/i.test(msg)) {
        explicitCredentialFailure = msg;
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
      if (/invalid login credentials|email not confirmed|invalid email or password/i.test(msg)) {
        explicitCredentialFailure = 'Invalid email or password.';
      }
    }
  } catch {
    // Supabase unreachable/paused; fall through to server-verified first-party session
  }

  if (explicitCredentialFailure) {
    throw new Error(explicitCredentialFailure);
  }

  await establishFirstPartySession({
    mode: input.mode,
    email: cleanEmail,
    password: input.password,
    fullName: displayName,
  });
}
