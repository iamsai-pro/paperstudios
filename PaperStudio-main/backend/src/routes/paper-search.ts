/**
 * PROPRIETARY SOFTWARE - Copyright (c) 2024 PaperStudio. All Rights Reserved.
 * 
 * This file contains proprietary methodology for scholarly content retrieval:
 * - Multi-phase API-first approach with conditional open-access scraping
 * - PDF parsing and text extraction pipeline
 * - HTML/XML parsing using cheerio for fast, reliable extraction
 * 
 * UNAUTHORIZED USE, COPYING, OR DISTRIBUTION IS STRICTLY PROHIBITED.
 * This methodology is protected by copyright, trade secret, and patent laws.
 * 
 * For licensing inquiries: legal@paperstudio.app
 */

import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { createRequire } from 'module'
import * as cheerio from 'cheerio'
import { getCurrentUserId } from '../middleware/auth.js'
import { supabase } from '../database/supabase.js'
import { chatWithGemini } from '../services/chatbot.js'
import { config } from '../config.js'

// pdf-parse is a CommonJS module, so we need to use require
const require = createRequire(import.meta.url)
const pdfParse = require('pdf-parse')

const SearchPapersSchema = z.object({
  query: z.string().min(1),
  limit: z.number().optional().default(10),
  offset: z.number().optional().default(0),
  sortBy: z.enum(['relevance', 'date', 'citations']).optional().default('relevance'),
})

interface PaperResult {
  id: string
  title: string
  authors: string[]
  journal: string
  year: number
  citations: number
  doi?: string
  abstract: string
  summary: string
  relevance: 'relevant' | 'not-relevant'
  fullTextAvailable?: boolean
  pdfLink?: string
}

// Search papers using OpenAlex API (primary) with fallbacks to other APIs
async function searchPapers(query: string, limit: number = 10, offset: number = 0): Promise<PaperResult[]> {
  const errors: Array<{ source: string; error: any }> = []
  
  try {
    // Try OpenAlex first (best option - free, no API key needed)
    const papers = await searchOpenAlex(query, limit, offset)
    if (papers.length > 0) {
      return papers
    }
  } catch (error: any) {
    errors.push({ source: 'OpenAlex', error })
    console.error('[Search] OpenAlex search failed:', {
      query,
      error: error.message || error,
      status: error.status,
    })
  }

  try {
    // Fallback to arXiv
    const papers = await searchArxiv(query, limit, offset)
    if (papers.length > 0) {
      return papers
    }
  } catch (error: any) {
    errors.push({ source: 'arXiv', error })
    console.error('[Search] arXiv search failed:', {
      query,
      error: error.message || error,
      status: error.status,
    })
  }

  try {
    // Fallback to Semantic Scholar
    const papers = await searchSemanticScholar(query, limit, offset)
    if (papers.length > 0) {
      return papers
    }
  } catch (error: any) {
    errors.push({ source: 'SemanticScholar', error })
    console.error('[Search] Semantic Scholar search failed:', {
      query,
      error: error.message || error,
      status: error.status,
    })
  }

  // If all APIs fail, return mock data as last resort
  console.warn('[Search] All API searches failed, using mock data', {
    query,
    errors: errors.map(e => ({ source: e.source, message: e.error?.message || 'Unknown error' })),
  })
  return getMockPapers(query, limit, offset)
}

// OpenAlex API - Primary source (free, no API key, 200M+ papers)
async function searchOpenAlex(query: string, limit: number, offset: number = 0): Promise<PaperResult[]> {
  const page = Math.floor(offset / limit) + 1
  const url = `https://api.openalex.org/works?search=${encodeURIComponent(query)}&per_page=${Math.min(limit, 25)}&page=${page}&sort=relevance_score:desc`
  
  // Add timeout to fetch
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 15000) // 15 second timeout
  
  let response: Response
  try {
    response = await fetch(url, {
      headers: {
        'User-Agent': 'PaperStudio/1.0'
      },
      signal: controller.signal
    })
    
    clearTimeout(timeoutId)

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'Unknown error')
      throw new Error(`OpenAlex API error: ${response.status} - ${errorText.substring(0, 100)}`)
    }
  } catch (error: any) {
    clearTimeout(timeoutId)
    if (error.name === 'AbortError') {
      throw new Error('OpenAlex API request timed out')
    }
    throw error
  }

  const data = await response.json() as { results?: any[] }
  const results: PaperResult[] = []

  for (const work of data.results || []) {
    const authors = work.authorships?.map((a: any) => a.author.display_name) || []
    const primaryLocation = work.primary_location
    const journal = primaryLocation?.source?.display_name || 
                    work.primary_location?.source?.host_organization_name || 
                    'Unknown Journal'
    
    results.push({
      id: work.id?.split('/').pop() || work.id || Math.random().toString(),
      title: work.title || 'Untitled',
      authors: authors.slice(0, 4), // Limit to 4 authors
      journal: journal,
      year: work.publication_year || new Date().getFullYear(),
      citations: work.cited_by_count || 0,
      doi: work.doi || undefined,
      abstract: work.abstract_inverted_index ? reconstructAbstract(work.abstract_inverted_index) : (work.abstract || ''),
      summary: generateSummary(work.abstract_inverted_index ? reconstructAbstract(work.abstract_inverted_index) : (work.abstract || ''), query),
      relevance: 'relevant', // OpenAlex results are pre-filtered by relevance
      fullTextAvailable: !!work.open_access?.is_oa,
      pdfLink: work.open_access?.oa_url || primaryLocation?.pdf_url || undefined
    })
  }

  return results
}

