import { GoogleGenerativeAI } from '@google/generative-ai'
import { config } from '../config.js'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

function getClient(apiKey?: string): GoogleGenerativeAI {
  const key = (apiKey ?? '').trim()
  if (!key) {
    throw new Error('No user Gemini API key provided. Add one in Settings → API settings.')
  }
  return new GoogleGenerativeAI(key)
}

export interface GenerationRequest {
  title: string
  authors: string[]
  abstractBullets: string[]
  keywords: string[]
  sections: string[]
  retrievalContext?: string[]
}

export interface WatchlistPaper {
  id: string
  title: string
  authors: string[]
  journal: string
  year: number
  citations: number
  doi?: string
  abstract: string
  summary: string
}

export interface TemplateGenerationRequest {
  format: string
  sectionData: Record<string, string>
  chatHistory?: string[]
  customTemplate?: string
  watchlistPapers?: Record<string, WatchlistPaper[]> // section key -> array of papers
}

export interface GenerationResult {
  latexContent: string
  modelVersion: string
  promptSummary: string
  retrievalContext?: string
}

export async function chatWithGeminiText(
  prompt: string,
  options?: { apiKey?: string; model?: string },
): Promise<{ text: string; model: string }> {
  const apiKey = (options?.apiKey ?? '').trim()
  if (!apiKey) {
    throw new Error('No user Gemini API key provided. Add one in Settings → API settings.')
  }

  const modelName = options?.model || config.geminiChatModel || 'gemini-1.5-flash'
  const client = getClient(apiKey)
  const model = client.getGenerativeModel({ model: modelName })

  try {
    const result = await model.generateContent(prompt)
    const response = await result.response
    const text = response.text().trim()

    if (!text) {
      throw new Error('Received empty response from Gemini.')
    }

    return { text, model: modelName }
  } catch (err: any) {
    console.error('chatWithGeminiText failed', { prompt: prompt?.slice(0, 200), error: err })
    throw err
  }
}

export async function generateIEEEPaper(
  request: GenerationRequest,
  apiKey: string,
): Promise<GenerationResult> {
  // Try multiple models with fallback
  const modelsToTry = [
    'gemini-2.5-flash',      // Try newer model first
    'gemini-1.5-flash-002',  // Fallback 1
    'gemini-1.5-pro-002',    // Fallback 2
    'gemini-1.5-flash',      // Fallback 3
    'gemini-1.5-pro',        // Fallback 4
    'gemini-pro',            // Fallback 5 (original)
  ]
  
  // Build deterministic prompt
  const prompt = buildIEEEPrompt(request)
  
  let lastError: Error | null = null
  
  const client = getClient(apiKey)
  for (const modelName of modelsToTry) {
    try {
      const model = client.getGenerativeModel({ model: modelName })
      const result = await model.generateContent(prompt)
      const response = await result.response
      const latexContent = extractLatexFromResponse(response.text())
      
      // Log if using fallback
      if (modelName !== modelsToTry[0]) {
        console.log(`Using fallback model for IEEE generation: ${modelName}`)
      }
      
      return {
        latexContent,
        modelVersion: modelName,
        promptSummary: `IEEE paper: ${request.title}`,
        retrievalContext: request.retrievalContext?.join('; '),
      }
    } catch (error: any) {
      lastError = error
      // If it's a model not found error, try next model
      if (error.message?.includes('not found') || 
          error.message?.includes('404') ||
          error.message?.includes('MODEL_NOT_FOUND')) {
        console.warn(`Model ${modelName} not available for IEEE generation, trying next...`)
        continue
      }
      // For other errors, throw immediately
      throw error
    }
  }
  
  // If all models failed
  console.error('All Gemini models failed for IEEE generation:', lastError)
  throw new Error(`Failed to generate paper with Gemini. Tried models: ${modelsToTry.join(', ')}. Last error: ${lastError?.message || 'Unknown error'}`)
}

function buildIEEEPrompt(request: GenerationRequest): string {
  const { title, authors, abstractBullets, keywords, sections, retrievalContext } = request
  
  let prompt = `Generate a complete IEEE conference paper in LaTeX format using the IEEEtran document class.

Requirements:
- Use \\documentclass[conference]{IEEEtran}
- Title: ${title}
- Authors: ${authors.join(', ')}
- Abstract based on these key points:
${abstractBullets.map(b => `  - ${b}`).join('\n')}
- Keywords: ${keywords.join(', ')}
- Include these sections: ${sections.join(', ')}

`

  if (retrievalContext && retrievalContext.length > 0) {
    prompt += `
Ground your content using these reference materials:
${retrievalContext.map((ctx, i) => `[${i + 1}] ${ctx}`).join('\n')}

Cite these sources appropriately in the paper.

`
  }

  prompt += `
Generate a complete, well-structured LaTeX document with:
- Proper IEEE formatting
- Academic tone
- Realistic technical content
- Citations in IEEE style
- A minimal references section

Return ONLY the LaTeX code, no explanations. Start with \\documentclass and end with \\end{document}.
`

  return prompt
}

