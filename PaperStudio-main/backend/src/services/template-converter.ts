import { exec, spawnSync } from 'node:child_process'
import { promisify } from 'node:util'
import { writeFileSync, readFileSync, unlinkSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { extractTextFromPDF } from './rag.js'

const execAsync = promisify(exec)

/** Options for PDF conversion (e.g. use pdf2latex for full PDF → LaTeX when available). */
export interface ConvertPDFOptions {
  /** When true, attempt full conversion to LaTeX via pdf2latex CLI; falls back to structure-only if unavailable. */
  usePdf2Latex?: boolean
}

export interface ConversionResult {
  latexContent: string
  structure: LaTeXStructure
}

export interface LaTeXStructure {
  sections: Section[]
  hasAbstract: boolean
  hasTitle: boolean
  hasReferences: boolean
}

export interface Section {
  level: number // 1 = section, 2 = subsection, 3 = subsubsection
  title: string
  lineNumber?: number
}

/**
 * Convert Word document to LaTeX using Pandoc
 */
export async function convertWordToLaTeX(fileBuffer: Buffer, fileName: string): Promise<ConversionResult> {
  const tempDir = tmpdir()
  const inputPath = join(tempDir, fileName)
  const outputPath = join(tempDir, `${fileName.replace(/\.[^/.]+$/, '')}.tex`)
  
  try {
    // Write input file
    writeFileSync(inputPath, fileBuffer)

    const pandocCommand = getPandocCommand()
    try {
      await execAsync(`${pandocCommand} --version`)
    } catch (error) {
      const isWindows = process.platform === 'win32'
      const installInstructions = isWindows
        ? 'Pandoc is installed but not in PATH. Please:\n' +
          '1. Restart your terminal/IDE to refresh PATH, OR\n' +
          '2. Add Pandoc to your system PATH manually\n' +
          'Pandoc is usually installed at: %LOCALAPPDATA%\\Pandoc\\\n' +
          'See backend/INSTALL_PANDOC.md for detailed instructions.'
        : process.platform === 'darwin'
        ? 'Install using: brew install pandoc'
        : 'Install using: apt-get install pandoc (Ubuntu/Debian) or yum install pandoc (RHEL/CentOS)'
      
      throw new Error(
        'Pandoc is not accessible. Please ensure Pandoc is installed and in your PATH.\n' +
        installInstructions
      )
    }
    
    // Convert using Pandoc with LaTeX output
    // --extract-media extracts images to a media folder
    // --wrap=none prevents line wrapping
    // --standalone creates a complete LaTeX document
    const { stdout, stderr } = await execAsync(
      `${pandocCommand} "${inputPath}" -o "${outputPath}" --to=latex --wrap=none --standalone --extract-media="${tempDir}/media"`,
      { maxBuffer: 10 * 1024 * 1024 } // 10MB buffer
    )
    
    if (stderr && !stderr.includes('Extracting')) {
      console.warn('Pandoc warnings:', stderr)
    }
    
    // Read converted LaTeX
    let latexContent = readFileSync(outputPath, 'utf-8')
    
    // Clean up temp files
    if (existsSync(inputPath)) unlinkSync(inputPath)
    if (existsSync(outputPath)) unlinkSync(outputPath)
    
    // Parse structure
    const structure = parseLaTeXStructure(latexContent)
    
    return {
      latexContent,
      structure,
    }
  } catch (error: any) {
    // Clean up on error
    if (existsSync(inputPath)) unlinkSync(inputPath)
    if (existsSync(outputPath)) unlinkSync(outputPath)
    
    throw new Error(`Word to LaTeX conversion failed: ${error.message}`)
  }
}

/**
 * Get the pandoc command (with Windows path fallback)
 */
function getPandocCommand(): string {
  let pandocCommand = 'pandoc'
  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || ''
    const commonPaths = [
      join(localAppData, 'Pandoc', 'pandoc.exe'),
      'C:\\Program Files\\Pandoc\\pandoc.exe',
      'C:\\Program Files (x86)\\Pandoc\\pandoc.exe',
    ]
    for (const path of commonPaths) {
      if (existsSync(path)) {
        pandocCommand = `"${path}"`
        break
      }
    }
  }
  return pandocCommand
}

