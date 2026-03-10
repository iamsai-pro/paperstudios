import { supabase } from '../database/supabase.js'

/** Check if user can access project (owner or member). Returns { allowed, role } where role is 'owner' | 'editor' | 'reviewer' | 'viewer'. */
export async function getProjectAccess(
  projectId: string,
  userId: string
): Promise<{ allowed: boolean; role: string }> {
  const { data: project } = await supabase.from('projects').select('user_id').eq('id', projectId).maybeSingle()
  if (project?.user_id === userId) return { allowed: true, role: 'owner' }
  const { data: member } = await supabase
    .from('project_members')
    .select('role')
    .eq('project_id', projectId)
    .eq('user_id', userId)
    .maybeSingle()
  if (member) return { allowed: true, role: member.role }
  return { allowed: false, role: '' }
}
