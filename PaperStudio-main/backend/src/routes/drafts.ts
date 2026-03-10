import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { extractSectionsFromChatHistory } from '../services/gemini.js'

type ChatRole = 'user' | 'assistant'

interface ChatMessage {
  role: ChatRole
  content: string
  timestamp?: string
}

interface DraftVersion {
  id: string
  sourceIndex: number
  role: ChatRole
  content: string
  createdAt?: string
  sections: Record<string, string>
  score: number
}

const DraftReviewRequestSchema = z.object({
  conversationHistory: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string(),
        timestamp: z.string().optional(),
      }),
    )
    .nonempty(),
  userGeminiApiKey: z.string().min(10).max(200),
})

function extractSectionsFromContent(content: string): Record<string, string> {
  const sectionKeys = [
    'title',
    'abstract',
    'introduction',
    'related work',
    'method',
    'methodology',
    'implementation',
    'results',
    'conclusion',
    'future work',
    'references',
  ]

  const lower = content.toLowerCase()
  const indices: { key: string; index: number }[] = []

  for (const key of sectionKeys) {
    const idx = lower.indexOf(key)
    if (idx !== -1) {
      indices.push({ key, index: idx })
    }
  }

  if (indices.length === 0) {
    return {}
  }

  indices.sort((a, b) => a.index - b.index)

  const sections: Record<string, string> = {}
  for (let i = 0; i < indices.length; i++) {
    const current = indices[i]
    const next = indices[i + 1]
    const start = current.index
    const end = next ? next.index : content.length
    const rawText = content.slice(start, end).trim()

    const normalizedKey = (() => {
      if (current.key.includes('related')) return 'relatedWork'
      if (current.key.includes('method')) return 'method'
      if (current.key.includes('implementation')) return 'implementation'
      if (current.key.includes('result')) return 'results'
      if (current.key.includes('future')) return 'futureWork'
      return current.key.replace(/\s+/g, '')
    })()

    if (!sections[normalizedKey]) {
      sections[normalizedKey] = rawText
    }
  }

  return sections
}

function buildDraftVersionsFromMessages(messages: ChatMessage[]): DraftVersion[] {
  const candidates: DraftVersion[] = []

  messages.forEach((msg, index) => {
    if (msg.role !== 'assistant') return
    const text = msg.content?.trim() || ''
    if (text.length < 400) return

    const hasKeyHeadings =
      /abstract/i.test(text) &&
      /introduction/i.test(text) &&
      /(results|evaluation)/i.test(text) &&
      /(conclusion|discussion)/i.test(text)

    if (!hasKeyHeadings) return

    const sections = extractSectionsFromContent(text)
    const sectionCount = Object.keys(sections).length

    const lengthScore = Math.min(3, Math.floor(text.length / 800))
    const coverageScore = sectionCount
    const recencyScore = index

    const score = coverageScore * 2 + lengthScore + recencyScore * 0.1

    candidates.push({
      id: `v-${index}`,
      sourceIndex: index,
      role: msg.role,
      content: text,
      createdAt: msg.timestamp,
      sections,
      score,
    })
  })

  return candidates.sort((a, b) => b.score - a.score)
}

export async function draftRoutes(fastify: FastifyInstance) {
  fastify.post('/review-from-chat', async (request, reply) => {
    try {
      const { conversationHistory, userGeminiApiKey } = DraftReviewRequestSchema.parse(request.body)

      const messages: ChatMessage[] = conversationHistory.map((msg) => ({
        role: msg.role,
        content: msg.content,
        timestamp: msg.timestamp,
      }))

      // 1) Heuristic candidates from existing assistant messages
      let versions = buildDraftVersionsFromMessages(messages)

      // 2) Only if heuristic fails, fall back to AI-structured sections (single Gemini call)
      if (versions.length === 0) {
        try {
          const aiSections = await extractSectionsFromChatHistory(messages, userGeminiApiKey)
          const nonEmptyKeys = Object.keys(aiSections).filter(
            (k) => typeof aiSections[k] === 'string' && aiSections[k].trim().length > 0,
          )

          if (nonEmptyKeys.length > 0) {
            const combinedContent = messages
              .filter((m) => m.role === 'assistant')
              .map((m) => m.content)
              .join('\n\n')

            const lastAssistant = messages.slice().reverse().find((m) => m.role === 'assistant')
            const aiVersion: DraftVersion = {
              id: 'ai-structured',
              sourceIndex: messages.length,
              role: 'assistant',
              content: combinedContent,
              createdAt: lastAssistant?.timestamp ?? new Date().toISOString(),
              sections: aiSections,
              score: nonEmptyKeys.length * 3 + Math.min(5, Math.floor(combinedContent.length / 800)),
            }

            versions = [aiVersion]
          }
        } catch (aiError: any) {
          fastify.log.warn(
            {
              message: aiError.message,
              name: aiError.name,
            },
            'AI-based section extraction failed; no heuristic versions available',
          )
        }
      }

      if (versions.length === 0) {
        return {
          success: true,
          bestVersion: null,
          versions: [],
          message: 'No suitable draft versions found in chat history.',
        }
      }

      const [bestVersion, ...otherVersions] = versions

      return {
        success: true,
        bestVersion,
        versions: [bestVersion, ...otherVersions],
      }
    } catch (error: any) {
      fastify.log.error(
        {
          message: error.message,
          name: error.name,
          stack: error.stack,
        },
        'Draft review-from-chat route error',
      )

      reply.status(400).send({
        success: false,
        error: 'Failed to analyze chat history for draft versions',
        message: error.message || 'Invalid request body',
      })
    }
  })
}


