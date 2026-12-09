import { getSupabaseAuthClient } from '../../../src/server/auth';

export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get('code');
  if (code) {
    const client = await getSupabaseAuthClient();
    const result = await client?.auth.exchangeCodeForSession(code);
    if (result && !result.error) {
      return new Response(null, { status: 303, headers: { Location: '/', 'Cache-Control': 'no-store' } });
    }
  }

  return new Response(null, {
    status: 303,
    headers: { Location: '/?login_error=google', 'Cache-Control': 'no-store' },
  });
}
