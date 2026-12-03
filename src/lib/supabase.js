import { createClient } from '@supabase/supabase-js'

// Solo la URL y la clave publicable (o anon) van en el frontend. Nunca la service_role.
const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY

export const isConfigured = Boolean(url && key)

export const supabase = isConfigured
  ? createClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: 'family-wishlist-auth',
      },
    })
  : null

export function isNetworkError(e) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true
  return /failed to fetch|network|load failed|fetch failed|timeout/i.test(e?.message || '')
}
