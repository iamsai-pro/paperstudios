import { FastifyInstance } from 'fastify'
import * as Y from 'yjs'

// Store Yjs documents in memory (in production, persist to a durable store)
const docs = new Map<string, Y.Doc>()

export async function setupWebSocket(fastify: FastifyInstance) {
  fastify.get('/collab/:projectId', { websocket: true }, (connection, req) => {
    const { projectId } = req.params as { projectId: string }
    const ws = connection.socket
    
    // Get or create Y.Doc for this project
    let doc = docs.get(projectId)
    if (!doc) {
      doc = new Y.Doc()
      docs.set(projectId, doc)
    }
    
    console.log(`📡 WebSocket connected for project ${projectId}`)
    
    // Send initial state
    const stateVector = Y.encodeStateAsUpdate(doc)
    ws.send(Buffer.from(stateVector))
    
    // Handle incoming updates
    ws.on('message', (message: Buffer) => {
      try {
        Y.applyUpdate(doc, message)
        
        // Broadcast to other clients (simplified - should track connections per project)
        // In production, use y-websocket package properly
        
      } catch (error) {
        console.error('Error applying Yjs update:', error)
      }
    })
    
    ws.on('close', () => {
      console.log(`📡 WebSocket disconnected for project ${projectId}`)
    })
    
    ws.on('error', (error: Error) => {
      console.error('WebSocket error:', error)
    })
  })
}

