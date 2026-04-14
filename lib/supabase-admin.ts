import { createClient } from '@supabase/supabase-js';

// Uses placeholder during build; real values come from env at runtime.
// On Vercel: set env vars in project settings before deploying.
// On Oracle: set env vars in .env.local before starting scraper.
export const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://placeholder.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY ?? 'placeholder',
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
);