/**
 * Convert LaTeX to Word (.docx) using Pandoc
 */
export async function convertLaTeXToWord(latexContent: string): Promise<Buffer> {
  const tempDir = tmpdir()
  const prefix = `latex-export-${Date.now()}`
  const inputPath = join(tempDir, `${prefix}.tex`)
  const outputPath = join(tempDir, `${prefix}.docx`)

  try {
    writeFileSync(inputPath, latexContent, 'utf-8')

    const pandocCommand = getPandocCommand()
    try {
      await execAsync(`${pandocCommand} --version`, { maxBuffer: 1024 * 1024 })
    } catch {
      throw new Error(
        'Pandoc is not accessible. Please ensure Pandoc is installed and in your PATH. See backend/INSTALL_PANDOC.md for instructions.'
      )
    }

    await execAsync(
      `${pandocCommand} "${inputPath}" -o "${outputPath}" --from=latex --to=docx`,
      { maxBuffer: 10 * 1024 * 1024 }
    )

    const docxBuffer = readFileSync(outputPath)

    if (existsSync(inputPath)) unlinkSync(inputPath)
    if (existsSync(outputPath)) unlinkSync(outputPath)

    return docxBuffer
  } catch (error: any) {
    if (existsSync(inputPath)) unlinkSync(inputPath)
    if (existsSync(outputPath)) unlinkSync(outputPath)
    throw new Error(`LaTeX to Word conversion failed: ${error.message}`)
  }
}

/**
 * Run pdf2latex CLI (https://github.com/emsquid/pdf2latex) to convert PDF to LaTeX.
 * Returns { latexContent, structure } on success, null if pdf2latex is not installed or fails.
 */
function runPdf2LatexCli(fileBuffer: Buffer, fileName: string): ConversionResult | null {
  const tempDir = tmpdir()
  const baseName = fileName.replace(/\.[^/.]+$/, '')
  const safeName = `${Date.now()}-${baseName.replace(/[^a-zA-Z0-9_-]/g, '_')}`
  const inputPath = join(tempDir, `${safeName}.pdf`)
  const outputPath = join(tempDir, `${safeName}.tex`)
  try {
    writeFileSync(inputPath, fileBuffer)
    const result = spawnSync('pdf2latex', [inputPath, '-o', outputPath, '-s'], {
      encoding: 'utf8',
      timeout: 120000,
      maxBuffer: 20 * 1024 * 1024,
    })
    if (result.error) {
      console.warn('pdf2latex not available:', result.error.message)
      return null
    }
    if (result.status !== 0) {
      console.warn('pdf2latex failed:', result.stderr || result.stdout)
      return null
    }
    if (!existsSync(outputPath)) {
      return null
    }
    const latexContent = readFileSync(outputPath, 'utf-8')
    const structure = parseLaTeXStructure(latexContent)
    return { latexContent, structure }
  } catch (e) {
    console.warn('pdf2latex run failed:', e)
    return null
  } finally {
    if (existsSync(inputPath)) unlinkSync(inputPath)
    if (existsSync(outputPath)) unlinkSync(outputPath)
  }
}

/**
 * Process PDF: optionally use pdf2latex for full LaTeX conversion, otherwise extract headings only.
 * @param options.usePdf2Latex - When true, try pdf2latex CLI first; fall back to structure-only if unavailable.
 */
