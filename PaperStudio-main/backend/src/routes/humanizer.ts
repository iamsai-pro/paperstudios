import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { 
  maximumHumanize, 
  quickHumanize, 
  academicHumanize,
  HumanizeOptions 
} from '../services/humanizer.js'

const HumanizeSchema = z.object({
  text: z.string().min(50, 'Text must be at least 50 characters'),
  mode: z.enum(['maximum', 'quick', 'academic']).optional().default('maximum'),
  options: z.object({
    intensity: z.number().min(0).max(1).optional(),
    preserveTechnicalTerms: z.boolean().optional(),
    style: z.enum(['casual', 'academic', 'professional']).optional(),
    enableDrift: z.boolean().optional(),
    enableRhythmChaos: z.boolean().optional(),
  }).optional(),
})

export async function humanizerRoutes(fastify: FastifyInstance) {
  /**
   * POST /humanize
   * 
   * Transform AI-generated text to minimize detection patterns
   * by introducing human cognitive writing signatures.
   */
  fastify.post('/humanize', async (request, reply) => {
    try {
      const { text, mode, options } = HumanizeSchema.parse(request.body)
      
      let result
      
      switch (mode) {
        case 'quick':
          result = {
            humanizedText: quickHumanize(text),
            mode: 'quick',
            transformationsApplied: ['Light humanization'],
            stats: {
              originalWordCount: text.split(/\s+/).length,
              finalWordCount: quickHumanize(text).split(/\s+/).length,
            }
          }
          break
          
        case 'academic':
          result = {
            humanizedText: academicHumanize(text),
            mode: 'academic',
            transformationsApplied: ['Academic humanization'],
            stats: {
              originalWordCount: text.split(/\s+/).length,
              finalWordCount: academicHumanize(text).split(/\s+/).length,
            }
          }
          break
          
        case 'maximum':
        default:
          const fullResult = maximumHumanize(text, options as HumanizeOptions)
          result = {
            humanizedText: fullResult.humanizedText,
            mode: 'maximum',
            transformationsApplied: fullResult.transformationsApplied,
            stats: fullResult.stats,
          }
          break
      }
      
      return result
      
    } catch (error: any) {
      if (error.name === 'ZodError') {
        reply.status(400).send({
          error: 'Validation error',
          details: error.errors,
        })
        return
      }
      
      fastify.log.error(error)
      reply.status(500).send({
        error: 'Failed to humanize text',
        message: error.message,
      })
    }
  })

  /**
   * POST /humanize/batch
   * 
   * Transform multiple text segments at once
   */
  fastify.post('/humanize/batch', async (request, reply) => {
    const BatchSchema = z.object({
      texts: z.array(z.string().min(20)).min(1).max(10),
      mode: z.enum(['maximum', 'quick', 'academic']).optional().default('maximum'),
      options: z.object({
        intensity: z.number().min(0).max(1).optional(),
        preserveTechnicalTerms: z.boolean().optional(),
        style: z.enum(['casual', 'academic', 'professional']).optional(),
        enableDrift: z.boolean().optional(),
        enableRhythmChaos: z.boolean().optional(),
      }).optional(),
    })
    
    try {
      const { texts, mode, options } = BatchSchema.parse(request.body)
      
      const results = texts.map(text => {
        switch (mode) {
          case 'quick':
            return quickHumanize(text)
          case 'academic':
            return academicHumanize(text)
          case 'maximum':
          default:
            return maximumHumanize(text, options as HumanizeOptions).humanizedText
        }
      })
      
      return {
        results,
        mode,
        count: results.length,
      }
      
    } catch (error: any) {
      if (error.name === 'ZodError') {
        reply.status(400).send({
          error: 'Validation error',
          details: error.errors,
        })
        return
      }
      
      fastify.log.error(error)
      reply.status(500).send({
        error: 'Failed to humanize texts',
        message: error.message,
      })
    }
  })

  /**
   * GET /humanize/info
   * 
   * Get information about the humanization algorithm
   */
  fastify.get('/humanize/info', async () => {
    return {
      name: 'Human-First Rewriting Engine',
      version: '1.0.0',
      modes: {
        maximum: {
          description: 'Full humanization pipeline with all transformations',
          intensity: 0.7,
          features: [
            'Surface pattern destruction',
            'Concept extraction',
            'Memory-based regeneration',
            'Epistemic stance injection',
            'Discourse drift',
            'Rhythm chaos',
            'Structural imperfection',
          ],
        },
        quick: {
          description: 'Light humanization for subtle changes',
          intensity: 0.4,
          features: [
            'Surface pattern destruction',
            'Concept extraction',
            'Memory-based regeneration',
            'Epistemic stance injection',
          ],
        },
        academic: {
          description: 'Academic-style humanization preserving formality',
          intensity: 0.5,
          features: [
            'Surface pattern destruction',
            'Concept extraction',
            'Memory-based regeneration',
            'Academic epistemic stance',
            'Discourse drift',
            'Rhythm chaos',
          ],
        },
      },
      options: {
        intensity: {
          type: 'number',
          range: [0, 1],
          default: 0.7,
          description: 'Strength of humanization transformations',
        },
        preserveTechnicalTerms: {
          type: 'boolean',
          default: false,
          description: 'Keep technical jargon intact',
        },
        style: {
          type: 'enum',
          values: ['casual', 'academic', 'professional'],
          default: 'professional',
          description: 'Target writing style',
        },
        enableDrift: {
          type: 'boolean',
          default: true,
          description: 'Add commentary and asides',
        },
        enableRhythmChaos: {
          type: 'boolean',
          default: true,
          description: 'Vary sentence lengths for natural flow',
        },
      },
    }
  })
}
