import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { detectPlagiarism } from '../services/gemini.js'

const AnalyzeSchema = z.object({
  text: z.string().min(50),
  userGeminiApiKey: z.string().min(10).max(200),
})

export async function plagiarismRoutes(fastify: FastifyInstance) {
  fastify.post('/analyze', async (request, reply) => {
    try {
      const { text, userGeminiApiKey } = AnalyzeSchema.parse(request.body)

      const result = await detectPlagiarism(text, userGeminiApiKey)

      return result
    } catch (error: unknown) {
      const err = error as Error
      fastify.log.error(err)
      reply.status(500).send({
        error: 'Failed to analyze text for plagiarism',
        message: err.message,
      })
    }
  })
}
