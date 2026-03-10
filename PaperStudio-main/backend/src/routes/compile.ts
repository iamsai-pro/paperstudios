import { FastifyInstance } from 'fastify'
import { compileProject } from '../services/compile-queue.js'
import { supabase } from '../database/supabase.js'
import { getCurrentUserId } from '../middleware/auth.js'
import { getProjectAccess } from '../services/project-access.js'

export async function compileRoutes(fastify: FastifyInstance) {
  // Trigger compilation (owner or editor)
  fastify.post('/projects/:id/compile', async (request, reply) => {
    const { id } = request.params as { id: string }
    const { entryFile } = request.query as { entryFile?: string }
    const userId = getCurrentUserId(request)
    
    const fileName = entryFile || 'main.tex'
    
    try {
      const access = await getProjectAccess(id, userId)
      if (!access.allowed) {
        reply.status(404).send({ error: 'Project not found' })
        return
      }
      const canCompile = access.role === 'owner' || access.role === 'editor'
      if (!canCompile) {
        reply.status(403).send({ error: 'You do not have permission to compile this project' })
        return
      }
      // Get the specified file storage key
      const { data: projectFile, error } = await supabase
        .from('project_files')
        .select('storage_key')
        .eq('project_id', id)
        .eq('file_name', fileName)
        .maybeSingle()

      if (error) {
        throw error
      }

      if (!projectFile) {
        reply.status(404).send({ error: `${fileName} not found` })
        return
      }

      const storageKey = projectFile.storage_key
      console.log(`📦 Storage key retrieved: ${storageKey} for file: ${fileName}`)
      
      const jobResult = await compileProject(id, storageKey, fileName)
      console.log(`📊 Compilation completed:`, {
        success: jobResult.success,
        hasLog: !!jobResult.logOutput,
        logPreview: jobResult.logOutput?.substring(0, 200),
        hasPdfUrl: !!jobResult.pdfUrl,
      })
      
      // Return result with proper status code
      if (jobResult.success) {
        return jobResult
      } else {
        console.log(`❌ Compilation failed, returning 400 with log`)
        reply.status(400).send({
          success: false,
          log: jobResult.logOutput,
          message: 'Compilation failed. Check the log for details.',
        })
        return
      }
    } catch (error: any) {
      fastify.log.error('Compilation error:', error)
      reply.status(500).send({ 
        success: false,
        error: 'Compilation failed',
        log: error.message || 'Unknown error occurred',
        message: error.message || 'Failed to compile LaTeX document',
      })
    }
  })
  
  // Get compile history (owner or member)
  fastify.get('/projects/:id/compile-logs', async (request, reply) => {
    const { id } = request.params as { id: string }
    const userId = getCurrentUserId(request)
    try {
      const access = await getProjectAccess(id, userId)
      if (!access.allowed) {
        reply.status(404).send({ error: 'Project not found' })
        return
      }
      const { data, error } = await supabase
        .from('compile_logs')
        .select('id, timestamp, success, log_output, pdf_url')
        .eq('project_id', id)
        .order('timestamp', { ascending: false })
        .limit(10)

      if (error) {
        throw error
      }

      return { logs: data ?? [] }
    } catch (error: any) {
      fastify.log.error(error)
      reply.status(500).send({ error: 'Failed to fetch logs' })
    }
  })
}

