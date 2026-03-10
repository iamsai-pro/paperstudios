import { createClient, SupabaseClient } from '@supabase/supabase-js'
import { config } from '../config.js'

// Make Supabase optional - the app can run without it (some features will be disabled)
let supabaseClient: SupabaseClient | null = null

if (config.supabaseUrl && config.supabaseServiceRoleKey) {
  try {
    supabaseClient = createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
      auth: {
        persistSession: false,
      },
    })
    console.log('✅ Supabase client initialized')
  } catch (error: any) {
    console.warn('⚠️ Supabase initialization failed:', error.message)
    console.warn('⚠️ Some database features will be unavailable')
  }
} else {
  console.warn('⚠️ Supabase credentials not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in backend/.env')
  console.warn('⚠️ The server will run but database features will be unavailable')
}

export const supabase = supabaseClient

/**
 * Test Supabase connection
 */
export async function testSupabaseConnection(): Promise<{ connected: boolean; error?: string }> {
  if (!supabase) {
    return { connected: false, error: 'Supabase client not initialized' }
  }

  if (!config.supabaseUrl || !config.supabaseServiceRoleKey) {
    return { connected: false, error: 'Supabase credentials not configured' }
  }

  try {
    // Try a simple query to test connection
    const { error } = await supabase.from('projects').select('id').limit(1)
    
    if (error) {
      // If it's a network/DNS error
      if (error.message?.includes('ENOTFOUND') || error.message?.includes('getaddrinfo')) {
        return { 
          connected: false, 
          error: `Cannot resolve Supabase hostname. Check your SUPABASE_URL: ${config.supabaseUrl}. The project might be paused or the URL might be incorrect.` 
        }
      }
      // Other errors (like table doesn't exist) mean connection works but schema might be missing
      if (error.code === 'PGRST116' || error.message?.includes('does not exist')) {
        return { connected: true } // Connection works, just schema issue
      }
      return { connected: false, error: error.message }
    }
    
    return { connected: true }
  } catch (error: any) {
    if (error.message?.includes('ENOTFOUND') || error.message?.includes('getaddrinfo')) {
      return { 
        connected: false, 
        error: `DNS resolution failed for Supabase. Check your network connection and SUPABASE_URL: ${config.supabaseUrl}` 
      }
    }
    return { connected: false, error: error.message || 'Unknown connection error' }
  }
}

