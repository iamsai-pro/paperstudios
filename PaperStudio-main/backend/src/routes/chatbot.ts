import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { chatWithGemini } from '../services/chatbot.js'
import { logAuditEvent } from '../services/audit-log.js'
import { getCurrentUserId } from '../middleware/auth.js'
import { supabase } from '../database/supabase.js'

const ChatRequestSchema = z.object({
  message: z.string().min(1).max(2000),
  conversationHistory: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string(),
      }),
    )
    .optional(),
  sessionId: z.string().uuid().optional(),
  apiPreference: z.enum(['auto', 'free_only', 'user_only']).optional(),
  userGeminiApiKey: z.string().min(10).max(200).optional(),
})

export async function chatbotRoutes(fastify: FastifyInstance) {
  // List recent chat sessions for the current user
  fastify.get('/sessions', async (request, reply) => {
    try {
      const userId = getCurrentUserId(request)
      if (!supabase) {
        return reply.status(503).send({ error: 'Database not available' })
      }
      const { data, error } = await supabase
        .from('chat_sessions')
        .select('id, title, created_at, updated_at')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false })
        .limit(50)
      if (error) {
        fastify.log.error(error)
        return reply.status(500).send({ error: 'Failed to fetch sessions' })
      }
      return { sessions: data ?? [] }
    } catch (error: any) {
      fastify.log.error(error)
      return reply.status(500).send({ error: 'Failed to fetch sessions' })
    }
  })

  // Create a new chat session
  fastify.post('/sessions', async (request, reply) => {
    try {
      const userId = getCurrentUserId(request)
      if (!supabase) {
        return reply.status(503).send({ error: 'Database not available' })
      }
      const { data, error } = await supabase
        .from('chat_sessions')
        .insert({ user_id: userId, title: 'New Chat' })
        .select('id, title, created_at, updated_at')
        .single()
      if (error) {
        fastify.log.error(error)
        return reply.status(500).send({ error: 'Failed to create session' })
      }
      return data
    } catch (error: any) {
      fastify.log.error(error)
      return reply.status(500).send({ error: 'Failed to create session' })
    }
  })

  // Get a single session with messages
  fastify.get('/sessions/:id', async (request, reply) => {
    try {
      const userId = getCurrentUserId(request)
      const { id } = request.params as { id: string }
      if (!supabase) {
        return reply.status(503).send({ error: 'Database not available' })
      }
      const { data: session, error: sessionError } = await supabase
        .from('chat_sessions')
        .select('id, title, created_at, updated_at')
        .eq('id', id)
        .eq('user_id', userId)
        .single()
      if (sessionError || !session) {
        return reply.status(404).send({ error: 'Session not found' })
      }
      const { data: messages, error: messagesError } = await supabase
        .from('chat_messages')
        .select('id, role, content, created_at')
        .eq('session_id', id)
        .order('created_at', { ascending: true })
      if (messagesError) {
        fastify.log.error(messagesError)
        return reply.status(500).send({ error: 'Failed to fetch messages' })
      }
      return { ...session, messages: messages ?? [] }
    } catch (error: any) {
      fastify.log.error(error)
      return reply.status(500).send({ error: 'Failed to fetch session' })
    }
  })

  // Update session title
  fastify.patch('/sessions/:id', async (request, reply) => {
    try {
      const userId = getCurrentUserId(request)
      const { id } = request.params as { id: string }
      const bodySchema = z.object({ title: z.string().min(1).max(500) })
      const { title } = bodySchema.parse(request.body)
      if (!supabase) {
        return reply.status(503).send({ error: 'Database not available' })
      }
      const { data, error } = await supabase
        .from('chat_sessions')
        .update({ title, updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('user_id', userId)
        .select('id, title, updated_at')
        .single()
      if (error) {
        fastify.log.error(error)
        return reply.status(500).send({ error: 'Failed to update session' })
      }
      if (!data) {
        return reply.status(404).send({ error: 'Session not found' })
      }
      return data
    } catch (error: any) {
      fastify.log.error(error)
      return reply.status(500).send({ error: 'Failed to update session' })
    }
  })

  fastify.post('/chat', async (request, reply) => {
    try {
      const validatedData = ChatRequestSchema.parse(request.body)
      
      // Log the chat request for audit (non-blocking)
      logAuditEvent({
        action: 'CHAT_MESSAGE',
        details: {
          messageLength: validatedData.message.length,
          hasHistory: !!validatedData.conversationHistory,
          historyLength: validatedData.conversationHistory?.length || 0,
        },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      }).catch(err => {
        // Silently fail if database is not available
        fastify.log.warn('Audit logging failed (database may not be available):', err.message)
      })
      
      // Get response from Gemini (with optional API preference and user-provided key)
      const result = await chatWithGemini({
        message: validatedData.message,
        conversationHistory: validatedData.conversationHistory,
        apiPreference: validatedData.apiPreference,
        userGeminiApiKey: validatedData.userGeminiApiKey,
      })
      
      // If sessionId provided, persist user message and assistant response
      const sessionId = validatedData.sessionId
      if (sessionId && supabase) {
        const userId = getCurrentUserId(request)
        const { data: session } = await supabase
          .from('chat_sessions')
          .select('id')
          .eq('id', sessionId)
          .eq('user_id', userId)
          .single()
        if (session) {
          await supabase.from('chat_messages').insert([
            { session_id: sessionId, role: 'user', content: validatedData.message },
            { session_id: sessionId, role: 'assistant', content: result.response },
          ])
          await supabase
            .from('chat_sessions')
            .update({ updated_at: new Date().toISOString() })
            .eq('id', sessionId)
        }
      }
      
      return {
        success: true,
        response: result.response,
        modelVersion: result.modelVersion,
      }
    } catch (error: any) {
      fastify.log.error({
        message: error.message,
        name: error.name,
        stack: error.stack,
        code: error.code,
        status: error.status,
      }, 'Chatbot route error')
      
      // Provide more specific error messages
      const rawMessage = String(error?.message || '')
      // Map common Gemini/config errors to proper HTTP codes (don’t leak 500s for user/config issues).
      let statusCode: number = error.statusCode || error.status || 500
      let errorMessage = error.message || 'Failed to process chat message'
      
      // Handle specific Gemini API errors (chat is user-key-only)
      if (rawMessage.includes('No user Gemini API key')) {
        statusCode = 400
        errorMessage =
          'No Gemini API key found. Add a personal key in Settings → API settings.';
      } else if (rawMessage.includes('Gemini API key is not configured') || rawMessage.includes('No server Gemini API key configured')) {
        statusCode = 400
        errorMessage =
          'Gemini API key is not configured. Add a personal key in Settings → API settings.';
      } else if (rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('Gemini API key is invalid')) {
        statusCode = 401
        errorMessage =
          'Invalid Gemini API key. Your personal key in API Settings is invalid or revoked. Generate a new key in Google AI Studio and update it, then try again.';
      } else if (rawMessage.includes('MODEL_NOT_FOUND') || rawMessage.toLowerCase().includes('model not found')) {
        statusCode = 400
        errorMessage = 'Gemini model not found. Please check the model name.'
      } else if (rawMessage.toLowerCase().includes('quota') || rawMessage.includes('429')) {
        statusCode = 429
        errorMessage = 'API quota exceeded. Please try again later or check your API limits.'
      } else if (rawMessage.toLowerCase().includes('network error') || rawMessage.toLowerCase().includes('failed to fetch')) {
        // Usually transient; treat as a gateway-style failure rather than an internal crash.
        statusCode = 502
        errorMessage = 'Network error while contacting Gemini. Please check your connection and try again.'
      }
      
      reply.status(statusCode).send({
        success: false,
        error: 'Failed to process chat message',
        message: errorMessage,
        details: process.env.NODE_ENV === 'development' ? {
          originalError: error.message,
          stack: error.stack,
          name: error.name,
        } : undefined,
      })
    }
  })
}