export async function convertPDFToLaTeX(
  fileBuffer: Buffer,
  fileName: string,
  options?: ConvertPDFOptions
): Promise<ConversionResult> {
  const usePdf2Latex = options?.usePdf2Latex === true

  if (usePdf2Latex) {
    const pdf2latexResult = runPdf2LatexCli(fileBuffer, fileName)
    if (pdf2latexResult) {
      console.log(`PDF converted to LaTeX via pdf2latex: ${fileName}, ${pdf2latexResult.structure.sections.length} sections`)
      return pdf2latexResult
    }
    console.log('pdf2latex unavailable or failed; falling back to structure-only extraction.')
  }

  try {
    console.log(`Parsing PDF for structure (headings only): ${fileName}`)

    const extractedText = await extractTextFromPDF(fileBuffer)

    if (!extractedText || extractedText.trim().length === 0) {
      throw new Error('PDF extraction returned empty text. The PDF might be image-based (scanned) or contain no text.')
    }

    console.log(`Extracted ${extractedText.length} characters from PDF`)

    const structure = extractStructureFromPDFText(extractedText)

    console.log(`Extracted ${structure.sections.length} headings from PDF`)
    if (structure.sections.length > 0) {
      console.log('Headings:', structure.sections.map(s => `"${s.title}" (level ${s.level})`).join(', '))
    }

    return {
      latexContent: '', // PDF: no LaTeX conversion, structure only
      structure,
    }
  } catch (error: any) {
    console.error('PDF structure extraction error:', error)
    throw new Error(`PDF parsing failed: ${error.message}`)
  }
}

/**
 * Extract heading structure from plain text (e.g. from PDF).
 * Uses the same heuristics as convertTextToLaTeX but only collects sections.
 */
function extractStructureFromPDFText(text: string): LaTeXStructure {
  const lines = text.split('\n')
  const sections: Section[] = []
  let foundAbstract = false
  let foundFirstSection = false
  let previousLineWasHeading = false

  const commonSections = [
    'abstract', 'introduction', 'background', 'related work', 'related works',
    'literature survey', 'literature review', 'methodology', 'methods', 'method',
    'implementation', 'results', 'evaluation', 'discussion', 'conclusion',
    'conclusions', 'future work', 'references', 'bibliography',
    'acknowledgments', 'acknowledgements', 'appendix', 'appendices',
  ]

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const trimmed = line.trim()

    if (!trimmed) {
      previousLineWasHeading = false
      continue
    }

    if (isMetadataLine(trimmed, i, lines.length)) {
      previousLineWasHeading = false
      continue
    }

    if (!foundAbstract && trimmed.toLowerCase().includes('abstract')) {
      foundAbstract = true
    }

    let isLikelyHeading = false
    let headingLevel = 1

    const numberedHeading = trimmed.match(/^(\d+(?:\.\d+)*)\s+[A-Z]/)
    if (numberedHeading) {
      const numbers = numberedHeading[1].split('.')
      headingLevel = Math.min(numbers.length, 3)
      isLikelyHeading = true
    }

    if (!isLikelyHeading && trimmed.length < 80 && trimmed === trimmed.toUpperCase() && trimmed.length > 3) {
      isLikelyHeading = true
    }

    if (!isLikelyHeading && trimmed.length < 80 && trimmed.length > 3) {
      const titleCasePattern = /^[A-Z][a-z]+(\s+[A-Z][a-z]+)*(\s+[a-z]+)*$/
      if (titleCasePattern.test(trimmed) && !trimmed.match(/^[0-9]/)) {
        const nextLine = i + 1 < lines.length ? lines[i + 1].trim() : ''
        const hasFollowingContent = nextLine.length > 20
        const looksLikeName = trimmed.split(' ').length <= 3 && trimmed.length < 30
        if ((foundAbstract || foundFirstSection) && !looksLikeName && (hasFollowingContent || previousLineWasHeading)) {
          isLikelyHeading = true
        }
      }
    }

    if (!isLikelyHeading && trimmed.length < 80 && trimmed.endsWith(':') && trimmed.length > 3) {
      if (/^[A-Z]/.test(trimmed.slice(0, -1).trim())) {
        isLikelyHeading = true
        headingLevel = 2
      }
    }

    if (!isLikelyHeading && trimmed.length < 80) {
      const lowerTrimmed = trimmed.toLowerCase().replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim()
      for (const section of commonSections) {
        if (lowerTrimmed === section ||
            lowerTrimmed.startsWith(section + ' ') ||
            lowerTrimmed.startsWith(section + ':') ||
            lowerTrimmed.includes(' ' + section + ' ') ||
            lowerTrimmed.endsWith(' ' + section)) {
          isLikelyHeading = true
          headingLevel = 1
          break
        }
      }
    }

    if (isLikelyHeading) {
      if (!foundFirstSection) foundFirstSection = true

      let cleanTitle = trimmed.replace(/^\d+(?:\.\d+)*\s*/, '').replace(/^[IVX]+\.\s*/, '').trim()

      if (cleanTitle.length >= 5 && !isMetadataSection(cleanTitle)) {
        sections.push({ level: headingLevel, title: cleanTitle })
        previousLineWasHeading = true
      } else {
        previousLineWasHeading = false
      }
    } else {
      previousLineWasHeading = false
    }
  }

  const hasAbstract = sections.some(s => s.title.toLowerCase().includes('abstract'))
  const hasTitle = true
  const hasReferences = sections.some(s =>
    /references|bibliography|works cited/i.test(s.title)
  )

  return {
    sections,
    hasAbstract,
    hasTitle,
    hasReferences,
  }
}

