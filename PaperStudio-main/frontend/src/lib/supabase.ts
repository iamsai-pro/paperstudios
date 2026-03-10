import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL ?? ''
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''

export const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey)
    : null

/**
 * Get headers to attach to API requests (Bearer token from current session).
 * Use with: apiFetch(url, { ...init, headers: { ...init?.headers, ...(await getAuthHeaders()) } })
 */
export async function getAuthHeaders(): Promise<Record<string, string>> {
  if (!supabase) return {}
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (session?.access_token) {
    return { Authorization: `Bearer ${session.access_token}` }
  }
  return {}
}
