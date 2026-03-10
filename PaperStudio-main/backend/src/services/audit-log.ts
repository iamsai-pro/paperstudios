import { supabase } from '../database/supabase.js'

export interface AuditLogEntry {
  userId?: string
  projectId?: string
  action: string
  details: Record<string, any>
  ipAddress?: string
  userAgent?: string
}

/**
 * Audit logging for accountability and compliance
 * Records all AI generation, compilation, and sensitive operations
 */
export async function logAuditEvent(entry: AuditLogEntry): Promise<void> {
  try {
    const { error } = await supabase.from('audit_log').insert({
      user_id: entry.userId || null,
      project_id: entry.projectId || null,
      action: entry.action,
      details: entry.details,
      ip_address: entry.ipAddress || null,
      user_agent: entry.userAgent || null,
    })

    if (error) {
      throw error
    }
  } catch (error) {
    console.error('Audit log error:', error)
    // Don't throw - logging failures shouldn't break the application
  }
}