/**
 * Check if a line looks like author/metadata (should be excluded from headings)
 */
function isMetadataLine(line: string, lineIndex: number, totalLines: number): boolean {
  const trimmed = line.trim().toLowerCase()
  
  // Skip first 20 lines (title, authors, abstract area)
  if (lineIndex < 20) {
    return true
  }
  
  // Skip last 50 lines (references, acknowledgments area)
  if (lineIndex > totalLines - 50) {
    // But allow actual section headings in references area
    const commonEndSections = ['references', 'bibliography', 'acknowledgments', 'appendix']
    if (commonEndSections.some(section => trimmed.includes(section))) {
      return false
    }
  }
  
  // Email addresses
  if (trimmed.includes('@') || trimmed.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i)) {
    return true
  }
  
  // Common metadata keywords
  const metadataKeywords = [
    'email', 'e-mail', 'orcid', 'affiliation', 'department', 'university', 'institute',
    'corresponding author', 'author', 'authors', 'keywords', 'key words',
    'received', 'accepted', 'published', 'doi:', 'doi ', 'issn', 'isbn',
    'abstract', 'abstract:', '©', 'copyright', 'all rights reserved'
  ]
  if (metadataKeywords.some(keyword => trimmed.includes(keyword))) {
    return true
  }
  
  // Lines that look like names (First Last, First Middle Last pattern)
  // Pattern: Capital letter, lowercase, space, Capital letter, lowercase
  // But exclude if it's a known section title
  const namePattern = /^[A-Z][a-z]+(\s+[A-Z][a-z]+)+$/
  if (namePattern.test(line.trim()) && trimmed.length < 50) {
    // Check if it's actually a section title
    const commonSections = [
      'abstract', 'introduction', 'background', 'related work', 'methodology',
      'methods', 'results', 'discussion', 'conclusion', 'references'
    ]
    const isSection = commonSections.some(section => 
      trimmed === section || trimmed.startsWith(section + ' ') || trimmed.startsWith(section + ':')
    )
    if (!isSection) {
      return true // Likely a name
    }
  }
  
  // Lines with affiliation patterns (university, department, etc.)
  if (trimmed.match(/(university|college|institute|department|school|lab|laboratory)/i)) {
    return true
  }
  
  // Lines that are just initials or very short (likely names)
  if (trimmed.length < 15 && /^[A-Z][a-z]+\s+[A-Z][a-z]+$/.test(line.trim())) {
    return true
  }
  
  return false
}

/**
 * Convert plain text to basic LaTeX structure
 * Improved heading detection for PDF text - excludes author names and metadata
 */
