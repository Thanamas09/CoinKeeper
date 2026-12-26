import { useEffect, useMemo, useState } from 'react';
import { createBrowserClient } from '@supabase/ssr';

export type AuthControls = {
  available: boolean;
  pending: boolean;
  user: { id: string; email?: string } | null;
  error: string;
  login: () => Promise<void>;
  logout: () => Promise<void>;
};

export function useAuth(supabaseUrl?: string, supabaseKey?: string): AuthControls {
  const auth = useMemo(
    () => (supabaseUrl && supabaseKey ? createBrowserClient(supabaseUrl, supabaseKey) : null),
    [supabaseUrl, supabaseKey],
  );
  const [user, setUser] = useState<AuthControls['user']>(null);
  const [pending, setPending] = useState(!!auth);
  const [error, setError] = useState('');

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('login_error') === 'google') {
      setError('เข้าสู่ระบบด้วย Google ไม่สำเร็จ กรุณาลองอีกครั้ง');
      url.searchParams.delete('login_error');
      window.history.replaceState(window.history.state, '', url);
    }
    if (!auth) return;
    const { data: { subscription } } = auth.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ? { id: session.user.id, email: session.user.email } : null);
      setPending(false);
    });
    return () => subscription.unsubscribe();
  }, [auth]);

  async function login() {
    if (!auth) return;
    setPending(true);
    setError('');
    try {
      const { error: signInError } = await auth.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: new URL('/auth/callback', location.origin).href },
      });
      if (signInError) throw signInError;
    } catch {
      setError('เปิดหน้าลงชื่อเข้าใช้ Google ไม่สำเร็จ กรุณาลองอีกครั้ง');
      setPending(false);
    }
  }

  async function logout() {
    if (!auth) return;
    setPending(true);
    setError('');
    try {
      const { error: signOutError } = await auth.auth.signOut({ scope: 'local' });
      if (signOutError) throw signOutError;
    } catch {
      setError('ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง');
    } finally {
      setPending(false);
    }
  }

  return { available: !!auth, pending, user, error, login, logout };
}