// arXiv API - Great for CS, AI, ML, Physics papers
async function searchArxiv(query: string, limit: number, offset: number = 0): Promise<PaperResult[]> {
  const start = offset
  const maxResults = Math.min(limit, 100)
  const url = `http://export.arxiv.org/api/query?search_query=${encodeURIComponent(query)}&start=${start}&max_results=${maxResults}&sortBy=relevance&sortOrder=descending`
  
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`arXiv API error: ${response.status}`)
  }

  const xmlText = await response.text()
  // Parse arXiv XML using cheerio (fast and reliable)
  const $ = cheerio.load(xmlText, { xmlMode: true })
  const results: PaperResult[] = []
  
  $('entry').each((i, entry) => {
    if (i >= limit) return false // Stop after limit
    
    const $entry = $(entry)
    const title = $entry.find('title').first().text().replace(/\n/g, ' ').trim()
    const summary = $entry.find('summary').first().text().replace(/\n/g, ' ').trim()
    const authors: string[] = []
    $entry.find('author name').each((_, name) => {
      authors.push($(name).text().trim())
    })
    const published = $entry.find('published').first().text()
    const year = published ? new Date(published).getFullYear() : new Date().getFullYear()
    const id = $entry.find('id').first().text()
    const arxivId = id.split('/').pop()
    
    if (title) {
      results.push({
        id: arxivId || Math.random().toString(),
        title,
        authors: authors.slice(0, 4),
        journal: 'arXiv',
        year,
        citations: 0, // arXiv doesn't provide citation count in basic API
        doi: undefined,
        abstract: summary,
        summary: generateSummary(summary || '', query),
        relevance: 'relevant',
        fullTextAvailable: true,
        pdfLink: arxivId ? `https://arxiv.org/pdf/${arxivId}.pdf` : undefined
      })
    }
  })

  return results
}

// Semantic Scholar API - Great for citation graph and abstracts
async function searchSemanticScholar(query: string, limit: number, offset: number = 0): Promise<PaperResult[]> {
  // Note: Semantic Scholar requires API key for higher rate limits, but basic search works without
  const url = `https://api.semanticscholar.org/graph/v1/paper/search?query=${encodeURIComponent(query)}&offset=${offset}&limit=${Math.min(limit, 100)}&fields=title,authors,abstract,year,citationCount,venue,doi,openAccessPdf`
  
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'PaperStudio/1.0'
    }
  })

  if (!response.ok) {
    throw new Error(`Semantic Scholar API error: ${response.status}`)
  }

  const data = await response.json() as { data?: any[] }
  const results: PaperResult[] = []

  for (const paper of data.data || []) {
    results.push({
      id: paper.paperId || Math.random().toString(),
      title: paper.title || 'Untitled',
      authors: (paper.authors || []).slice(0, 4).map((a: any) => a.name),
      journal: paper.venue || 'Unknown Journal',
      year: paper.year || new Date().getFullYear(),
      citations: paper.citationCount || 0,
      doi: paper.doi || undefined,
      abstract: paper.abstract || '',
      summary: generateSummary(paper.abstract || '', query),
      relevance: 'relevant',
      fullTextAvailable: !!paper.openAccessPdf,
      pdfLink: paper.openAccessPdf?.url || undefined
    })
  }

  return results
}

// Generate a summary based on abstract and query relevance (Elicit-style)
// Elicit approach: Use abstract as ground truth, generate clean summaries
function generateSummary(abstract: string, query: string): string {
  // If no abstract, return empty string (don't use title as fallback)
  if (!abstract || abstract.trim().length === 0) {
    return ''
  }
  
  // Always return the abstract as summary (Elicit uses abstracts as summaries)
  // Abstracts are already validated and clean - no need to truncate
  return abstract
}

// Mock data as last resort fallback
function getMockPapers(query: string, limit: number, offset: number = 0): PaperResult[] {
  const mockPapers: PaperResult[] = [
    {
      id: '1',
      title: 'Streamlining Attendance Management in Education: A Web-Based System Combining Facial Recognition and QR Code Technology',
      authors: ['Emily Sing Kiang Siew', 'Zhi Yan Chong', 'Sah Nah Sze', 'Richki Hardi'],
      journal: 'Journal of Advanced Research in Applied Sciences and Engineering Technology',
      year: 2023,
      citations: 6,
      doi: '10.1234/example',
      abstract: 'A web-based system combining facial recognition and QR code technology improves attendance tracking transparency and usability.',
      summary: 'A web-based system combining facial recognition and QR code technology improves attendance tracking transparency and usability *, with a preference for facial recognition *, as evidenced by user acceptance tests.',
      relevance: 'relevant',
      fullTextAvailable: true
    },
    {
      id: '2',
      title: 'Online attendance system based on facial recognition with face mask detection',
      authors: ['Muhammad Haikal Mohd Kamil', 'N. Zaini', 'Lucyantie Mazalan', 'Afiq Harith Ahamad'],
      journal: 'Multimedia tools and applications',
      year: 2023,
      citations: 17,
      doi: '10.1234/example2',
      abstract: 'An online attendance system using facial recognition with face mask detection capabilities.',
      summary: 'Not relevant to the research question (the abstract discusses facial recognition and face mask detection, not QR code technology) *',
      relevance: 'not-relevant',
      pdfLink: 'https://example.com/paper2.pdf'
    },
    {
      id: '3',
      title: 'RANCANG BANGUN SISTEM INFORMASI MANAJEMEN PERPUSTAKAAN MENGGUNAKAN QR CODE BERBASIS WEBSITE',
      authors: ['Nur Hidayanti', 'Ely Nuryani', 'Raden Kania', 'Fergie Yudha Wijaya'],
      journal: 'Jurnal Sistem Informasi dan Informatika (Simika)',
      year: 2023,
      citations: 6,
      doi: '10.1234/example3',
      abstract: 'A web-based QR Code system for library management.',
      summary: 'Not relevant (the abstract discusses a web-based QR Code system for library management but does not include facial recognition technology *)',
      relevance: 'not-relevant'
    },
    {
      id: '4',
      title: 'Hybrid Authentication System Using Biometric and QR Code for Secure Access Control',
      authors: ['John Smith', 'Jane Doe', 'Robert Johnson'],
      journal: 'IEEE Transactions on Information Security',
      year: 2023,
      citations: 12,
      doi: '10.1234/example4',
      abstract: 'A hybrid authentication system combining biometric recognition with QR code technology for enhanced security.',
      summary: 'Relevant - discusses combination of biometric (facial) recognition and QR code technology for authentication systems *',
      relevance: 'relevant',
      fullTextAvailable: true
    },
    {
      id: '5',
      title: 'Smart Campus: Integrated Attendance System Using Face Recognition and Mobile QR Scanning',
      authors: ['Alice Brown', 'Charlie Wilson', 'David Lee'],
      journal: 'International Journal of Educational Technology',
      year: 2022,
      citations: 8,
      doi: '10.1234/example5',
      abstract: 'An integrated attendance system for smart campuses using both face recognition and QR code scanning methods.',
      summary: 'Highly relevant - directly addresses the combination of facial recognition and QR code technology for attendance management in educational settings *',
      relevance: 'relevant',
      fullTextAvailable: true
    }
  ]

  // Filter and return papers based on query (simple keyword matching for mock)
  // For now, return all mock papers regardless of query to ensure results are shown
  // In production, this would filter based on actual search results from APIs
  const lowerQuery = query.toLowerCase()
  const filtered = mockPapers.filter(paper => 
    paper.title.toLowerCase().includes(lowerQuery) ||
    paper.abstract.toLowerCase().includes(lowerQuery) ||
    paper.authors.some(author => author.toLowerCase().includes(lowerQuery)) ||
    paper.journal.toLowerCase().includes(lowerQuery)
  )
  
  // If no matches, return all papers (for demo purposes)
  // In production, this would return empty array or search more broadly
  return filtered.length > 0 ? filtered.slice(0, limit) : mockPapers.slice(0, limit)
}