function convertTextToLaTeX(text: string): string {
  const lines = text.split('\n')
  let latex = '\\documentclass{article}\n\\begin{document}\n\n'
  
  let inParagraph = false
  let previousLineWasHeading = false
  let foundAbstract = false
  let foundFirstSection = false
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const trimmed = line.trim()
    
    if (!trimmed) {
      if (inParagraph) {
        latex += '\n\n'
        inParagraph = false
      }
      previousLineWasHeading = false
      continue
    }
    
    // Skip metadata lines (authors, emails, affiliations, etc.)
    if (isMetadataLine(trimmed, i, lines.length)) {
      // Still process as regular text, but don't treat as heading
      if (!inParagraph) {
        inParagraph = true
      }
      latex += escapeLaTeX(trimmed) + ' '
      previousLineWasHeading = false
      continue
    }
    
    // Track when we've found the abstract (helps skip title/author area)
    if (!foundAbstract && trimmed.toLowerCase().includes('abstract')) {
      foundAbstract = true
    }
    
    // More sophisticated heading detection
    let isLikelyHeading = false
    let headingLevel = 1
    
    // Pattern 1: Numbered headings (e.g., "1. Introduction", "1.1 Background")
    const numberedHeading = trimmed.match(/^(\d+(?:\.\d+)*)\s+[A-Z]/)
    if (numberedHeading) {
      const numbers = numberedHeading[1].split('.')
      headingLevel = Math.min(numbers.length, 3) // Cap at subsubsection
      isLikelyHeading = true
    }
    
    // Pattern 2: All caps (likely heading)
    if (!isLikelyHeading && trimmed.length < 80 && trimmed === trimmed.toUpperCase() && trimmed.length > 3) {
      isLikelyHeading = true
      headingLevel = 1
    }
    
    // Pattern 3: Title case with short length (common heading pattern)
    // BUT: Be more strict - must be after abstract and look like a real section
    if (!isLikelyHeading && trimmed.length < 80 && trimmed.length > 3) {
      const titleCasePattern = /^[A-Z][a-z]+(\s+[A-Z][a-z]+)*(\s+[a-z]+)*$/
      if (titleCasePattern.test(trimmed) && !trimmed.match(/^[0-9]/)) {
        // Additional checks to avoid false positives:
        // 1. Must be after abstract (skip title/author area)
        // 2. Next line should have content (headings are followed by text)
        // 3. Should not look like a name (too short, simple pattern)
        const nextLine = i + 1 < lines.length ? lines[i + 1].trim() : ''
        const hasFollowingContent = nextLine.length > 20
        const looksLikeName = trimmed.split(' ').length <= 3 && trimmed.length < 30
        
        // Only treat as heading if:
        // - We've found abstract (past title/author area), OR
        // - It matches a known section title, OR
        // - It has substantial following content
        if ((foundAbstract || foundFirstSection) && !looksLikeName && (hasFollowingContent || previousLineWasHeading)) {
          isLikelyHeading = true
          headingLevel = 1
        }
      }
    }
    
    // Pattern 4: Lines ending with colon (common in academic papers)
    if (!isLikelyHeading && trimmed.length < 80 && trimmed.endsWith(':') && trimmed.length > 3) {
      const beforeColon = trimmed.slice(0, -1).trim()
      if (/^[A-Z]/.test(beforeColon)) {
        isLikelyHeading = true
        headingLevel = 2 // Usually subsections
      }
    }
    
    // Pattern 5: Common academic section titles (expanded list)
    const commonSections = [
      'abstract', 'introduction', 'background', 'related work', 'related works',
      'literature survey', 'literature review', 'literature', 'survey', 'review',
      'state of the art', 'prior work', 'previous work', 'existing work',
      'methodology', 'methods', 'method', 'methodology and approach',
      'proposed method', 'proposed approach', 'proposed system', 'system design',
      'implementation', 'experimental setup', 'experimental design', 'experiments',
      'results', 'experimental results', 'evaluation', 'performance evaluation',
      'discussion', 'analysis', 'discussion and analysis',
      'conclusion', 'conclusions', 'summary', 'conclusion and future work',
      'future work', 'future directions', 'limitations', 'limitations and future work',
      'references', 'bibliography', 'works cited',
      'acknowledgments', 'acknowledgements', 'acknowledgment', 'acknowledgement',
      'appendix', 'appendices', 'appendix a', 'appendix b'
    ]
    if (!isLikelyHeading && trimmed.length < 80) {
      const lowerTrimmed = trimmed.toLowerCase().replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim()
      for (const section of commonSections) {
        // Match exact, starts with, or contains the section name
        if (lowerTrimmed === section || 
            lowerTrimmed.startsWith(section + ' ') || 
            lowerTrimmed.startsWith(section + ':') ||
            lowerTrimmed.includes(' ' + section + ' ') ||
            lowerTrimmed.includes(' ' + section + ':') ||
            lowerTrimmed.endsWith(' ' + section)) {
          isLikelyHeading = true
          headingLevel = 1
          break
        }
      }
    }
    
    if (isLikelyHeading) {
      // Mark that we've found the first real section
      if (!foundFirstSection) {
        foundFirstSection = true
      }
      
      if (inParagraph) {
        latex += '\n\n'
        inParagraph = false
      }
      
      // Remove numbering if present
      let cleanTitle = trimmed.replace(/^\d+(?:\.\d+)*\s*/, '').replace(/^[IVX]+\.\s*/, '')
      
      // Final validation: Don't treat very short lines as headings (likely names)
      if (cleanTitle.length < 5) {
        // Too short, treat as regular text
        if (!inParagraph) {
          inParagraph = true
        }
        latex += escapeLaTeX(trimmed) + ' '
        previousLineWasHeading = false
      } else {
        // Determine LaTeX command based on level
        let sectionCmd = 'section'
        if (headingLevel === 2) {
          sectionCmd = 'subsection'
        } else if (headingLevel === 3) {
          sectionCmd = 'subsubsection'
        }
        
        latex += `\\${sectionCmd}{${escapeLaTeX(cleanTitle)}}\n\n`
        previousLineWasHeading = true
      }
    } else {
      if (!inParagraph) {
        inParagraph = true
      }
      latex += escapeLaTeX(trimmed) + ' '
      previousLineWasHeading = false
    }
  }
  
  if (inParagraph) {
    latex += '\n\n'
  }
  
  latex += '\\end{document}'
  
  return latex
}

