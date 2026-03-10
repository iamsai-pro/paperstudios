import Fastify from 'fastify'
import cors from '@fastify/cors'
import multipart from '@fastify/multipart'
import websocket from '@fastify/websocket'
import { config } from './config.js'
import { setupDatabase } from './database/setup.js'
import { projectRoutes } from './routes/projects.js'
import { generationRoutes } from './routes/generation.js'
import { aiDetectorRoutes } from './routes/ai-detector.js'
import { plagiarismRoutes } from './routes/plagiarism.js'
import { compileRoutes } from './routes/compile.js'
import { fileUploadRoutes } from './routes/file-upload.js'
import { chatbotRoutes } from './routes/chatbot.js'
import { paperSearchRoutes } from './routes/paper-search.js'
import { draftRoutes } from './routes/drafts.js'
import { templateConversionRoutes } from './routes/template-conversion.js'
import { humanizerRoutes } from './routes/humanizer.js'
import { invitationRoutes } from './routes/invitations.js'
import { userApiKeyRoutes } from './routes/user-api-keys.js'
import { setupWebSocket } from './websocket/yjs-server.js'

const fastify = Fastify({
  logger: true,
})

// Register plugins — allow deployed frontend (FRONTEND_URL / CORS_ORIGINS) and local dev
await fastify.register(cors, {
  origin: config.corsOrigins.length > 0 ? config.corsOrigins : true,
  credentials: true,
  allowedHeaders: ['Content-Type', 'Authorization'],
})

await fastify.register(multipart, {
  limits: {
    fileSize: config.maxFileSizeMB * 1024 * 1024,
  },
})

// Rate limiting disabled - removed for unlimited requests
// await fastify.register(rateLimit, {
//   max: config.rateLimitMax,
//   timeWindow: config.rateLimitWindow,
// })

await fastify.register(websocket)

try {
  await setupDatabase()
} catch (err: any) {
  console.warn('Database setup failed (some features may not work):', err.message)
  console.warn('Verify Supabase credentials (DATABASE_URL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY).')
}

// Health check
fastify.get('/health', async () => {
  return { status: 'ok', timestamp: new Date().toISOString() }
})

// Register routes
await fastify.register(projectRoutes, { prefix: '/api/projects' })
await fastify.register(generationRoutes, { prefix: '/api' })
await fastify.register(aiDetectorRoutes, { prefix: '/api/ai-detector' })
await fastify.register(plagiarismRoutes, { prefix: '/api/plagiarism' })
await fastify.register(compileRoutes, { prefix: '/api' })
await fastify.register(fileUploadRoutes, { prefix: '/api' })
await fastify.register(chatbotRoutes, { prefix: '/api/chatbot' })
await fastify.register(paperSearchRoutes, { prefix: '/api' })
await fastify.register(draftRoutes, { prefix: '/api/drafts' })
await fastify.register(templateConversionRoutes, { prefix: '/api' })
await fastify.register(humanizerRoutes, { prefix: '/api/humanizer' })
await fastify.register(invitationRoutes, { prefix: '/api/invitations' })
await fastify.register(userApiKeyRoutes, { prefix: '/api/user/api-keys' })

// Setup WebSocket for Yjs
await fastify.register(setupWebSocket, { prefix: '/ws' })

// Start server
const start = async () => {
  try {
    await fastify.listen({ 
      port: config.port, 
      host: '0.0.0.0' 
    })
    console.log(`🚀 PaperStudio backend running on port ${config.port}`)
    console.log(`📊 Health check: http://localhost:${config.port}/health`)
  } catch (err) {
    fastify.log.error(err)
    process.exit(1)
  }
}

start()