function extractLatexFromResponse(responseText: string): string {
  // Remove markdown code blocks if present
  let latex = responseText.trim()
  
  if (latex.startsWith('```latex')) {
    latex = latex.replace(/^```latex\n/, '')
  } else if (latex.startsWith('```')) {
    latex = latex.replace(/^```\n/, '')
  }
  
  if (latex.endsWith('```')) {
    latex = latex.replace(/\n```$/, '')
  }
  
  // Ensure it starts with \documentclass
  if (!latex.includes('\\documentclass')) {
    throw new Error('Generated content does not appear to be valid LaTeX')
  }
  
  return latex.trim()
}

/**
 * Load template file and populate it with user content
 */
export async function generatePaperFromTemplate(
  request: TemplateGenerationRequest,
  apiKey: string,
): Promise<GenerationResult> {
  const { format, sectionData, chatHistory, customTemplate, watchlistPapers } = request
  
  let templateContent: string
  
  // If custom template is provided, use it directly
  if (customTemplate) {
    templateContent = customTemplate
  } else {
    // Otherwise, load from predefined templates
    const templateMap: Record<string, string> = {
      'ieee': 'IEEE Conference Template.sty',
      'acm': 'acm.tex',
      'springer': 'springer.tex',
      'elsevier': 'elsevier.tex',
      'apa': 'apa.tex',
      'mla': 'mla.tex',
    }
    
    const templateFileName = templateMap[format] || `${format}.tex`
    const templatePath = join(process.cwd(), 'templates', templateFileName)
    
    try {
      templateContent = readFileSync(templatePath, 'utf-8')
    } catch (error) {
      throw new Error(`Template file not found: ${templateFileName} at ${templatePath}`)
    }
  }
  
  // Use Gemini to populate the template with user content
  // Try multiple models with fallback
  let modelName = config.geminiChatModel.replace(/^models\//, '')
  const modelsToTry = [
    modelName, // Try configured model first
    'gemini-2.5-flash',      // Fallback 1
    'gemini-1.5-flash-002',  // Fallback 2
    'gemini-1.5-pro-002',    // Fallback 3
    'gemini-1.5-flash',      // Fallback 4
    'gemini-1.5-pro',        // Fallback 5
  ]
  
  const prompt = buildTemplatePopulatePrompt(templateContent, sectionData, chatHistory, watchlistPapers)
  
  let lastError: Error | null = null
  
  const client = getClient(apiKey)
  for (const modelToTry of modelsToTry) {
    try {
      const genModel = client.getGenerativeModel({ model: modelToTry })
      const result = await genModel.generateContent(prompt)
      const response = await result.response
      const latexContent = extractLatexFromResponse(response.text())
      
      // Log if using fallback
      if (modelToTry !== modelName) {
        console.log(`Using fallback model: ${modelToTry} (configured: ${modelName})`)
      }
      
      return {
        latexContent,
        modelVersion: modelToTry,
        promptSummary: `Paper generated from ${format} template`,
        retrievalContext: chatHistory?.join('; '),
      }
    } catch (error: any) {
      lastError = error
      // If it's a model not found error, try next model
      if (error.message?.includes('not found') || 
          error.message?.includes('404') ||
          error.message?.includes('MODEL_NOT_FOUND')) {
        console.warn(`Model ${modelToTry} not available, trying next...`)
        continue
      }
      // For other errors, throw immediately
      throw error
    }
  }
  
  // If all models failed
  console.error('All Gemini models failed:', lastError)
  throw new Error(`Failed to populate template with Gemini. Tried models: ${modelsToTry.join(', ')}. Last error: ${lastError?.message || 'Unknown error'}`)
}

function buildTemplatePopulatePrompt(
  template: string,
  sectionData: Record<string, string>,
  chatHistory?: string[],
  watchlistPapers?: Record<string, WatchlistPaper[]>
): string {
  const sectionsWithContent = Object.entries(sectionData)
    .filter(([_, content]) => content && content.trim().length > 0)
    .map(([key, content]) => `- ${key}: ${content}`)
    .join('\n')
  
  // Format watchlist papers for sections that need them
  let watchlistContext = ''
  if (watchlistPapers && Object.keys(watchlistPapers).length > 0) {
    watchlistContext = '\n\n=== WATCHLIST PAPERS FOR SPECIFIC SECTIONS ===\n'
    Object.entries(watchlistPapers).forEach(([sectionKey, papers]) => {
      if (papers && papers.length > 0) {
        watchlistContext += `\nFor section "${sectionKey}", use these papers from the user's watchlist:\n`
        papers.forEach((paper, idx) => {
          watchlistContext += `\n[${idx + 1}] ${paper.title}\n`
          watchlistContext += `   Authors: ${paper.authors.join(', ')}\n`
          watchlistContext += `   Journal: ${paper.journal} (${paper.year})\n`
          if (paper.doi) {
            watchlistContext += `   DOI: ${paper.doi}\n`
          }
          watchlistContext += `   Citations: ${paper.citations}\n`
          watchlistContext += `   Abstract: ${paper.abstract}\n`
          if (paper.summary) {
            watchlistContext += `   Summary: ${paper.summary}\n`
          }
        })
        watchlistContext += `\nWhen writing the "${sectionKey}" section, you MUST:\n`
        watchlistContext += `1. Reference and cite these papers appropriately\n`
        watchlistContext += `2. Discuss their contributions and findings\n`
        watchlistContext += `3. Compare and contrast different approaches\n`
        watchlistContext += `4. Follow the template's citation format\n`
        watchlistContext += `5. Write in academic style matching the template format\n`
      }
    })
  }
  
  let prompt = String.raw`You are a LaTeX expert. I have a LaTeX template and user-provided content for various sections. 
Your task is to populate the template with the user's content while maintaining the template's structure and formatting.

LaTeX Template:
\`\`\`latex
${template}
\`\`\`

User Content for Sections:
${sectionsWithContent || 'No specific content provided. Generate appropriate content based on the template structure.'}

${chatHistory && chatHistory.length > 0 ? `
Chat History Context:
${chatHistory.slice(-5).join('\n\n')}
` : ''}

${watchlistContext}

Instructions:
1. Replace placeholder text in the template with the user's content
2. Keep all LaTeX commands, packages, and structure intact
3. For sections without user content, generate appropriate placeholder text that matches the academic tone
4. Ensure proper LaTeX formatting (escape special characters, use proper commands)
5. Maintain the template's original structure (title, abstract, sections, references)
6. If the user provided a title, replace the template title
7. If the user provided abstract content, replace the template abstract
8. Populate sections based on the sectionData provided
9. Keep the references section structure but you can add placeholder references if needed

Return ONLY the complete LaTeX code, no explanations. Start with \\documentclass and end with \\end{document}.`

  return prompt
}

