import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { createClient as createServerSupabase } from '@/utils/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import {
  getFallbackSessionUser,
  FLUXFOX_SESSION_COOKIE,
  FLUXFOX_PROFILE_COOKIE,
  FLUXFOX_DELETED_COOKIE,
} from '@/lib/fallbackSession';

export const runtime = 'nodejs';

export async function POST() {
  try {
    let supabaseUser: { id?: string; email?: string } | null = null;
    let serverSupabase: Awaited<ReturnType<typeof createServerSupabase>> | null = null;

    try {
      serverSupabase = await createServerSupabase();
      const { data } = await serverSupabase.auth.getUser();
      supabaseUser = data?.user ?? null;
    } catch {}

    const fallbackUser = await getFallbackSessionUser();
    const targetUserId = supabaseUser?.id || fallbackUser?.id || null;
    const targetEmail = (supabaseUser?.email || fallbackUser?.email || '').trim().toLowerCase() || null;

    if (!targetUserId && !targetEmail) {
      return NextResponse.json({ error: 'Please sign in first to delete your account.' }, { status: 401 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (supabaseUrl && serviceRoleKey) {
      try {
        const admin = createAdminClient(supabaseUrl, serviceRoleKey, {
          auth: { autoRefreshToken: false, persistSession: false },
        });

        let resolvedAuthId = supabaseUser?.id || null;
        if (!resolvedAuthId && targetEmail) {
          try {
            const { data: listed, error: listErr } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
            const usersList: Array<{ id?: string; email?: string }> = !listErr && listed?.users ? listed.users : [];
            const matched = usersList.find((u) => u.email?.toLowerCase() === targetEmail);
            if (matched?.id) resolvedAuthId = matched.id;
          } catch {}
        }

        const idsToPurge = Array.from(new Set([targetUserId, resolvedAuthId].filter(Boolean) as string[]));
        for (const uid of idsToPurge) {
          for (const table of ['profiles', 'operators', 'businesses', 'users']) {
            try { await admin.from(table).delete().eq('id', uid); } catch {}
            try { await admin.from(table).delete().eq('user_id', uid); } catch {}
          }
          try { await admin.auth.admin.deleteUser(uid); } catch {}
        }

        if (targetEmail) {
          try { await admin.from('users').delete().eq('email', targetEmail); } catch {}
        }
      } catch {}
    }

    if (serverSupabase) {
      try { await serverSupabase.auth.signOut(); } catch {}
    }

    try {
      const store = await cookies();
      store.delete(FLUXFOX_SESSION_COOKIE);
      store.delete(FLUXFOX_PROFILE_COOKIE);
      if (targetEmail) {
        store.set(FLUXFOX_DELETED_COOKIE, targetEmail, {
          httpOnly: true,
          sameSite: 'lax',
          path: '/',
          maxAge: 60 * 60 * 24 * 30,
        });
      }
    } catch {}

    return NextResponse.json({ deleted: true, deletedEmail: targetEmail });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to delete account.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
