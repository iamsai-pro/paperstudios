import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { randomBytes } from 'crypto'
import { getProjectFile, saveProjectFile, listProjectFiles } from '../services/storage.js'
import { convertLaTeXToWord } from '../services/template-converter.js'
import { sendInviteEmail } from '../services/email.js'
import { supabase } from '../database/supabase.js'
import { getCurrentUserId } from '../middleware/auth.js'
import { getProjectAccess } from '../services/project-access.js'
import { config } from '../config.js'

const STORAGE_BUCKET_PROJECTS = 'paperstudio-projects'

export async function projectRoutes(fastify: FastifyInstance) {
  const DraftSchema = z.object({
    title: z.string().min(1).max(200),
    authors: z.array(z.string()).optional(),
    content: z.string().min(10),
  })

  fastify.post('/draft', async (request, reply) => {
    const parsed = DraftSchema.safeParse(request.body)
    if (!parsed.success) {
      reply.status(400).send({
        error: 'Invalid draft payload',
        details: parsed.error.flatten(),
      })
      return
    }

    const { title, authors = [], content } = parsed.data
    const userId = getCurrentUserId(request)

    try {
      const { data: project, error: projectError } = await supabase
        .from('projects')
        .insert({
          title,
          user_id: userId,
          metadata: { authors },
        })
        .select('id, title, created_at, updated_at')
        .single()

      if (projectError || !project) {
        throw projectError || new Error('Failed to create project')
      }

      const storageKey = await saveProjectFile(project.id, 'main.tex', content)

      const { error: fileMetaError } = await supabase.from('project_files').insert({
        project_id: project.id,
        file_name: 'main.tex',
        storage_key: storageKey,
      })

      if (fileMetaError) {
        throw fileMetaError
      }

      reply.send({
        success: true,
        projectId: project.id,
        title: project.title,
      })
    } catch (error: any) {
      fastify.log.error(error)
      reply.status(500).send({
        success: false,
        error: 'Failed to create draft project',
        message: error.message,
      })
    }
  })

  // List all projects (owned by or shared with current user)
  fastify.get('/', async (request, reply) => {
    const userId = getCurrentUserId(request)
    try {
      const { data: owned, error: ownedError } = await supabase
        .from('projects')
        .select('id, title, created_at, updated_at')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false })

      if (ownedError) {
        fastify.log.error('Supabase error:', ownedError)
        reply.status(500).send({ error: 'Failed to fetch projects', details: ownedError.message })
        return
      }

      const { data: memberships } = await supabase
        .from('project_members')
        .select('project_id, role')
        .eq('user_id', userId)

      const memberIds = (memberships ?? []).map((m: any) => m.project_id)
      const memberRoleByProject = new Map((memberships ?? []).map((m: any) => [m.project_id, m.role]))

      let shared: any[] = []
      if (memberIds.length > 0) {
        const { data: sharedData, error: sharedError } = await supabase
          .from('projects')
          .select('id, title, created_at, updated_at')
          .in('id', memberIds)
          .order('updated_at', { ascending: false })
        if (!sharedError && sharedData) shared = sharedData
      }

      const byId = new Map<string, any>()
      ;(owned ?? []).forEach((p: any) => byId.set(p.id, { ...p, role: 'owner' }))
      shared.forEach((p: any) => {
        if (!byId.has(p.id)) byId.set(p.id, { ...p, role: memberRoleByProject.get(p.id) || 'viewer' })
      })

      const projects = Array.from(byId.values())
        .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
        .map((project: any) => ({
          id: project.id,
          title: project.title || 'Untitled Project',
          createdAt: project.created_at || new Date().toISOString(),
          updatedAt: project.updated_at || new Date().toISOString(),
          role: project.role || 'owner',
        }))

      fastify.log.info(`Returning ${projects.length} projects`)
      return reply.send({ projects })
    } catch (error: any) {
      fastify.log.error('Error in GET /projects:', error)
      reply.status(500).send({ error: 'Failed to fetch projects', message: error.message })
    }
  })
  
  // Get single project (owner or member)
  fastify.get('/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    const userId = getCurrentUserId(request)
    try {
      const access = await getProjectAccess(id, userId)
      if (!access.allowed) {
        reply.status(404).send({ error: 'Project not found' })
        return
      }
      const { data: project, error } = await supabase
        .from('projects')
        .select('id, title, created_at, updated_at, metadata')
        .eq('id', id)
        .maybeSingle()
      if (error || !project) {
        reply.status(404).send({ error: 'Project not found' })
        return
      }
      const files = await listProjectFiles(id)
      return { project, files, role: access.role }
    } catch (error: any) {
      fastify.log.error(error)
      reply.status(500).send({ error: 'Failed to fetch project' })
    }
  })
  
  // Update project (e.g. rename title) - only if owned by current user
  fastify.patch('/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    const body = request.body as { title?: string }
    const userId = getCurrentUserId(request)
    if (!body?.title || typeof body.title !== 'string' || !body.title.trim()) {
      reply.status(400).send({ error: 'title is required' })
      return
    }
    const title = body.title.trim().slice(0, 200)
    try {
      const { data: project, error: fetchError } = await supabase
        .from('projects')
        .select('id')
        .eq('id', id)
        .eq('user_id', userId)
        .maybeSingle()
      if (fetchError) throw fetchError
      if (!project) {
        reply.status(404).send({ error: 'Project not found' })
        return
      }
      const { error: updateError } = await supabase
        .from('projects')
        .update({ title, updated_at: new Date().toISOString() })
        .eq('id', id)
      if (updateError) throw updateError
      return { success: true, title }
    } catch (error: any) {
      fastify.log.error(error)
      reply.status(500).send({ error: 'Failed to update project', message: error.message })
    }
  })

  // Invite by email (owner only). Creates invitation and sends email.
  fastify.post('/:id/invite', async (request, reply) => {
    const { id: projectId } = request.params as { id: string }
    const userId = getCurrentUserId(request)
    const body = request.body as { email?: string; role?: string }
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
    const role = (typeof body?.role === 'string' ? body.role.toLowerCase() : 'viewer') as 'editor' | 'reviewer' | 'viewer'
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      reply.status(400).send({ error: 'Valid email is required' })
      return
    }
    if (!['editor', 'reviewer', 'viewer'].includes(role)) {
      reply.status(400).send({ error: 'Role must be editor, reviewer, or viewer' })
      return
    }
    try {
      const access = await getProjectAccess(projectId, userId)
      if (!access.allowed || access.role !== 'owner') {
        reply.status(404).send({ error: 'Project not found' })
        return
      }
      const { data: project } = await supabase.from('projects').select('title').eq('id', projectId).single()
      if (!project) {
        reply.status(404).send({ error: 'Project not found' })
        return
      }
      const token = randomBytes(32).toString('hex')
      const expiresAt = new Date()
      expiresAt.setDate(expiresAt.getDate() + config.inviteExpiryDays)

      const { error: insertError } = await supabase.from('project_invitations').upsert(
        {
          project_id: projectId,
          inviter_id: userId,
          invitee_email: email,
          role,
          token,
          expires_at: expiresAt.toISOString(),
        },
        { onConflict: 'project_id,invitee_email' }
      )
      if (insertError) {
        fastify.log.error(insertError)
        const msg = insertError.message || ''
        const hint = /does not exist|relation.*project_invitations/i.test(msg)
          ? ' Run the migration: backend/database/migration_project_invitations.sql in your Supabase SQL editor.'
          : ''
        reply.status(500).send({
          error: 'Failed to create invitation',
          message: msg + hint,
          details: process.env.NODE_ENV === 'development' ? insertError : undefined,
        })
        return
      }

      // Also send a Supabase auth invite so users without an account
      // receive a "create your account" email as well.
      let userAlreadyExists: boolean | null = null
      let signupEmailSent = false
      try {
        const { data: inviteUserResult, error: authInviteError } =
          await supabase.auth.admin.inviteUserByEmail(email, {
            redirectTo: `${config.frontendUrl}/signup`,
          } as any)

        if (authInviteError) {
          const code = (authInviteError as any).code
          const status = (authInviteError as any).status
          const msg = authInviteError.message || ''
          const knownExisting =
            status === 409 ||
            code === 'user_already_exists' ||
            (typeof code === 'string' && /already|exists/i.test(code)) ||
            (!code && !status && /already\s+registered|already\s+exists/i.test(msg))
          if (knownExisting) userAlreadyExists = true
          fastify.log.debug(
            { error: authInviteError },
            'Supabase auth inviteUserByEmail failed'
          )
        } else {
          signupEmailSent = true
          // If the user object exists but is not yet confirmed, we treat it as a new account.
          const confirmedAt = (inviteUserResult as any)?.user?.confirmed_at
          userAlreadyExists = !!confirmedAt
        }
      } catch (authError: any) {
        fastify.log.warn(
          { error: authError },
          'Supabase auth inviteUserByEmail threw'
        )
      }

      const acceptLink = `${config.frontendUrl}/projects?invitation=${token}`
      let inviterEmail: string | null = null
      try {
        const { data: u } = await supabase.auth.admin.getUserById(userId)
        inviterEmail = u?.user?.email ?? null
      } catch {
        // ignore
      }
      const { sent, error: emailError } = await sendInviteEmail({
        to: email,
        projectTitle: project.title || 'Untitled Project',
        inviterEmail,
        acceptLink,
      })
      if (!sent && emailError) {
        fastify.log.warn('Invite email failed:', emailError)
        return reply.send({
          success: true,
          invitationCreated: true,
          emailSent: false,
          signupEmailSent,
          userAlreadyExists,
          message:
            'Invitation created but email could not be sent. Share the accept link with the invitee.',
          acceptLink,
        })
      }
      return reply.send({
        success: true,
        invitationCreated: true,
        emailSent: true,
        signupEmailSent,
        userAlreadyExists,
      })
    } catch (error: any) {
      fastify.log.error(error)
      const msg = error?.message || String(error)
      const hint = /does not exist|relation.*project_members/i.test(msg)
        ? ' Run the migration: backend/database/migration_project_invitations.sql in your Supabase SQL editor.'
        : ''
      reply.status(500).send({
        error: 'Failed to send invitation',
        message: msg + hint,
      })
    }
  })

  // Delete project (only if owned by current user)
  fastify.delete('/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    const userId = getCurrentUserId(request)
    
    try {
      const { data: project, error: fetchError } = await supabase
        .from('projects')
        .select('id')
        .eq('id', id)
        .eq('user_id', userId)
        .maybeSingle()
      if (fetchError) throw fetchError
      if (!project) {
        reply.status(404).send({ error: 'Project not found' })
        return
      }
      const { error: deleteError } = await supabase.from('projects').delete().eq('id', id)
      if (deleteError) throw deleteError
      return { success: true }
    } catch (error: any) {
      fastify.log.error(error)
      reply.status(500).send({ error: 'Failed to delete project' })
    }
  })
  
  // Download project PDF (streams with Content-Disposition: attachment so browser downloads instead of opening)
  fastify.get('/:id/pdf', async (request, reply) => {
    const { id } = request.params as { id: string }
    const userId = getCurrentUserId(request)
    try {
      const access = await getProjectAccess(id, userId)
      if (!access.allowed) {
        reply.status(404).send({ error: 'Project not found' })
        return
      }
      const { data: log, error } = await supabase
        .from('compile_logs')
        .select('pdf_url')
        .eq('project_id', id)
        .eq('success', true)
        .not('pdf_url', 'is', null)
        .order('timestamp', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (error || !log?.pdf_url) {
        reply.status(404).send({ error: 'No PDF found. Compile the project first.' })
        return
      }
      const pdfResponse = await fetch(log.pdf_url)
      if (!pdfResponse.ok) {
        reply.status(502).send({ error: 'Failed to fetch PDF from storage' })
        return
      }
      const buffer = Buffer.from(await pdfResponse.arrayBuffer())
      reply
        .header('Content-Type', 'application/pdf')
        .header('Content-Disposition', 'attachment; filename="document.pdf"')
        .send(buffer)
    } catch (error: any) {
      fastify.log.error(error)
      reply.status(500).send({
        error: 'Download failed',
        message: error.message,
      })
    }
  })

  // Export project as Word (.docx) — same content as PDF, requires Pandoc
  fastify.get('/:id/export/docx', async (request, reply) => {
    const { id } = request.params as { id: string }
    const userId = getCurrentUserId(request)
    try {
      const access = await getProjectAccess(id, userId)
      if (!access.allowed) {
        reply.status(404).send({ error: 'Project not found' })
        return
      }
      // Load all .tex files for this project (same set used for PDF compile)
      const { data: files, error: filesError } = await supabase
        .from('project_files')
        .select('file_name, storage_key')
        .eq('project_id', id)
      if (filesError || !files?.length) {
        reply.status(404).send({ error: 'File not found' })
        return
      }
      const texFiles = files.filter((f) => f.file_name.toLowerCase().endsWith('.tex'))
      const fileContentMap = new Map<string, string>()
      for (const f of texFiles) {
        const content = await getProjectFile(f.storage_key)
        fileContentMap.set(f.file_name, content)
        const base = f.file_name.replace(/\.tex$/i, '')
        if (base !== f.file_name) fileContentMap.set(base, content)
      }
      let mainContent = fileContentMap.get('main.tex') ?? fileContentMap.get('main')
      if (!mainContent) {
        reply.status(404).send({ error: 'main.tex not found' })
        return
      }
      // Expand \input{...} and \include{...} so Word has same content as PDF
      const visited = new Set<string>()
      function expand(content: string, baseName: string): string {
        const key = baseName.includes('.') ? baseName : `${baseName}.tex`
        if (visited.has(key)) return content
        visited.add(key)
        return content.replace(/\s*\\(input|include)\s*\{([^}]+)\}/g, (_match, _cmd, file: string) => {
          const raw = file.trim()
          const name = raw.endsWith('.tex') ? raw : `${raw}.tex`
          const base = raw.endsWith('.tex') ? raw.replace(/\.tex$/i, '') : raw
          const included = fileContentMap.get(name) ?? fileContentMap.get(base)
          if (included === undefined) return _match
          return '\n' + expand(included, name) + '\n'
        })
      }
      const fullLatex = expand(mainContent, 'main.tex')
      const docxBuffer = await convertLaTeXToWord(fullLatex)
      reply
        .header('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
        .header('Content-Disposition', 'attachment; filename="document.docx"')
        .send(docxBuffer)
    } catch (error: any) {
      fastify.log.error(error)
      reply.status(500).send({
        error: 'Export failed',
        message: error.message,
      })
    }
  })

  // Get file content (owner or member)
  fastify.get('/:id/files/:fileName', async (request, reply) => {
    const { id, fileName } = request.params as { id: string; fileName: string }
    const userId = getCurrentUserId(request)
    try {
      const access = await getProjectAccess(id, userId)
      if (!access.allowed) {
        reply.status(404).send({ error: 'Project not found' })
        return
      }
      const { data: fileMetadata, error } = await supabase
        .from('project_files')
        .select('storage_key')
        .eq('project_id', id)
        .eq('file_name', fileName)
        .maybeSingle()

      if (error) {
        throw error
      }

      if (!fileMetadata) {
        reply.status(404).send({ error: 'File not found' })
        return
      }
      
      const content = await getProjectFile(fileMetadata.storage_key)
      
      return { content }
    } catch (error: any) {
      fastify.log.error(error)
      reply.status(500).send({ error: 'Failed to fetch file' })
    }
  })
  
  // Update file content (owner or member with editor role)
  fastify.put('/:id/files/:fileName', async (request, reply) => {
    const { id, fileName } = request.params as { id: string; fileName: string }
    const { content } = request.body as { content: string }
    const userId = getCurrentUserId(request)
    try {
      const access = await getProjectAccess(id, userId)
      if (!access.allowed) {
        reply.status(404).send({ error: 'Project not found' })
        return
      }
      const canEdit = access.role === 'owner' || access.role === 'editor'
      if (!canEdit) {
        reply.status(403).send({ error: 'Viewer cannot edit files' })
        return
      }
      // Save to storage
      const storageKey = await saveProjectFile(id, fileName, content)
      
      // Update or insert file metadata
      const { error: upsertError } = await supabase
        .from('project_files')
        .upsert(
          {
            project_id: id,
            file_name: fileName,
            storage_key: storageKey,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'project_id,file_name' }
        )
      if (upsertError) {
        throw upsertError
      }

      const { error: updateProjectError } = await supabase
        .from('projects')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', id)
      if (updateProjectError) {
        throw updateProjectError
      }
      
      return { success: true }
    } catch (error: any) {
      fastify.log.error(error)
      reply.status(500).send({ error: 'Failed to save file' })
    }
  })

  // Upload image or other files for LaTeX projects (owner or editor)
  fastify.post('/:id/upload-file', async (request, reply) => {
    const { id } = request.params as { id: string }
    const userId = getCurrentUserId(request)
    try {
      const access = await getProjectAccess(id, userId)
      if (!access.allowed) {
        reply.status(404).send({ error: 'Project not found' })
        return
      }
      const canEdit = access.role === 'owner' || access.role === 'editor'
      if (!canEdit) {
        reply.status(403).send({ error: 'Viewer cannot upload files' })
        return
      }
      const data = await request.file()
      
      if (!data) {
        reply.status(400).send({ error: 'No file uploaded' })
        return
      }
      
      // Validate file type (images and LaTeX-related files)
      const allowedTypes = [
        'image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/svg+xml',
        'text/plain', 'application/pdf',
        'application/x-latex', 'application/x-tex'
      ]
      const allowedExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.svg', '.pdf', '.tex', '.cls', '.sty', '.bib']
      
      const fileName = data.filename
      const fileExt = fileName.toLowerCase().substring(fileName.lastIndexOf('.'))
      
      if (!allowedTypes.includes(data.mimetype) && !allowedExtensions.includes(fileExt)) {
        reply.status(400).send({ 
          error: 'Invalid file type. Only images (JPG, PNG, GIF, SVG) and LaTeX files (TEX, CLS, STY, BIB) are allowed.' 
        })
        return
      }
      
      // Check file size (max 10MB)
      const buffer = await data.toBuffer()
      const maxSize = 10 * 1024 * 1024 // 10MB
      if (buffer.length > maxSize) {
        reply.status(400).send({ error: 'File too large. Maximum size is 10MB.' })
        return
      }
      
      // Save to storage
      const storageKey = await saveProjectFile(id, fileName, buffer, data.mimetype)
      
      // Store file metadata
      const { error: upsertError } = await supabase
        .from('project_files')
        .upsert(
          {
            project_id: id,
            file_name: fileName,
            storage_key: storageKey,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'project_id,file_name' }
        )
      if (upsertError) {
        throw upsertError
      }

      // Update project timestamp
      const { error: updateProjectError } = await supabase
        .from('projects')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', id)
      if (updateProjectError) {
        throw updateProjectError
      }
      
      return {
        success: true,
        fileName,
        size: buffer.length,
        storageKey,
      }
    } catch (error: any) {
      fastify.log.error(error)
      reply.status(500).send({ error: 'Upload failed', message: error.message })
    }
  })

  // Get file URL for display/download (owner or member)
  fastify.get('/:id/files/:fileName/url', async (request, reply) => {
    const { id, fileName } = request.params as { id: string; fileName: string }
    const userId = getCurrentUserId(request)
    try {
      const access = await getProjectAccess(id, userId)
      if (!access.allowed) {
        reply.status(404).send({ error: 'Project not found' })
        return
      }
      const { data: fileMetadata, error } = await supabase
        .from('project_files')
        .select('storage_key')
        .eq('project_id', id)
        .eq('file_name', fileName)
        .maybeSingle()

      if (error) {
        throw error
      }

      if (!fileMetadata) {
        reply.status(404).send({ error: 'File not found' })
        return
      }
      
      // Get signed URL for private files (valid for 1 hour)
      const { data: urlData, error: urlError } = await supabase.storage
        .from(STORAGE_BUCKET_PROJECTS)
        .createSignedUrl(fileMetadata.storage_key, 3600)

      if (urlError || !urlData) {
        throw urlError || new Error('Failed to generate file URL')
      }
      
      return { url: urlData.signedUrl }
    } catch (error: any) {
      fastify.log.error(error)
      reply.status(500).send({ error: 'Failed to get file URL' })
    }
  })

  // Delete a file (owner or editor)
  fastify.delete('/:id/files/:fileName', async (request, reply) => {
    const { id, fileName } = request.params as { id: string; fileName: string }
    const userId = getCurrentUserId(request)
    try {
      const access = await getProjectAccess(id, userId)
      if (!access.allowed) {
        reply.status(404).send({ error: 'Project not found' })
        return
      }
      const canEdit = access.role === 'owner' || access.role === 'editor'
      if (!canEdit) {
        reply.status(403).send({ error: 'Viewer cannot delete files' })
        return
      }
      const { data: fileMetadata, error } = await supabase
        .from('project_files')
        .select('storage_key')
        .eq('project_id', id)
        .eq('file_name', fileName)
        .maybeSingle()

      if (error) {
        throw error
      }

      if (!fileMetadata) {
        reply.status(404).send({ error: 'File not found' })
        return
      }
      
      // Delete from storage
      const { error: deleteError } = await supabase.storage
        .from(STORAGE_BUCKET_PROJECTS)
        .remove([fileMetadata.storage_key])

      if (deleteError) {
        throw deleteError
      }
      
      // Delete from database
      const { error: dbDeleteError } = await supabase
        .from('project_files')
        .delete()
        .eq('project_id', id)
        .eq('file_name', fileName)

      if (dbDeleteError) {
        throw dbDeleteError
      }
      
      return { success: true }
    } catch (error: any) {
      fastify.log.error(error)
      reply.status(500).send({ error: 'Failed to delete file' })
    }
  })
}