export async function detectAIContent(
  text: string,
  apiKey: string,
): Promise<{ score: number; verdict: string }> {
  // Simplified AI detector using Gemini (in production, use specialized services)
  const client = getClient(apiKey)
  const model = client.getGenerativeModel({ model: 'gemini-pro' })
  
  const prompt = `Analyze the following text and estimate the probability (0-100%) that it was generated by AI. 
Provide a score and a brief verdict (1-2 sentences).

Text to analyze:
"""
${text}
"""

Respond in JSON format:
{
  "score": <number 0-100>,
  "verdict": "<brief explanation>"
}
`
  
  try {
    const result = await model.generateContent(prompt)
    const response = await result.response
    const jsonMatch = response.text().match(/\{[\s\S]*\}/)
    
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0])
      return {
        score: Math.max(0, Math.min(100, parsed.score)),
        verdict: parsed.verdict,
      }
    }
  } catch (error) {
    console.error('AI detection error:', error)
  }
  
  // Fallback
  return {
    score: 50,
    verdict: 'Unable to determine. This is an advisory tool with inherent limitations.',
  }
}

export async function detectPlagiarism(
  text: string,
  apiKey: string,
): Promise<{ score: number; verdict: string }> {
  // Plagiarism likelihood check using Gemini (advisory; for production consider Turnitin/iThenticate)
  const client = getClient(apiKey)
  const model = client.getGenerativeModel({ model: 'gemini-pro' })

  const prompt = `Analyze the following text and estimate the probability (0-100%) that it contains plagiarized or heavily copied content from other sources (e.g. verbatim copying, patchwriting, unoriginal phrasing).
Provide a score (0 = likely original, 100 = likely plagiarized) and a brief verdict (1-2 sentences).

Text to analyze:
"""
${text}
"""

Respond in JSON format:
{
  "score": <number 0-100>,
  "verdict": "<brief explanation>"
}
`

  try {
    const result = await model.generateContent(prompt)
    const response = await result.response
    const jsonMatch = response.text().match(/\{[\s\S]*\}/)

    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0])
      return {
        score: Math.max(0, Math.min(100, parsed.score)),
        verdict: parsed.verdict,
      }
    }
  } catch (error) {
    console.error('Plagiarism detection error:', error)
  }

  return {
    score: 50,
    verdict: 'Unable to determine. This is an advisory tool; use institutional plagiarism checkers for formal assessment.',
  }
}