/**
 * Escape LaTeX special characters
 */
function escapeLaTeX(text: string): string {
  return text
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/{/g, '\\{')
    .replace(/}/g, '\\}')
    .replace(/\$/g, '\\$')
    .replace(/%/g, '\\%')
    .replace(/&/g, '\\&')
    .replace(/#/g, '\\#')
    .replace(/\^/g, '\\textasciicircum{}')
    .replace(/_/g, '\\_')
    .replace(/~/g, '\\textasciitilde{}')
}

/**
 * Extract content from LaTeX braces, handling nested braces
 */
function extractBracedContent(text: string, startIndex: number): { content: string; endIndex: number } | null {
  if (text[startIndex] !== '{') return null
  
  let depth = 0
  let i = startIndex
  let content = ''
  
  for (; i < text.length; i++) {
    const char = text[i]
    
    if (char === '\\') {
      // Skip escaped characters
      if (i + 1 < text.length) {
        content += char + text[i + 1]
        i++
      } else {
        content += char
      }
      continue
    }
    
    if (char === '{') {
      depth++
      if (depth > 1) {
        content += char
      }
    } else if (char === '}') {
      if (depth === 1) {
        return { content, endIndex: i }
      }
      depth--
      content += char
    } else {
      if (depth > 0) {
        content += char
      }
    }
  }
  
  return null
}

/**
 * Check if a LaTeX section title looks like author/metadata
 */
