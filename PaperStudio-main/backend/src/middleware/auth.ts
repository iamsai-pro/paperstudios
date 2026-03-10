import { FastifyRequest, FastifyReply } from 'fastify'
import jwt from 'jsonwebtoken'
import { config } from '../config.js'

/** System user ID for unauthenticated / anonymous requests */
export const SYSTEM_USER_ID = '00000000-0000-0000-0000-000000000000'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/**
 * Resolve the current user ID from the request (for database abstraction by user).
 * - Authorization: Bearer <jwt> — if Supabase JWT secret is set, verifies JWT and returns payload.sub (user id)
 * - Authorization: Bearer <uuid> — treats token as user id (legacy)
 * - X-User-Id: <uuid> header
 * - Returns SYSTEM_USER_ID when no valid user is present (anonymous usage)
 */
export function getCurrentUserId(request: FastifyRequest): string {
  const authHeader = request.headers.authorization
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.substring(7).trim()
    if (!token) return SYSTEM_USER_ID
    // JWT format (three base64 parts separated by dots)
    if (token.includes('.') && config.supabaseJwtSecret) {
      try {
        const decoded = jwt.verify(token, config.supabaseJwtSecret, { algorithms: ['HS256'] }) as { sub?: string }
        const sub = decoded?.sub
        if (typeof sub === 'string' && UUID_REGEX.test(sub)) return sub
      } catch {
        // Invalid or expired JWT — fall through to legacy / anonymous
      }
    }
    if (UUID_REGEX.test(token)) return token
  }
  const xUserId = request.headers['x-user-id']
  const id = typeof xUserId === 'string' ? xUserId.trim() : Array.isArray(xUserId) ? xUserId[0]?.trim() : undefined
  if (id && UUID_REGEX.test(id)) return id
  return SYSTEM_USER_ID
}

/**
 * JWT authentication middleware
 * In production, integrate with @fastify/jwt and validate tokens
 */
export async function authenticateRequest(
  request: FastifyRequest,
  reply: FastifyReply
) {
  try {
    const authHeader = request.headers.authorization
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      reply.status(401).send({ error: 'Missing or invalid authorization header' })
      return
    }
    
    const token = authHeader.substring(7)
    
    // TODO: Validate JWT token
    // const decoded = jwt.verify(token, config.jwtSecret)
    // request.user = decoded
    
    // For now, allow all requests in development
    if (config.nodeEnv === 'development') {
      return
    }
    
    reply.status(401).send({ error: 'Invalid token' })
  } catch (error) {
    reply.status(401).send({ error: 'Authentication failed' })
  }
}

/**
 * Rate limiting for AI generation endpoints
 * DISABLED - Rate limiting has been removed for unlimited requests
 * 
 * @deprecated This function is no longer used. Rate limiting has been disabled.
 */
export function checkRateLimit(maxRequests: number = 500, windowMs: number = 3600000) {
  // Rate limiting disabled - always allow requests
  return async (request: FastifyRequest, reply: FastifyReply) => {
    // No rate limiting - allow all requests
    return
  }
}

/**
 * Input sanitization for LaTeX content
 * Prevents injection of shell commands
 */
export function sanitizeLatexInput(content: string): string {
  // Remove dangerous commands
  const dangerous = [
    '\\write18',
    '\\input{|',
    '\\openout',
    '\\immediate',
    '\\special',
  ]
  
  let sanitized = content
  dangerous.forEach(cmd => {
    sanitized = sanitized.replace(new RegExp(cmd, 'gi'), '% REMOVED: ' + cmd)
  })
  
  return sanitized
}

