import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { detectAIContent } from '../services/gemini.js'

const AnalyzeSchema = z.object({
  text: z.string().min(50),
  userGeminiApiKey: z.string().min(10).max(200),
})

export async function aiDetectorRoutes(fastify: FastifyInstance) {
  fastify.post('/analyze', async (request, reply) => {
    try {
      const { text, userGeminiApiKey } = AnalyzeSchema.parse(request.body)
      
      const result = await detectAIContent(text, userGeminiApiKey)
      
      return result
    } catch (error: any) {
      fastify.log.error(error)
      reply.status(500).send({
        error: 'Failed to analyze text',
        message: error.message,
      })
    }
  })
}