function isMetadataSection(title: string): boolean {
  const lowerTitle = title.toLowerCase().trim()
  
  // Very short titles are likely names
  if (title.length < 5) {
    return true
  }
  
  // Email addresses
  if (lowerTitle.includes('@') || /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(title)) {
    return true
  }
  
  // Common metadata patterns
  const metadataPatterns = [
    /^[A-Z][a-z]+\s+[A-Z][a-z]+$/, // Simple name pattern (First Last)
    /university|college|institute|department|school/i,
    /email|e-mail|orcid|affiliation/i,
    /^[A-Z]\.\s+[A-Z][a-z]+/, // Initials pattern (J. Doe)
  ]
  
  if (metadataPatterns.some(pattern => pattern.test(title))) {
    // But allow if it's a known section
    const knownSections = [
      'abstract', 'introduction', 'background', 'related work', 'methodology',
      'methods', 'results', 'discussion', 'conclusion', 'references',
      'literature survey', 'literature review'
    ]
    const isKnownSection = knownSections.some(section => 
      lowerTitle === section || lowerTitle.startsWith(section + ' ') || lowerTitle.startsWith(section + ':')
    )
    return !isKnownSection
  }
  
  return false
}

/**
 * Parse LaTeX structure to extract sections and headings
 * Handles: \part, \chapter, \section, \subsection, \subsubsection, \paragraph, \subparagraph
 * Also handles: unnumbered (*), optional arguments [Short], multi-line headings
 * Filters out author names and metadata
 */
