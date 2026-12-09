'use client';

import dynamic from 'next/dynamic';

const Workspace = dynamic(() => import('../src/main'), { ssr: false });

export default function CoinKeeper() {
  return <Workspace
    supabaseUrl={process.env.NEXT_PUBLIC_SUPABASE_URL}
    supabaseKey={process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}
  />;
}
