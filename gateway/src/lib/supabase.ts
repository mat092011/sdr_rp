import { createClient } from '@supabase/supabase-js';
import { config } from '../config.js';

// Service role client — bypasses RLS. Use only in gateway server-side code.
export const supabaseAdmin = createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});