/** Find smallest bracket-balanced JSON object in text (first { ... }). */
function extractFirstJsonObject(text: string): string | null {
  const start = text.indexOf('{')
  if (start === -1) return null
  let depth = 0
  for (let i = start; i < text.length; i++) {
    if (text[i] === '{') depth++
    else if (text[i] === '}') {
      depth--
      if (depth === 0) return text.slice(start, i + 1)
    }
  }
  return null
}

/**
 * Analyze chat history and extract structured paper sections.
 * Returns a record with keys matching DraftSectionKey on the frontend.
 */
export async function extractSectionsFromChatHistory(
  messages: { role: 'user' | 'assistant'; content: string }[],
  apiKey: string,
): Promise<Record<string, string>> {
  const client = getClient(apiKey)
  const model = client.getGenerativeModel({ model: 'gemini-2.5-flash' })

  // Filter out obvious greetings and meta talk; prioritize substantial assistant replies.
  const filteredMessages = messages.filter((m) => {
    const text = m.content.toLowerCase().trim()
    if (text.length < 80) return false
    if (
      /welcome to paperstudio/.test(text) ||
      /how can i help/.test(text) ||
      /i can assist with/.test(text) ||
      /i'm your ai research assistant/.test(text)
    ) {
      return false
    }
    return true
  })

  const source = filteredMessages.length > 0 ? filteredMessages : messages

  const historyText =
    source
      .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
      .join('\n\n')
      .slice(0, 12000) || '' // keep prompt bounded

  const prompt = `You are an expert academic writing assistant.
You will receive a chat conversation between a user and an AI about a research paper.
Your task is to extract clean text for each of the following sections if possible:
- title
- abstract
- introduction
- relatedWork
- method
- implementation
- results
- conclusion
- futureWork
- references

Guidelines:
- Use the assistant's responses as the primary source.
- If a section is not clearly present, return an empty string for that section.
- Do NOT invent content that is not reasonably implied by the conversation.
- Remove greetings, meta talk about the chat, and generic instructions from sections.
- For "title", return a short paper-style title without quotes.
- For "references", include any explicit citations or reference-like text if present.

Chat history:
"""
${historyText}
"""

Respond ONLY in JSON with this exact shape:
{
  "title": "string",
  "abstract": "string",
  "introduction": "string",
  "relatedWork": "string",
  "method": "string",
  "implementation": "string",
  "results": "string",
  "conclusion": "string",
  "futureWork": "string",
  "references": "string"
}`

  let text: string
  try {
    const result = await model.generateContent(prompt)
    const response = await result.response
    text = response.text()
  } catch (err: any) {
    console.error('extractSectionsFromChatHistory generateContent failed', { error: err })
    throw err
  }

  const jsonStr = extractFirstJsonObject(text)
  if (!jsonStr) {
    throw new Error('Failed to parse sections JSON from Gemini response')
  }

  let parsed: any
  try {
    parsed = JSON.parse(jsonStr)
  } catch (err) {
    throw new Error('Invalid JSON in sections response from Gemini')
  }

  const normalize = (v: unknown): string =>
    typeof v === 'string' ? v.trim() : ''

  return {
    title: normalize(parsed.title),
    abstract: normalize(parsed.abstract),
    introduction: normalize(parsed.introduction),
    relatedWork: normalize(parsed.relatedWork || parsed.related_work),
    method: normalize(parsed.method || parsed.methodology),
    implementation: normalize(parsed.implementation),
    results: normalize(parsed.results),
    conclusion: normalize(parsed.conclusion),
    futureWork: normalize(parsed.futureWork || parsed.future_work),
    references: normalize(parsed.references),
  }
}

