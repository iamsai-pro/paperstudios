import { FastifyInstance } from 'fastify'
import { saveProjectFile } from '../services/storage.js'
import { extractTextFromPDF } from '../services/rag.js'
import { supabase } from '../database/supabase.js'
import { getCurrentUserId } from '../middleware/auth.js'

export async function fileUploadRoutes(fastify: FastifyInstance) {
  // Upload source documents for RAG (project must belong to current user)
  fastify.post('/projects/:id/upload', async (request, reply) => {
    const { id } = request.params as { id: string }
    const userId = getCurrentUserId(request)
    try {
      const { data: project } = await supabase.from('projects').select('id').eq('id', id).eq('user_id', userId).maybeSingle()
      if (!project) {
        reply.status(404).send({ error: 'Project not found' })
        return
      }
      const data = await request.file()
      
      if (!data) {
        reply.status(400).send({ error: 'No file uploaded' })
        return
      }
      
      // Validate file type
      const allowedTypes = ['application/pdf', 'text/plain']
      if (!allowedTypes.includes(data.mimetype)) {
        reply.status(400).send({ error: 'Invalid file type. Only PDF and TXT allowed.' })
        return
      }
      
      // Read file buffer
      const buffer = await data.toBuffer()
      
      // Extract text if PDF
      let textContent = ''
      if (data.mimetype === 'application/pdf') {
        textContent = await extractTextFromPDF(buffer)
      } else {
        textContent = buffer.toString('utf-8')
      }
      
      // Save to storage
      const fileName = `sources/${data.filename}`
      const storageKey = await saveProjectFile(id, fileName, buffer)
      
      // Store file metadata with extracted text
      const { error: fileMetaError } = await supabase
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
      if (fileMetaError) {
        throw fileMetaError
      }

      const { data: projectRow, error: fetchProjectError } = await supabase
        .from('projects')
        .select('metadata')
        .eq('id', id)
        .maybeSingle()
      if (fetchProjectError) {
        throw fetchProjectError
      }
      if (!projectRow) {
        reply.status(404).send({ error: 'Project not found' })
        return
      }

      const metadata = (projectRow.metadata as Record<string, any>) || {}
      const sources = Array.isArray(metadata.sources) ? metadata.sources : []
      const updatedSources = [
        ...sources,
        { fileName, textContent: textContent.substring(0, 5000) },
      ]

      const { error: metadataUpdateError } = await supabase
        .from('projects')
        .update({
          metadata: { ...metadata, sources: updatedSources },
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
      if (metadataUpdateError) {
        throw metadataUpdateError
      }
      
      return {
        success: true,
        fileName: data.filename,
        size: buffer.length,
      }
    } catch (error: any) {
      fastify.log.error(error)
      reply.status(500).send({ error: 'Upload failed', message: error.message })
    }
  })
  
  // List uploaded source documents (project must belong to current user)
  fastify.get('/projects/:id/sources', async (request, reply) => {
    const { id } = request.params as { id: string }
    const userId = getCurrentUserId(request)
    try {
      const { data, error } = await supabase
        .from('projects')
        .select('metadata')
        .eq('id', id)
        .eq('user_id', userId)
        .maybeSingle()

      if (error) {
        throw error
      }

      if (!data) {
        reply.status(404).send({ error: 'Project not found' })
        return
      }
      
      return {
        sources: (data.metadata?.sources as any[]) || [],
      }
    } catch (error: any) {
      fastify.log.error(error)
      reply.status(500).send({ error: 'Failed to fetch sources' })
    }
  })
}

