import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const isConfigValid = Boolean(url && publishableKey);

// The portal has no Supabase login, so there is no session to persist or
// refresh; skipping that avoids a pointless token request on every load.
export const supabase = isConfigValid
  ? createClient(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;

if (!isConfigValid) {
  console.warn(
    'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env'
  );
}