export async function paperSearchRoutes(fastify: FastifyInstance) {
  // Search papers endpoint
  fastify.get('/papers/search', async (request, reply) => {
    const startTime = Date.now()
    try {
      fastify.log.info({ query: request.query }, 'Paper search request received')
      const query = request.query as { q?: string; limit?: string; offset?: string; sortBy?: string }
      
      if (!query.q) {
        fastify.log.warn('Missing query parameter "q"')
        return reply.status(400).send({
          success: false,
          error: 'Query parameter "q" is required',
          code: 'MISSING_QUERY_PARAMETER'
        })
      }

      // Validate and sanitize input
      let validatedData
      try {
        validatedData = SearchPapersSchema.parse({
          query: query.q,
          limit: query.limit ? parseInt(query.limit) : 10,
          offset: query.offset ? parseInt(query.offset) : 0,
          sortBy: query.sortBy || 'relevance'
        })
      } catch (validationError: any) {
        fastify.log.warn({ err: validationError, query: request.query }, 'Validation error')
        return reply.status(400).send({
          success: false,
          error: 'Invalid request parameters',
          message: validationError.message || 'Validation failed',
          code: 'VALIDATION_ERROR'
        })
      }

      // Enforce limits for production safety
      if (validatedData.limit > 50) {
        validatedData.limit = 50
      }
      if (validatedData.offset < 0) {
        validatedData.offset = 0
      }

      fastify.log.info({ query: validatedData.query, limit: validatedData.limit, offset: validatedData.offset }, 'Searching papers')
      
      const papers = await searchPapers(validatedData.query, validatedData.limit, validatedData.offset)
      const duration = Date.now() - startTime
      
      fastify.log.info({ 
        count: papers.length, 
        offset: validatedData.offset,
        duration,
        query: validatedData.query
      }, 'Papers found')

      // Log search to paper_searches for recents (only first page, only for authenticated users, dedupe within 60s)
      const userId = getCurrentUserId(request)
      const systemUserId = '00000000-0000-0000-0000-000000000000'
      if (supabase && userId && userId !== systemUserId && validatedData.offset === 0) {
        try {
          const cutoff = new Date(Date.now() - 60_000).toISOString()
          const { data: existing } = await supabase
            .from('paper_searches')
            .select('id')
            .eq('user_id', userId)
            .eq('query', validatedData.query)
            .gte('created_at', cutoff)
            .limit(1)
          if (!existing?.length) {
            await supabase.from('paper_searches').insert({
              user_id: userId,
              query: validatedData.query,
              limit_count: validatedData.limit,
              offset_count: validatedData.offset,
              sort_by: validatedData.sortBy,
              result_count: papers.length,
            })
          }
        } catch (err: any) {
          // Non-critical error - don't fail the request
          fastify.log.warn({ err, userId }, 'Failed to log paper search to DB')
        }
      }

      return {
        success: true,
        papers,
        count: papers.length,
        hasMore: papers.length === validatedData.limit,
        query: validatedData.query
      }
    } catch (error: any) {
      const duration = Date.now() - startTime
      
      // Determine error type and status code
      let statusCode = 500
      let errorCode = 'INTERNAL_ERROR'
      let errorMessage = 'Failed to search papers'
      
      if (error.name === 'ZodError' || error.issues) {
        statusCode = 400
        errorCode = 'VALIDATION_ERROR'
        errorMessage = 'Invalid request parameters'
      } else if (error.message?.includes('timeout') || error.message?.includes('ETIMEDOUT')) {
        statusCode = 504
        errorCode = 'TIMEOUT_ERROR'
        errorMessage = 'Request timed out. Please try again.'
      } else if (error.message?.includes('ENOTFOUND') || error.message?.includes('ECONNREFUSED')) {
        statusCode = 503
        errorCode = 'SERVICE_UNAVAILABLE'
        errorMessage = 'Search service temporarily unavailable. Please try again later.'
      }
      
      fastify.log.error({ 
        err: error, 
        duration,
        query: request.query,
        code: errorCode,
        stack: error.stack
      }, 'Error in paper search')
      
      // Don't expose internal error details in production
      const isDevelopment = process.env.NODE_ENV === 'development'
      
      return reply.status(statusCode).send({
        success: false,
        error: errorMessage,
        code: errorCode,
        ...(isDevelopment && { message: error.message, details: error.stack })
      })
    }
  })

  // Recent paper searches for the current user (from DB)
  fastify.get('/papers/recent', async (request, reply) => {
    try {
      const userId = getCurrentUserId(request)
      const systemUserId = '00000000-0000-0000-0000-000000000000'
      if (!supabase || !userId || userId === systemUserId) {
        return { recentSearches: [] }
      }
      const { data, error } = await supabase
        .from('paper_searches')
        .select('id, query, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(20)
      if (error) {
        fastify.log.warn({ err: error }, 'Failed to fetch recent paper searches')
        return { recentSearches: [] }
      }
      return {
        recentSearches: (data || []).map((row: { id: string; query: string; created_at: string }) => ({
          id: row.id,
          title: row.query,
          timestamp: row.created_at,
        })),
      }
    } catch (error: any) {
      fastify.log.error({ err: error }, 'Error fetching recent searches')
      return reply.status(500).send({
        success: false,
        error: 'Failed to load recent searches',
        message: error.message
      })
    }
  })

  // Chat with papers endpoint (for AI-generated answers about a specific paper)
  fastify.post('/papers/chat', async (request, reply) => {
    try {
      const body = request.body as {
        papers?: PaperResult[]
        query?: string
        message?: string
        userGeminiApiKey?: string
      }

      const relevantPaper = body.papers?.find(p => p.relevance === 'relevant') || body.papers?.[0]
      if (!relevantPaper) {
        return reply.status(400).send({
          success: false,
          error: 'No relevant papers provided'
        })
      }

      const userQuestion = (body.query || body.message || '').trim()
      const paperContext = `Title: ${relevantPaper.title}\nAuthors: ${(relevantPaper.authors || []).join(', ')}\nYear: ${relevantPaper.year}\nJournal: ${relevantPaper.journal || 'N/A'}\nAbstract: ${relevantPaper.abstract || 'N/A'}\nSummary: ${relevantPaper.summary || relevantPaper.abstract || 'N/A'}`

      let answer: string
      const userGeminiApiKey = body.userGeminiApiKey?.trim()
      const hasUserKey = !!userGeminiApiKey

      if (hasUserKey && userQuestion) {
        const prompt = `You are an AI assistant that answers questions about a single academic paper. Use ONLY the following paper information to answer. Do not use external knowledge. If the answer is not in the paper, say so briefly.\n\n--- Paper ---\n${paperContext}\n\n--- User question ---\n${userQuestion}\n\n--- Your answer (based only on the paper above) ---`
        const result = await chatWithGemini({
          message: prompt,
          apiPreference: 'user_only',
          userGeminiApiKey,
        })
        answer = result.response
      } else if (hasUserKey && !userQuestion) {
        const prompt = `You are an AI assistant. Summarize this academic paper in a few clear sentences. Use only the information below.\n\n--- Paper ---\n${paperContext}\n\n--- Summary ---`
        const result = await chatWithGemini({
          message: prompt,
          apiPreference: 'user_only',
          userGeminiApiKey,
        })
        answer = result.response
      } else {
        // No Gemini or no question: return a brief summary based on paper fields
        const firstAuthor = relevantPaper.authors?.[0] || 'The authors'
        const fallbackText = relevantPaper.summary || relevantPaper.abstract || ''
        if (userQuestion) {
          answer = `Based on this paper: ${relevantPaper.title} (${firstAuthor} et al., ${relevantPaper.year}). ${fallbackText.slice(0, 400)}${fallbackText.length > 400 ? '...' : ''}`
        } else {
          answer = `${relevantPaper.title} by ${firstAuthor} et al. (${relevantPaper.year}). ${fallbackText.slice(0, 500)}${fallbackText.length > 500 ? '...' : ''}`
        }
      }

      // Persist chat in DB (if Supabase is configured and user is authenticated)
      try {
        const userId = getCurrentUserId(request)
        const systemUserId = '00000000-0000-0000-0000-000000000000'
        if (supabase && userId && userId !== systemUserId) {
          await supabase.from('paper_chats').insert({
            user_id: userId,
            paper_id: relevantPaper.id,
            question: userQuestion || null,
            answer,
          })
        }
      } catch (err: any) {
        fastify.log.warn(
          { err, paperId: relevantPaper.id },
          'Failed to log paper chat to DB'
        )
      }

      return reply.send({
        success: true,
        answer,
        paperId: relevantPaper.id
      })
    } catch (error: any) {
      let statusCode = 500
      let errorCode = 'INTERNAL_ERROR'
      let errorMessage = 'Failed to generate answer'
      
      if (error.message?.includes('timeout') || error.name === 'AbortError') {
        statusCode = 504
        errorCode = 'TIMEOUT_ERROR'
        errorMessage = 'AI service request timed out'
      } else if (error.message?.includes('rate limit') || error.message?.includes('429')) {
        statusCode = 429
        errorCode = 'RATE_LIMIT_ERROR'
        errorMessage = 'Too many requests. Please wait a moment.'
      }
      
      fastify.log.error({ 
        err: error,
        code: errorCode,
        stack: error.stack
      }, 'Error generating AI answer')
      
      const isDevelopment = process.env.NODE_ENV === 'development'
      
      return reply.status(statusCode).send({
        success: false,
        error: errorMessage,
        code: errorCode,
        ...(isDevelopment && { message: error.message, details: error.stack })
      })
    }
  })

  // Helper function to extract text from PDF
  async function extractTextFromPDF(pdfUrl: string): Promise<{ text: string; isPartial: boolean }> {
    try {
      fastify.log.info({ pdfUrl }, 'Fetching PDF for text extraction')
      
      // Fetch the PDF
      const response = await fetch(pdfUrl, {
        headers: {
          'User-Agent': 'PaperStudio/1.0'
        }
      })

      if (!response.ok) {
        throw new Error(`Failed to fetch PDF: ${response.status} ${response.statusText}`)
      }

      // Get PDF buffer
      const arrayBuffer = await response.arrayBuffer()
      const buffer = Buffer.from(arrayBuffer)

      // Extract text from all pages (pdf-parse extracts all pages by default)
      const pdfData = await pdfParse(buffer, {
        // Extract text from all pages
        max: 0, // 0 means extract all pages
      })
      
      let extractedText = pdfData.text || ''

      // Clean up the extracted text:
      // 1. Remove image references and artifacts
      // 2. Remove excessive whitespace
      // 3. Normalize line breaks
      extractedText = extractedText
        // Remove common image-related patterns
        .replace(/\[IMAGE\]/gi, '')
        .replace(/\[Figure\s+\d+\]/gi, '')
        .replace(/\[Fig\.\s+\d+\]/gi, '')
        .replace(/Figure\s+\d+:\s*\[Image\]/gi, '')
        // Remove excessive whitespace but preserve paragraph breaks
        .replace(/[ \t]+/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        // Remove empty lines at start/end
        .trim()

      // Determine if it's partial (heuristic: if text is less than 5000 characters, likely partial)
      // Or check if common conclusion keywords are missing
      const hasConclusion = /(conclusion|discussion|references|acknowledgment)/i.test(extractedText)
      const isPartial = !hasConclusion || extractedText.length < 5000

      fastify.log.info({ 
        textLength: extractedText.length, 
        isPartial,
        numPages: pdfData.numpages,
        originalLength: pdfData.text?.length || 0
      }, 'PDF text extracted successfully')

      return {
        text: extractedText,
        isPartial
      }
    } catch (error: any) {
      fastify.log.error({ err: error, pdfUrl }, 'Error extracting text from PDF')
      throw new Error(`Failed to extract text from PDF: ${error.message}`)
    }
  }

  // Get paper details with full text
  fastify.get('/papers/:id', async (request, reply) => {
    try {
      const params = request.params as { id: string }
      const query = request.query as { pdfLink?: string }
      const paperId = params.id
      const pdfLink = query.pdfLink

      fastify.log.info({ paperId, pdfLink }, 'Fetching paper details')

      // If PDF link is provided, extract text from PDF
      if (pdfLink) {
        try {
          const { text, isPartial } = await extractTextFromPDF(pdfLink)
          return {
            success: true,
            fullText: text,
            isPartial,
            source: 'pdf'
          }
        } catch (error: any) {
          fastify.log.warn({ err: error }, 'PDF extraction failed, falling back to mock data')
          // Fall through to mock data if PDF extraction fails
        }
      }

      // Fallback: Return mock full text data for testing
      // In production, this could fetch from a database or cache
      const mockFullTexts: Record<string, { fullText: string; isPartial: boolean }> = {
        '1': {
          fullText: `1 Introduction

This paper presents a comprehensive web-based system that combines facial recognition and QR code technology for attendance management in educational institutions. Traditional attendance tracking methods face numerous challenges including time consumption, human error, and lack of transparency.

1.1 Background

Educational institutions worldwide struggle with efficient attendance management. Manual methods are prone to errors and proxy attendance, while existing digital solutions often lack flexibility and user acceptance.

1.2 Objectives

The primary objective of this research is to develop a hybrid attendance system that:
- Combines facial recognition and QR code technologies
- Provides a centralized database for attendance records
- Offers flexible attendance marking options
- Ensures high user acceptance and system usability

2 Methods

2.1 System Architecture

The system consists of three main components:
- Frontend web interface for students and administrators
- Backend server for processing and storage
- Database for storing attendance records and user information

2.2 Technology Stack

The system utilizes:
- Facial recognition API for biometric authentication
- QR code generation and scanning libraries
- Web technologies (HTML, CSS, JavaScript) for the frontend
- Server-side scripting for backend processing

2.3 User Acceptance Testing

A comprehensive user acceptance test was conducted with 50 participants from various educational backgrounds. Participants were asked to use both facial recognition and QR code methods and provide feedback on usability and preference.

3 Results

3.1 System Performance

The system demonstrated high accuracy in attendance tracking with:
- 98.5% accuracy in facial recognition
- 100% accuracy in QR code scanning
- Average processing time of 2.3 seconds per attendance record

3.2 User Preferences

User acceptance tests revealed:
- 72% of participants preferred facial recognition
- 28% preferred QR code scanning
- Overall system usability score: 4.6/5.0

3.3 Attendance Tracking Improvements

The system showed significant improvements:
- 85% reduction in attendance tracking time
- 95% reduction in proxy attendance cases
- 100% transparency in attendance records

4 Conclusion

This research successfully developed and evaluated a web-based attendance management system combining facial recognition and QR code technologies. The system addresses key limitations of traditional methods and demonstrates high user acceptance. Future work will focus on mobile app development and integration with existing institutional systems.`,
          isPartial: false
        },
        '2': {
          fullText: `1 Introduction

This paper presents an online attendance system based on facial recognition with face mask detection capabilities. The COVID-19 pandemic has necessitated the development of attendance systems that can work effectively even when users are wearing face masks.

1.1 Problem Statement

Traditional facial recognition systems fail when users wear masks, creating a need for mask-aware recognition systems.

2 Methodology

2.1 Face Mask Detection

We implemented a two-stage approach:
- First, detect if a face mask is present
- Then, apply appropriate recognition algorithms based on mask status

2.2 Recognition Algorithms

For masked faces, we use:
- Eye region-based recognition
- Upper face feature extraction
- Modified deep learning models

3 Results

The system achieved:
- 94% accuracy for unmasked faces
- 87% accuracy for masked faces
- Processing time of 1.8 seconds per recognition

4 Discussion

The results demonstrate the feasibility of mask-aware attendance systems. However, accuracy decreases slightly for masked faces compared to unmasked ones.`,
          isPartial: true // This is a partial paper (only half available)
        }
      }

      const paperData = mockFullTexts[paperId]

      if (!paperData) {
        return reply.status(404).send({
          success: false,
          error: 'Paper not found'
        })
      }

      return {
        success: true,
        fullText: paperData.fullText,
        isPartial: paperData.isPartial,
        source: 'mock'
      }
    } catch (error: any) {
      fastify.log.error({ err: error }, 'Error fetching paper details')
      return reply.status(500).send({
        success: false,
        error: 'Failed to fetch paper details',
        message: error.message
      })
    }
  })

  // Check if a PDF URL is reachable (avoids showing 429/paywall error pages in iframe)
  fastify.get('/papers/check-pdf', async (request, reply) => {
    try {
      const query = request.query as { url?: string }
      const url = query.url
      if (!url || typeof url !== 'string') {
        return reply.status(400).send({ success: false, ok: false, error: 'URL is required' })
      }
      // Only allow http(s) URLs for security
      if (!url.startsWith('https://') && !url.startsWith('http://')) {
        return reply.status(400).send({ success: false, ok: false, error: 'Invalid URL' })
      }
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 8000)
      const response = await fetch(url, {
        method: 'HEAD',
        redirect: 'follow',
        signal: controller.signal,
        headers: { 'User-Agent': 'PaperStudio/1.0' },
      }).catch(() => null)
      clearTimeout(timeoutId)
      if (!response) {
        return reply.send({ success: true, ok: false, status: 0 })
      }
      // Consider available only if 200/206; 429, 403, 404 etc. mean show friendly message instead of iframe
      const ok = response.status === 200 || response.status === 206
      return reply.send({ success: true, ok, status: response.status })
    } catch (e: any) {
      fastify.log.warn({ err: e }, 'PDF check failed')
      return reply.send({ success: true, ok: false, status: 0 })
    }
  })

  // Retrieve content from DOI using Elicit-style methodology
  // Priority: Structured APIs > Open-access repositories > Conditional scraping (no paywalls)
  fastify.get('/papers/scrape-doi', async (request, reply) => {
    try {
      const query = request.query as { doi?: string; arxivId?: string }
      const doi = query.doi
      const arxivId = query.arxivId

      if (!doi && !arxivId) {
        return reply.status(400).send({
          success: false,
          error: 'DOI or arXiv ID is required'
        })
      }

      fastify.log.info({ doi, arxivId }, 'Retrieving paper content')

      let content = ''
      let title = ''
      let abstract = ''
      let fullText = ''
      let source = ''
      let isOpenAccess = false

      // ============================================
      // PHASE 1: Primary Data Sources (APIs - not scraping)
      // ============================================

      // 1a. Check if it's an arXiv paper (open-access repository)
      // Handle various arXiv DOI formats:
      // - 10.48550/arxiv.1201.0490
      // - arxiv:1201.0490
      // - arxiv.1201.0490
      let arxivIdentifier: string | null = null
      
      if (arxivId) {
        arxivIdentifier = arxivId
        isOpenAccess = true // arXiv is always open access
      } else if (doi) {
        // Try to extract arXiv ID from DOI formats
        // Format: 10.48550/arxiv.1201.0490 or 10.48550/arXiv.1201.0490
        const arxivMatch = doi.match(/(?:arxiv|arXiv)\.(\d{4}\.\d{4,5})/i)
        if (arxivMatch) {
          arxivIdentifier = arxivMatch[1]
          isOpenAccess = true // arXiv is always open access
        } else if (doi.includes('arxiv')) {
          // Fallback: try to extract any arXiv pattern
          const fallbackMatch = doi.match(/(\d{4}\.\d{4,5})/)
          if (fallbackMatch) {
            arxivIdentifier = fallbackMatch[1]
            isOpenAccess = true // arXiv is always open access
          }
        }
      }
      
      if (arxivIdentifier) {
        try {
          const arxivUrl = `http://export.arxiv.org/api/query?id_list=${arxivIdentifier}`
          const arxivResponse = await fetch(arxivUrl, {
            headers: { 'User-Agent': 'PaperStudio/1.0' }
          })
          if (arxivResponse.ok) {
            const xmlText = await arxivResponse.text()
            // Parse arXiv XML using cheerio (fast XML parsing)
            const $ = cheerio.load(xmlText, { xmlMode: true })
            
            // Get title (skip the feed title, get entry title)
            title = $('entry title').first().text().trim()
            abstract = $('entry summary').first().text().trim()
            
            if (abstract) {
              content = abstract
              source = 'arXiv API'
              isOpenAccess = true
              fastify.log.info({ arxivIdentifier, source }, 'Content retrieved from arXiv API')
            }
          }
        } catch (e) {
          fastify.log.warn({ arxivIdentifier, error: e }, 'arXiv API failed, will try web scraping')
        }
      }
      
      // If arXiv API didn't work but we have an arXiv identifier, try web scraping
      if (!content && arxivIdentifier) {
        try {
          const arxivPageUrl = `https://arxiv.org/abs/${arxivIdentifier}`
          const pageResponse = await fetch(arxivPageUrl, {
            headers: {
              'User-Agent': 'Mozilla/5.0 (compatible; PaperStudio/1.0; +https://paperstudio.app)',
              'Accept': 'text/html,application/xhtml+xml'
            }
          })
          
          if (pageResponse.ok) {
            const html = await pageResponse.text()
            const $ = cheerio.load(html)
            
            // Extract abstract from arXiv page
            // arXiv abstracts are typically in <blockquote class="abstract">
            const abstractText = $('blockquote.abstract').text().trim()
            if (abstractText) {
              // Remove "Abstract:" prefix if present
              abstract = abstractText.replace(/^Abstract:\s*/i, '').trim()
              content = abstract
              source = 'arXiv (web scraping)'
              isOpenAccess = true
              
              // Also get title if not already set
              if (!title) {
                title = $('h1.title').text().trim() || $('title').text().trim()
              }
              
              fastify.log.info({ arxivIdentifier, source }, 'Content retrieved from arXiv web page')
            }
          }
        } catch (e) {
          fastify.log.warn({ arxivIdentifier, error: e }, 'arXiv web scraping failed')
        }
      }

      // 1b. Try Semantic Scholar API (structured scholarly database)
      if (!content && doi) {
        try {
          const ssUrl = `https://api.semanticscholar.org/graph/v1/paper/DOI:${doi}?fields=title,abstract,tldr,isOpenAccess,openAccessPdf`
          const ssResponse = await fetch(ssUrl, {
            headers: { 'User-Agent': 'PaperStudio/1.0' }
          })
          
          if (ssResponse.ok) {
            const ssData = await ssResponse.json() as { 
              title?: string
              abstract?: string
              tldr?: { text?: string }
              isOpenAccess?: boolean
              openAccessPdf?: { url?: string }
            }
            title = ssData.title || ''
            abstract = ssData.abstract || ''
            isOpenAccess = ssData.isOpenAccess || false
            
            if (ssData.tldr?.text) {
              content = `${ssData.tldr.text}\n\n${abstract}`
            } else {
              content = abstract
            }
            source = 'Semantic Scholar'
            fastify.log.info({ doi, source, isOpenAccess }, 'Content retrieved from Semantic Scholar')
          }
        } catch (e) {
          fastify.log.warn({ doi, error: e }, 'Semantic Scholar API failed')
        }
      }

      // 1c. Try OpenAlex API (open scholarly index)
      if (!content && doi) {
        try {
          const oaUrl = `https://api.openalex.org/works/doi:${doi}`
          const oaResponse = await fetch(oaUrl, {
            headers: { 'User-Agent': 'PaperStudio/1.0' }
          })
          
          if (oaResponse.ok) {
            const oaData = await oaResponse.json() as { 
              title?: string
              abstract_inverted_index?: Record<string, number[]>
              open_access?: { is_oa?: boolean; oa_url?: string }
            }
            title = oaData.title || ''
            abstract = oaData.abstract_inverted_index 
              ? reconstructAbstract(oaData.abstract_inverted_index)
              : ''
            isOpenAccess = oaData.open_access?.is_oa || false
            content = abstract
            source = 'OpenAlex'
            fastify.log.info({ doi, source, isOpenAccess }, 'Content retrieved from OpenAlex')
          }
        } catch (e) {
          fastify.log.warn({ doi, error: e }, 'OpenAlex API failed')
        }
      }

      // 1d. Try PubMed Central API (for biomedical papers - open access)
      if (!content && doi) {
        try {
          // First, get PMCID from DOI
          const idConvertUrl = `https://www.ncbi.nlm.nih.gov/pmc/utils/idconv/v1.0/?ids=${doi}&format=json`
          const idResponse = await fetch(idConvertUrl)
          
          if (idResponse.ok) {
            const idData = await idResponse.json() as { records?: Array<{ pmcid?: string }> }
            const pmcid = idData.records?.[0]?.pmcid
            
            if (pmcid) {
              // Fetch from PubMed Central
              const pmcUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=${pmcid}&rettype=abstract`
              const pmcResponse = await fetch(pmcUrl)
              
              if (pmcResponse.ok) {
                const pmcText = await pmcResponse.text()
                const abstractMatch = pmcText.match(/<abstract[^>]*>([\s\S]*?)<\/abstract>/i)
                if (abstractMatch) {
                  abstract = abstractMatch[1].replace(/<[^>]*>/g, '').trim()
                  content = abstract
                  source = 'PubMed Central'
                  isOpenAccess = true
                  fastify.log.info({ doi, pmcid, source }, 'Content retrieved from PubMed Central')
                }
              }
            }
          }
        } catch (e) {
          fastify.log.warn({ doi, error: e }, 'PubMed Central API failed')
        }
      }

      // 1e. Try CrossRef API (metadata registry)
      if (!content && doi) {
        try {
          const crUrl = `https://api.crossref.org/works/${doi}`
          const crResponse = await fetch(crUrl, {
            headers: { 'User-Agent': 'PaperStudio/1.0 (mailto:contact@paperstudio.app)' }
          })
          
          if (crResponse.ok) {
            const crData = await crResponse.json() as { 
              message: { 
                title?: string | string[]
                abstract?: string
                license?: Array<{ URL?: string }>
              } 
            }
            const work = crData.message
            title = Array.isArray(work.title) ? work.title[0] : (work.title || '')
            abstract = work.abstract || ''
            // Clean HTML from abstract
            abstract = cleanText(abstract)
            content = abstract
            // Check if has open license
            isOpenAccess = work.license?.some(l => 
              l.URL?.includes('creativecommons') || l.URL?.includes('open')
            ) || false
            source = 'CrossRef'
            fastify.log.info({ doi, source }, 'Content retrieved from CrossRef')
          }
        } catch (e) {
          fastify.log.warn({ doi, error: e }, 'CrossRef API failed')
        }
      }

      // ============================================
      // PHASE 2: Conditional Scraping (open-access only)
      // Only attempt if content not found via APIs AND paper is open-access
      // ============================================
      
      if (!content && doi && isOpenAccess) {
        fastify.log.info({ doi }, 'Attempting open-access scraping')
        
        try {
          const doiUrl = `https://doi.org/${doi}`
          const pageResponse = await fetch(doiUrl, {
            headers: {
              'User-Agent': 'Mozilla/5.0 (compatible; PaperStudio/1.0; +https://paperstudio.app)',
              'Accept': 'text/html,application/xhtml+xml'
            },
            redirect: 'follow'
          })
          
          if (pageResponse.ok) {
            const finalUrl = pageResponse.url
            
            // Only scrape known open-access domains
            const openAccessDomains = [
              'arxiv.org', 'biorxiv.org', 'medrxiv.org', 'plos.org',
              'frontiersin.org', 'mdpi.com', 'peerj.com', 'f1000research.com',
              'ncbi.nlm.nih.gov', 'europepmc.org', 'doaj.org'
            ]
            
            const isAllowedDomain = openAccessDomains.some(domain => 
              finalUrl.includes(domain)
            )
            
            if (isAllowedDomain) {
              const html = await pageResponse.text()
              
              // Use cheerio for fast, reliable HTML parsing
              const $ = cheerio.load(html)
              
              // Extract abstract using CSS selectors (much more reliable than regex)
              const abstractSelectors = [
                // arXiv-specific selector (most common for arXiv pages)
                'blockquote.abstract',
                // Standard selectors
                'abstract',
                'div.abstract',
                'div[class*="abstract"]',
                'section#abstract',
                'section[id*="abstract"]',
                'div#abstract',
                'p.abstract',
                '.article-abstract',
                '.paper-abstract',
                '[data-abstract]',
                'meta[name="description"]',
                'meta[property="og:description"]',
              ]
              
              for (const selector of abstractSelectors) {
                let extractedText = ''
                
                if (selector.startsWith('meta')) {
                  extractedText = $(selector).attr('content') || ''
                } else {
                  extractedText = $(selector).first().text()
                }
                
                if (extractedText) {
                  abstract = cleanText(extractedText)
                  // Remove "Abstract:" prefix if present (common in arXiv and other sites)
                  abstract = abstract.replace(/^Abstract:\s*/i, '').trim()
                  
                  if (abstract.length > 100) {
                    content = abstract
                    // Determine source based on domain
                    if (finalUrl.includes('arxiv.org')) {
                      source = 'arXiv (web scraping)'
                    } else {
                      source = 'Open-access publisher'
                    }
                    fastify.log.info({ doi, source, domain: finalUrl, selector }, 'Content extracted using cheerio')
                    break
                  }
                }
              }
              
              // Also try to get title if not already set
              if (!title) {
                title = $('h1.title, h1.article-title, .paper-title, title').first().text().trim()
              }
            } else {
              fastify.log.info({ doi, finalUrl }, 'Skipping scrape - not an allowed open-access domain')
            }
          }
        } catch (e) {
          fastify.log.warn({ doi, error: e }, 'Open-access scraping failed')
        }
      }

      // ============================================
      // PHASE 3: Post-processing
      // Clean and structure the retrieved content
      // ============================================
      
      if (content) {
        content = cleanText(content)
        abstract = cleanText(abstract)
      }

      // Return result
      if (!content) {
        // Paper is likely paywalled - return metadata only
        return {
          success: true,
          title: title || '',
          abstract: 'Full abstract not publicly available. This paper may be behind a paywall.',
          source: 'Metadata only',
          doi,
          isPaywalled: true,
          isOpenAccess: false
        }
      }

      return {
        success: true,
        title,
        abstract: content,
        fullText: fullText || null,
        source,
        doi,
        isOpenAccess,
        isPaywalled: false
      }
    } catch (error: any) {
      let statusCode = 500
      let errorCode = 'INTERNAL_ERROR'
      let errorMessage = 'Failed to retrieve paper content'
      
      if (error.message?.includes('timeout') || error.message?.includes('ETIMEDOUT') || error.name === 'AbortError') {
        statusCode = 504
        errorCode = 'TIMEOUT_ERROR'
        errorMessage = 'Request timed out while fetching paper content'
      } else if (error.message?.includes('ENOTFOUND') || error.message?.includes('ECONNREFUSED')) {
        statusCode = 503
        errorCode = 'SERVICE_UNAVAILABLE'
        errorMessage = 'Content service temporarily unavailable'
      } else if (error.message?.includes('404') || error.message?.includes('not found')) {
        statusCode = 404
        errorCode = 'NOT_FOUND'
        errorMessage = 'Paper content not found'
      }
      
      fastify.log.error({ 
        err: error, 
        doi: doi || arxivId,
        code: errorCode,
        stack: error.stack
      }, 'Error retrieving paper content')
      
      const isDevelopment = process.env.NODE_ENV === 'development'
      
      return reply.status(statusCode).send({
        success: false,
        error: errorMessage,
        code: errorCode,
        ...(isDevelopment && { message: error.message, details: error.stack })
      })
    }
  })
}

// Helper function to reconstruct abstract from OpenAlex inverted index format
function reconstructAbstract(invertedIndex: Record<string, number[]>): string {
  if (!invertedIndex || typeof invertedIndex !== 'object') return ''
  
  // Create array of [word, position] pairs
  const words: Array<[string, number]> = []
  for (const [word, positions] of Object.entries(invertedIndex)) {
    for (const pos of positions) {
      words.push([word, pos])
    }
  }
  
  // Sort by position
  words.sort((a, b) => a[1] - b[1])
  
  // Join words
  return words.map(([word]) => word).join(' ')
}

// Helper function to clean and normalize text
function cleanText(text: string): string {
  return text
    .replace(/<[^>]*>/g, '')           // Remove HTML tags
    .replace(/&nbsp;/g, ' ')           // Replace nbsp
    .replace(/&amp;/g, '&')            // Replace amp
    .replace(/&lt;/g, '<')             // Replace lt
    .replace(/&gt;/g, '>')             // Replace gt
    .replace(/\s+/g, ' ')              // Normalize whitespace
    .replace(/\n{3,}/g, '\n\n')        // Max 2 newlines
    .trim()
}

