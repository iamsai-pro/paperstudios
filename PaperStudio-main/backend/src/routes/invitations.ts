import { FastifyInstance } from 'fastify'
import { supabase } from '../database/supabase.js'
import { getCurrentUserId } from '../middleware/auth.js'

export async function invitationRoutes(fastify: FastifyInstance) {
  /** Get current user's email from Supabase Auth (service role). */
  async function getCurrentUserEmail(userId: string): Promise<string | null> {
    try {
      const { data } = await supabase.auth.admin.getUserById(userId)
      return data?.user?.email ?? null
    } catch {
      return null
    }
  }

  // List pending invitations for the current user (matched by email)
  fastify.get('/', async (request, reply) => {
    const userId = getCurrentUserId(request)
    try {
      const email = await getCurrentUserEmail(userId)
      if (!email) {
        return reply.send({ invitations: [] })
      }
      const now = new Date().toISOString()
      const { data: rows, error } = await supabase
        .from('project_invitations')
        .select('id, project_id, invitee_email, role, created_at')
        .ilike('invitee_email', email)
        .gt('expires_at', now)
        .order('created_at', { ascending: false })

      if (error) {
        fastify.log.error(error)
        reply.status(500).send({ error: 'Failed to fetch invitations' })
        return
      }

      const projectIds = [...new Set((rows ?? []).map((r: any) => r.project_id))]
      const { data: projects } = await supabase
        .from('projects')
        .select('id, title')
        .in('id', projectIds)
      const titleByProject = new Map((projects ?? []).map((p: any) => [p.id, p.title]))

      const invitations = (rows ?? []).map((inv: any) => ({
        id: inv.id,
        projectId: inv.project_id,
        projectTitle: titleByProject.get(inv.project_id) || 'Untitled Project',
        role: inv.role,
        createdAt: inv.created_at,
      }))

      return reply.send({ invitations })
    } catch (error: any) {
      fastify.log.error(error)
      reply.status(500).send({ error: 'Failed to fetch invitations' })
    }
  })

  // Accept invitation by token (from email link). Adds user to project_members and deletes invitation.
  fastify.post('/accept', async (request, reply) => {
    const userId = getCurrentUserId(request)
    const body = request.body as { token?: string }
    const token = typeof body?.token === 'string' ? body.token.trim() : ''
    if (!token) {
      reply.status(400).send({ error: 'Token is required' })
      return
    }
    try {
      const email = await getCurrentUserEmail(userId)
      if (!email) {
        reply.status(401).send({ error: 'You must be signed in to accept an invitation' })
        return
      }
      const { data: inv, error: fetchErr } = await supabase
        .from('project_invitations')
        .select('id, project_id, invitee_email, role, expires_at')
        .eq('token', token)
        .maybeSingle()

      if (fetchErr || !inv) {
        reply.status(404).send({ error: 'Invitation not found or expired' })
        return
      }
      if (new Date(inv.expires_at) < new Date()) {
        await supabase.from('project_invitations').delete().eq('id', inv.id)
        reply.status(410).send({ error: 'Invitation has expired' })
        return
      }
      if (inv.invitee_email.toLowerCase() !== email.toLowerCase()) {
        reply.status(403).send({ error: 'This invitation was sent to a different email address' })
        return
      }
      const { error: insertErr } = await supabase.from('project_members').upsert(
        { project_id: inv.project_id, user_id: userId, role: inv.role },
        { onConflict: 'project_id,user_id' }
      )
      if (insertErr) {
        fastify.log.error(insertErr)
        reply.status(500).send({ error: 'Failed to join project' })
        return
      }
      await supabase.from('project_invitations').delete().eq('id', inv.id)
      return reply.send({ success: true, projectId: inv.project_id })
    } catch (error: any) {
      fastify.log.error(error)
      reply.status(500).send({ error: 'Failed to accept invitation' })
    }
  })

  // Accept invitation by id (from invitations list)
  fastify.post('/:id/accept', async (request, reply) => {
    const { id } = request.params as { id: string }
    const userId = getCurrentUserId(request)
    try {
      const email = await getCurrentUserEmail(userId)
      if (!email) {
        reply.status(401).send({ error: 'You must be signed in to accept an invitation' })
        return
      }
      const { data: inv, error: fetchErr } = await supabase
        .from('project_invitations')
        .select('id, project_id, invitee_email, role, expires_at')
        .eq('id', id)
        .maybeSingle()
      if (fetchErr || !inv) {
        reply.status(404).send({ error: 'Invitation not found' })
        return
      }
      if (new Date(inv.expires_at) < new Date()) {
        await supabase.from('project_invitations').delete().eq('id', inv.id)
        reply.status(410).send({ error: 'Invitation has expired' })
        return
      }
      if (inv.invitee_email.toLowerCase() !== email.toLowerCase()) {
        reply.status(403).send({ error: 'This invitation was sent to a different email address' })
        return
      }
      const { error: insertErr } = await supabase.from('project_members').upsert(
        { project_id: inv.project_id, user_id: userId, role: inv.role },
        { onConflict: 'project_id,user_id' }
      )
      if (insertErr) {
        fastify.log.error(insertErr)
        reply.status(500).send({ error: 'Failed to join project' })
        return
      }
      await supabase.from('project_invitations').delete().eq('id', inv.id)
      return reply.send({ success: true, projectId: inv.project_id })
    } catch (error: any) {
      fastify.log.error(error)
      reply.status(500).send({ error: 'Failed to accept invitation' })
    }
  })

  // Decline invitation (optional - remove so invitee can be re-invited)
  fastify.post('/:id/decline', async (request, reply) => {
    const { id } = request.params as { id: string }
    const userId = getCurrentUserId(request)
    try {
      const email = await getCurrentUserEmail(userId)
      if (!email) {
        reply.status(401).send({ error: 'You must be signed in to decline an invitation' })
        return
      }
      const { data: inv, error: fetchErr } = await supabase
        .from('project_invitations')
        .select('id, invitee_email')
        .eq('id', id)
        .maybeSingle()
      if (fetchErr || !inv || inv.invitee_email.toLowerCase() !== email.toLowerCase()) {
        reply.status(404).send({ error: 'Invitation not found' })
        return
      }
      await supabase.from('project_invitations').delete().eq('id', id)
      return reply.send({ success: true })
    } catch (error: any) {
      fastify.log.error(error)
      reply.status(500).send({ error: 'Failed to decline invitation' })
    }
  })
}
