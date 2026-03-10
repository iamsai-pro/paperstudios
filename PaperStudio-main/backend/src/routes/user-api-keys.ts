import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { supabase } from '../database/supabase.js'
import { getCurrentUserId } from '../middleware/auth.js'

export async function userApiKeyRoutes(fastify: FastifyInstance) {
  const createSchema = z.object({
    name: z.string().min(1).max(200),
    provider: z.enum(['gemini']),
    apiKey: z.string().min(10).max(500),
  })

  fastify.get('/', async (request, reply) => {
    const userId = getCurrentUserId(request)
    if (!supabase || !userId) {
      return reply.status(503).send({ error: 'Database not available' })
    }

    try {
      const { data, error } = await supabase
        .from('user_api_keys')
        .select('id, name, provider, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: true })

      if (error) {
        fastify.log.error(error)
        return reply.status(500).send({ error: 'Failed to load API keys' })
      }

      // Never send full api_key back to client.
      return {
        keys: (data || []).map((row: any) => ({
          id: row.id as string,
          name: row.name as string,
          provider: row.provider as string,
          createdAt: row.created_at as string,
        })),
      }
    } catch (e: any) {
      fastify.log.error(e)
      return reply.status(500).send({ error: 'Failed to load API keys' })
    }
  })

  fastify.post('/', async (request, reply) => {
    const userId = getCurrentUserId(request)
    if (!supabase || !userId) {
      return reply.status(503).send({ error: 'Database not available' })
    }

    try {
      const parsed = createSchema.parse(request.body)
      const { name, provider, apiKey } = parsed

      const { data, error } = await supabase
        .from('user_api_keys')
        .insert({
          user_id: userId,
          name,
          provider,
          api_key: apiKey,
        })
        .select('id, name, provider, created_at')
        .single()

      if (error || !data) {
        fastify.log.error(error)
        return reply.status(500).send({ error: 'Failed to save API key' })
      }

      return {
        key: {
          id: data.id as string,
          name: data.name as string,
          provider: data.provider as string,
          createdAt: data.created_at as string,
        },
      }
    } catch (e: any) {
      if (e instanceof z.ZodError) {
        return reply.status(400).send({ error: 'Invalid payload', details: e.flatten() })
      }
      fastify.log.error(e)
      return reply.status(500).send({ error: 'Failed to save API key' })
    }
  })

  fastify.delete('/:id', async (request, reply) => {
    const userId = getCurrentUserId(request)
    if (!supabase || !userId) {
      return reply.status(503).send({ error: 'Database not available' })
    }

    const { id } = request.params as { id: string }

    try {
      const { error } = await supabase
        .from('user_api_keys')
        .delete()
        .eq('id', id)
        .eq('user_id', userId)

      if (error) {
        fastify.log.error(error)
        return reply.status(500).send({ error: 'Failed to delete API key' })
      }

      return { success: true }
    } catch (e: any) {
      fastify.log.error(e)
      return reply.status(500).send({ error: 'Failed to delete API key' })
    }
  })
}

