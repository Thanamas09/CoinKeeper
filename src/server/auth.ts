import 'server-only';

import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export async function getSupabaseAuthClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;

  const cookieStore = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: updates => {
        for (const { name, value, options } of updates) cookieStore.set(name, value, options);
      },
    },
  });
}

export async function getAuthenticatedUserId(): Promise<string | null> {
  const client = await getSupabaseAuthClient();
  if (!client) return null;

  const { data: { user }, error } = await client.auth.getUser();
  if (error) return null;
  return user?.id ?? null;
}