export function parseLaTeXStructure(latexContent: string): LaTeXStructure {
  const sections: Section[] = []
  let hasAbstract = false
  let hasTitle = false
  let hasReferences = false
  
  // Join lines to handle multi-line headings, but keep track of line numbers
  const fullText = latexContent
  const lines = latexContent.split('\n')
  
  // Track if we're in author/metadata area (before first real section)
  let foundFirstRealSection = false
  let foundAbstract = false
  
  // Build a map of character positions to line numbers
  let charToLine: number[] = []
  let charPos = 0
  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    for (let i = 0; i < lines[lineIdx].length + 1; i++) { // +1 for newline
      charToLine[charPos++] = lineIdx + 1
    }
  }
  
  // Pattern to match all sectioning commands
  // Matches: \part, \chapter, \section, \subsection, \subsubsection, \paragraph, \subparagraph
  // With optional * (unnumbered) and optional [Short] argument
  const sectionPattern = /\\(part|chapter|section|subsection|subsubsection|paragraph|subparagraph)\s*\*?\s*(?:\[[^\]]*\])?\s*\{/g
  
  let match: RegExpExecArray | null
  while ((match = sectionPattern.exec(fullText)) !== null) {
    const command = match[1]
    const startPos = match.index + match[0].length - 1 // Position of opening brace
    
    // Extract the content from braces
    const braced = extractBracedContent(fullText, startPos)
    if (!braced) continue
    
    let title = braced.content.trim()
    
    // Clean up title - remove LaTeX formatting commands and nested structures
    title = title
      // Remove formatting commands with braces
      .replace(/\\textbf\{([^}]+)\}/g, '$1')
      .replace(/\\textit\{([^}]+)\}/g, '$1')
      .replace(/\\emph\{([^}]+)\}/g, '$1')
      .replace(/\\text\{([^}]+)\}/g, '$1')
      .replace(/\\texttt\{([^}]+)\}/g, '$1')
      .replace(/\\textsc\{([^}]+)\}/g, '$1')
      .replace(/\\textsf\{([^}]+)\}/g, '$1')
      .replace(/\\textrm\{([^}]+)\}/g, '$1')
      .replace(/\\textmd\{([^}]+)\}/g, '$1')
      .replace(/\\underline\{([^}]+)\}/g, '$1')
      // Remove formatting commands without braces (simple)
      .replace(/\\textbf\s*([^{}\s]+)/g, '$1')
      .replace(/\\textit\s*([^{}\s]+)/g, '$1')
      .replace(/\\emph\s*([^{}\s]+)/g, '$1')
      // Remove other LaTeX commands
      .replace(/\\[a-zA-Z]+\*/g, '') // Remove starred commands
      .replace(/\\[a-zA-Z]+/g, '') // Remove remaining LaTeX commands
      // Remove remaining braces and special characters
      .replace(/\{([^}]*)\}/g, '$1') // Remove any remaining braces
      .replace(/\[([^\]]*)\]/g, '') // Remove square brackets
      // Normalize whitespace
      .replace(/\s+/g, ' ')
      .trim()
    
    // Only add if title is not empty after cleaning
    if (!title) continue
    
    // Check if this looks like metadata (author name, email, etc.)
    if (isMetadataSection(title)) {
      console.log(`Skipping metadata section: "${title}"`)
      continue
    }
    
    // Track abstract and first real section
    const lowerTitle = title.toLowerCase()
    if (lowerTitle.includes('abstract')) {
      foundAbstract = true
    }
    if (!foundFirstRealSection && (command === 'section' || command === 'chapter' || command === 'part')) {
      foundFirstRealSection = true
    }
    
    // Skip sections before the first real section (likely in title/author area)
    // But allow abstract and known section titles
    const knownEarlySections = ['abstract', 'introduction', 'background']
    const isKnownEarlySection = knownEarlySections.some(section => lowerTitle.includes(section))
    
    if (!foundFirstRealSection && !isKnownEarlySection && (command === 'section' || command === 'subsection')) {
      // This might be in the title/author area, be more cautious
      // Only include if it's a known section title
      const commonSections = [
        'abstract', 'introduction', 'background', 'related work', 'methodology',
        'methods', 'results', 'discussion', 'conclusion', 'references'
      ]
      const isCommonSection = commonSections.some(section => 
        lowerTitle === section || lowerTitle.startsWith(section + ' ') || lowerTitle.startsWith(section + ':')
      )
      if (!isCommonSection) {
        console.log(`Skipping potential metadata section (before first real section): "${title}"`)
        continue
      }
    }
    
    // Determine level based on command
    let level = 1
    if (command === 'part') {
      level = 0
    } else if (command === 'chapter') {
      level = 0
    } else if (command === 'section') {
      level = 1
    } else if (command === 'subsection') {
      level = 2
    } else if (command === 'subsubsection') {
      level = 3
    } else if (command === 'paragraph') {
      level = 4
    } else if (command === 'subparagraph') {
      level = 5
    }
    
    // Get line number
    const lineNumber = charToLine[match.index] || 1
    
    sections.push({
      level,
      title,
      lineNumber,
    })
    
    // Debug logging for troubleshooting
    if (title.toLowerCase().includes('literature') || title.toLowerCase().includes('survey')) {
      console.log(`Found heading: "${title}" (level ${level}, line ${lineNumber})`)
    }
  }
  
  // Check for title, abstract, and references (case-insensitive, handle whitespace)
  const titlePattern = /\\title\s*\{/i
  const maketitlePattern = /\\maketitle/i
  if (titlePattern.test(fullText) || maketitlePattern.test(fullText)) {
    hasTitle = true
  }
  
  const abstractPattern = /\\begin\s*\{\s*abstract\s*\}/i
  const abstractCmdPattern = /\\abstract\s*\{/i
  if (abstractPattern.test(fullText) || abstractCmdPattern.test(fullText)) {
    hasAbstract = true
  }
  
  const referencesPattern = /\\begin\s*\{\s*references\s*\}/i
  const bibliographyPattern = /\\bibliography/i
  const thebibliographyPattern = /\\begin\s*\{\s*thebibliography\s*\}/i
  if (referencesPattern.test(fullText) || 
      bibliographyPattern.test(fullText) ||
      thebibliographyPattern.test(fullText)) {
    hasReferences = true
  }
  
  // Debug: Log total sections found
  console.log(`parseLaTeXStructure: Found ${sections.length} sections total`)
  if (sections.length > 0) {
    console.log('Sections found:', sections.map(s => `"${s.title}" (level ${s.level})`).join(', '))
  }
  
  return {
    sections,
    hasAbstract,
    hasTitle,
    hasReferences,
  }
}
