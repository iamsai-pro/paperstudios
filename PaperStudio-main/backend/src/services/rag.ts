import { GoogleGenerativeAI } from '@google/generative-ai'
import { config } from '../config.js'
import { createRequire } from 'module'

const genAI = new GoogleGenerativeAI(config.geminiApiKey)

// pdf-parse is a CommonJS module, so we need to use require
const require = createRequire(import.meta.url)
// eslint-disable-next-line @typescript-eslint/no-var-requires
const pdfParse = require('pdf-parse')

export interface Document {
  id: string
  title: string
  content: string
  metadata?: Record<string, any>
}

export interface RAGResult {
  relevantPassages: string[]
  sourceDocuments: string[]
}

/**
 * Retrieval-Augmented Generation (RAG) for grounded paper generation
 * Finds relevant passages from uploaded source documents
 */
export async function retrieveRelevantContext(
  query: string,
  documents: Document[],
  topK: number = 3
): Promise<RAGResult> {
  if (documents.length === 0) {
    return { relevantPassages: [], sourceDocuments: [] }
  }
  
  try {
    const model = genAI.getGenerativeModel({ model: 'gemini-pro' })
    
    // Build a retrieval prompt
    const retrievalPrompt = `Given the following query and documents, identify the top ${topK} most relevant passages.

Query: ${query}

Documents:
${documents.map((doc, i) => `[${i}] ${doc.title}\n${doc.content.substring(0, 500)}...`).join('\n\n')}

Return ONLY a JSON array of the top ${topK} document indices and the most relevant excerpts, like:
[
  {"index": 0, "excerpt": "relevant text..."},
  {"index": 1, "excerpt": "relevant text..."}
]
`
    
    const result = await model.generateContent(retrievalPrompt)
    const response = await result.response
    const text = response.text()
    
    // Parse JSON response
    const jsonMatch = text.match(/\[[\s\S]*\]/)
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0])
      
      const relevantPassages = parsed.map((item: any) => item.excerpt)
      const sourceDocuments = parsed.map((item: any) => documents[item.index]?.title || 'Unknown')
      
      return { relevantPassages, sourceDocuments }
    }
  } catch (error) {
    console.error('RAG retrieval error:', error)
  }
  
  // Fallback: return first few documents
  return {
    relevantPassages: documents.slice(0, topK).map(d => d.content.substring(0, 300)),
    sourceDocuments: documents.slice(0, topK).map(d => d.title),
  }
}

/**
 * Extract text content from uploaded PDFs using pdf-parse
 * Fast and reliable PDF text extraction with structure preservation
 */
export async function extractTextFromPDF(pdfBuffer: Buffer): Promise<string> {
  try {
    // Verify pdfParse is available
    if (!pdfParse) {
      throw new Error('pdfParse is not available. Make sure pdf-parse package is installed.')
    }
    
    // Handle different export formats from pdf-parse
    let parseFunction: any = pdfParse
    
    if (typeof parseFunction !== 'function') {
      if (parseFunction.default && typeof parseFunction.default === 'function') {
        parseFunction = parseFunction.default
      } else if (parseFunction.pdfParse && typeof parseFunction.pdfParse === 'function') {
        parseFunction = parseFunction.pdfParse
      } else {
        throw new Error(`pdfParse is not a function. Type: ${typeof pdfParse}`)
      }
    }
    
    // Extract text from all pages
    const pdfData = await parseFunction(pdfBuffer, {
      max: 0, // 0 means extract all pages
    })
    
    let extractedText = pdfData.text || ''
    
    // Clean up the extracted text while preserving structure:
    // 1. Remove image references and artifacts
    // 2. Remove excessive whitespace
    // 3. Normalize line breaks (preserve paragraph structure)
    // 4. Preserve structure for heading detection
    extractedText = extractedText
      // Remove common image-related patterns
      .replace(/\[IMAGE\]/gi, '')
      .replace(/\[Figure\s+\d+\]/gi, '')
      .replace(/\[Fig\.\s+\d+\]/gi, '')
      .replace(/Figure\s+\d+:\s*\[Image\]/gi, '')
      // Remove page numbers and headers/footers (common patterns)
      .replace(/^\d+\s*$/gm, '') // Standalone page numbers
      .replace(/Page\s+\d+\s+of\s+\d+/gi, '')
      // Remove excessive whitespace but preserve paragraph breaks
      .replace(/[ \t]+/g, ' ') // Multiple spaces/tabs to single space
      .replace(/\n{3,}/g, '\n\n') // Multiple newlines to double newline
      // Remove empty lines at start/end
      .trim()
    
    // Log extraction info for debugging
    console.log(`PDF text extraction: ${extractedText.length} characters, ${extractedText.split('\n').length} lines from ${pdfData.numpages || 0} pages`)
    
    if (extractedText.length === 0) {
      console.warn('Warning: PDF extraction returned empty text. The PDF might be image-based (scanned) or corrupted.')
      throw new Error('PDF appears to be image-based or contains no extractable text. Please use an OCR tool first.')
    }
    
    return extractedText
  } catch (error: any) {
    console.error('PDF extraction error:', error)
    console.error('Error details:', {
      message: error.message,
      stack: error.stack,
      pdfParseType: typeof pdfParse,
      pdfParseAvailable: !!pdfParse
    })
    throw new Error(`Failed to extract text from PDF: ${error.message}`)
  }
}

