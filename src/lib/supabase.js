import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    'Missing Supabase configuration. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env',
  )
}

// Development-only visual preview mode. Production builds always use the real
// Supabase client, even if someone adds `?mock=1` to the URL.
const isPreview =
  import.meta.env.DEV &&
  typeof window !== 'undefined' &&
  window.location.search.includes('mock=1')

export const supabase = isPreview
  ? (await import('./__previewMock.js')).mockSupabase
  : createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
