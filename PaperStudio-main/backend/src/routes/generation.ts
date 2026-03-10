import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { generateIEEEPaper, generatePaperFromTemplate } from '../services/gemini.js'
import { saveProjectFile } from '../services/storage.js'
import { supabase } from '../database/supabase.js'
import { config } from '../config.js'
import { getCurrentUserId } from '../middleware/auth.js'

const GenerateIEEESchema = z.object({
  title: z.string().min(1),
  authors: z.array(z.string()),
  abstractBullets: z.array(z.string()).optional().default([]),
  keywords: z.array(z.string()).optional().default([]),
  sections: z.array(z.string()).optional().default(['Introduction', 'Conclusion']),
  retrievalContext: z.array(z.string()).optional(),
  userGeminiApiKey: z.string().min(10).max(200),
})

export async function generationRoutes(fastify: FastifyInstance) {
  fastify.post('/generate-ieee', async (request, reply) => {
    try {
      const validatedData = GenerateIEEESchema.parse(request.body)
      const { userGeminiApiKey, ...generationInput } = validatedData
      const userId = getCurrentUserId(request)
      
      // Generate paper with Gemini
      const result = await generateIEEEPaper(generationInput, userGeminiApiKey)
      
      // Create project in database (owned by current user)
      const { data: project, error: projectError } = await supabase
        .from('projects')
        .insert({
          title: validatedData.title,
          user_id: userId,
          metadata: { authors: validatedData.authors },
        })
        .select('id, title, created_at, updated_at')
        .single()

      if (projectError) {
        throw projectError
      }

      const projectId = project.id
      
      // Save LaTeX file to storage
      const storageKey = await saveProjectFile(projectId, 'main.tex', result.latexContent)
      
      // Store file metadata
      const { error: fileMetaError } = await supabase.from('project_files').insert({
        project_id: projectId,
        file_name: 'main.tex',
        storage_key: storageKey,
      })
      if (fileMetaError) {
        throw fileMetaError
      }
      
      // Store generation provenance
      const { error: provenanceError } = await supabase.from('generation_provenance').insert({
        project_id: projectId,
        model_version: result.modelVersion,
        prompt_summary: result.promptSummary,
        retrieval_context: result.retrievalContext || null,
      })
      if (provenanceError) {
        throw provenanceError
      }
      
      return {
        success: true,
        projectId,
        title: project.title,
        message: 'Paper generated successfully',
      }
    } catch (error: any) {
      fastify.log.error(error)
      reply.status(500).send({
        success: false,
        error: 'Failed to generate paper',
        message: error.message,
      })
    }
  })

  // New route for template-based generation from chat
  fastify.post('/generate-from-template', async (request, reply) => {
    try {
      const WatchlistPaperSchema = z.object({
        id: z.string(),
        title: z.string(),
        authors: z.array(z.string()),
        journal: z.string(),
        year: z.number(),
        citations: z.number(),
        doi: z.string().optional(),
        abstract: z.string(),
        summary: z.string(),
      })
      
      const GenerateFromTemplateSchema = z.object({
        format: z.string().min(1),
        sectionData: z.record(z.string(), z.string()),
        chatHistory: z.array(z.string()).optional(),
        title: z.string().optional(),
        customTemplate: z.string().optional(),
        watchlistPapers: z.record(z.string(), z.array(WatchlistPaperSchema)).optional(),
        userGeminiApiKey: z.string().min(10).max(200),
      })
      
      const validatedData = GenerateFromTemplateSchema.parse(request.body)
      const { userGeminiApiKey, ...rest } = validatedData
      
      // Generate paper from template
      const result = await generatePaperFromTemplate(
        {
          format: rest.format,
          sectionData: rest.sectionData,
          chatHistory: rest.chatHistory,
          customTemplate: rest.customTemplate,
          watchlistPapers: rest.watchlistPapers,
        },
        userGeminiApiKey,
      )
      
      // Extract title from sectionData or use provided title
      const paperTitle = validatedData.title || validatedData.sectionData.title || 'Untitled Paper'
      
      // Create project in database (owned by current user)
      const userId = getCurrentUserId(request)
      let projectId: string
      let projectTitle: string
      try {
        const { data: project, error: projectError } = await supabase
          .from('projects')
          .insert({
            title: paperTitle,
            user_id: userId,
            metadata: { format: validatedData.format, sections: Object.keys(validatedData.sectionData) },
          })
          .select('id, title, created_at, updated_at')
          .single()

        if (projectError) {
          // Check if it's a connection error
          if (projectError.message?.includes('ENOTFOUND') || 
              projectError.message?.includes('getaddrinfo') ||
              projectError.code === 'PGRST301') {
            throw new Error(
              `Cannot connect to Supabase database. ` +
              `Please check:\n` +
              `1. Your network connection\n` +
              `2. SUPABASE_URL in .env file: ${config.supabaseUrl}\n` +
              `3. If your Supabase project is active (paused projects cannot be accessed)\n` +
              `4. Your Supabase service role key is correct\n\n` +
              `Original error: ${projectError.message}`
            )
          }
          throw projectError
        }

        if (!project?.id) {
          throw new Error('Failed to create project: No project ID returned')
        }

        projectId = project.id
        projectTitle = project.title || paperTitle
      } catch (error: any) {
        // Re-throw with better context
        if (error.message?.includes('ENOTFOUND') || error.message?.includes('getaddrinfo')) {
          throw new Error(
            `Database connection failed: Cannot resolve Supabase hostname.\n` +
            `Check your SUPABASE_URL: ${config.supabaseUrl}\n` +
            `The Supabase project might be paused or the URL might be incorrect.\n` +
            `Original error: ${error.message}`
          )
        }
        throw error
      }
      
      // Save LaTeX file to storage
      const storageKey = await saveProjectFile(projectId, 'main.tex', result.latexContent)
      
      // Store file metadata
      const { error: fileMetaError } = await supabase.from('project_files').insert({
        project_id: projectId,
        file_name: 'main.tex',
        storage_key: storageKey,
      })
      if (fileMetaError) {
        throw fileMetaError
      }
      
      // Store generation provenance
      const { error: provenanceError } = await supabase.from('generation_provenance').insert({
        project_id: projectId,
        model_version: result.modelVersion,
        prompt_summary: result.promptSummary,
        retrieval_context: result.retrievalContext || null,
      })
      if (provenanceError) {
        throw provenanceError
      }
      
      return {
        success: true,
        projectId,
        title: projectTitle,
        message: 'Paper generated successfully from template',
      }
    } catch (error: any) {
      fastify.log.error(error)
      reply.status(500).send({
        success: false,
        error: 'Failed to generate paper from template',
        message: error.message,
      })
    }
  })
}

