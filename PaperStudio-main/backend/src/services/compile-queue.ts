import { execSync } from 'node:child_process'
import { writeFileSync, readFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { config } from '../config.js'
import { getProjectFile, savePDF, listProjectFiles } from './storage.js'
import { supabase } from '../database/supabase.js'
import { compileWithCLSI, checkCLSIAvailability } from './overleaf-clsi.js'

export interface CompileResult {
  success: boolean
  logOutput: string
  pdfUrl: string
}

/**
 * Find pdflatex executable path
 * Checks PATH first, then common installation locations
 */
function findPdflatexPath(): string {
  // First, try from PATH
  try {
    execSync('pdflatex --version', { encoding: 'utf-8', stdio: 'pipe' })
    return 'pdflatex' // Found in PATH
  } catch {
    // Not in PATH, check common locations
  }

  // Common MiKTeX installation paths on Windows
  if (process.platform === 'win32') {
    const commonPaths = [
      join(process.env.LOCALAPPDATA || '', 'Programs', 'MiKTeX', 'miktex', 'bin', 'x64', 'pdflatex.exe'),
      join(process.env.APPDATA || '', 'MiKTeX', 'miktex', 'bin', 'x64', 'pdflatex.exe'),
      String.raw`C:\Program Files\MiKTeX\miktex\bin\x64\pdflatex.exe`,
      String.raw`C:\Program Files (x86)\MiKTeX\miktex\bin\x64\pdflatex.exe`,
      String.raw`C:\Program Files\MiKTeX 2.9\miktex\bin\x64\pdflatex.exe`,
      String.raw`C:\Program Files (x86)\MiKTeX 2.9\miktex\bin\x64\pdflatex.exe`,
    ]

    for (const path of commonPaths) {
      if (existsSync(path)) {
        console.log(`✅ Found pdflatex at: ${path}`)
        return path
      }
    }
  }

  // Common TeX Live paths (Linux/Mac/Windows)
  const texLivePaths = [
    '/usr/local/texlive/2024/bin/x86_64-linux/pdflatex',
    '/usr/local/texlive/2023/bin/x86_64-linux/pdflatex',
    '/Library/TeX/texbin/pdflatex', // macOS
    String.raw`C:\texlive\2024\bin\win32\pdflatex.exe`,
    String.raw`C:\texlive\2023\bin\win32\pdflatex.exe`,
  ]

  for (const path of texLivePaths) {
    if (existsSync(path)) {
      console.log(`✅ Found pdflatex at: ${path}`)
      return path
    }
  }

  // Not found anywhere
  throw new Error('pdflatex not found in PATH or common installation locations')
}

export async function compileProject(projectId: string, storageKey: string, entryFileName: string = 'main.tex'): Promise<CompileResult> {
  console.log(`🔨 Compiling project ${projectId} with entry file: ${entryFileName}`)

  // Try Overleaf CLSI if enabled and available
  if (config.useOverleafClsi) {
    const clsiAvailable = await checkCLSIAvailability()
    if (clsiAvailable) {
      console.log('Using Overleaf CLSI for compilation')
      return await compileWithCLSIWrapper(projectId, storageKey, entryFileName)
    } else {
      console.warn('CLSI enabled but not available, falling back to local pdflatex')
    }
  }

  // Fall back to local pdflatex compilation
  return await compileWithLocalPdflatex(projectId, storageKey, entryFileName)
}

async function compileWithCLSIWrapper(projectId: string, storageKey: string, entryFileName: string = 'main.tex'): Promise<CompileResult> {
  let success = false
  let logOutput = ''
  let pdfUrl = ''

  try {
    const latexContent = await getProjectFile(storageKey)
    
    // Load all project files (images, .cls, .sty, .bib, etc.) for compilation
    const additionalFiles: Array<{ path: string; content: string }> = []
    try {
      const allFiles = await listProjectFiles(projectId)
      const imageExtensions = new Set(['.jpg', '.jpeg', '.png', '.gif', '.svg', '.pdf'])
      const latexExtensions = new Set(['.cls', '.sty', '.bib'])
      
      for (const fileName of allFiles) {
        if (fileName === entryFileName) continue // Already included
        
        const ext = fileName.toLowerCase().substring(fileName.lastIndexOf('.'))
        if (imageExtensions.has(ext) || latexExtensions.has(ext)) {
          try {
            const fileStorageKey = `${projectId}/${fileName}`
            
            if (imageExtensions.has(ext)) {
              // For images, download as buffer and convert to base64
              // Note: CLSI may require images to be uploaded separately or in a specific format
              // If CLSI compilation fails with images, fall back to local pdflatex compilation
              const { data, error } = await supabase.storage
                .from('paperstudio-projects')
                .download(fileStorageKey)
              if (!error && data) {
                const arrayBuffer = await data.arrayBuffer()
                const buffer = Buffer.from(arrayBuffer)
                // Convert image to base64 for CLSI
                // CLSI format: base64 encoded binary content (not data URL)
                const base64 = buffer.toString('base64')
                additionalFiles.push({
                  path: fileName,
                  content: base64 // CLSI may expect raw base64, not data URL
                })
                console.log(`  ✅ Added image to CLSI: ${fileName} (${Math.round(buffer.length / 1024)}KB)`)
              }
            } else {
              // For text files (.cls, .sty, .bib), get as string
              const fileContent = await getProjectFile(fileStorageKey)
              additionalFiles.push({
                path: fileName,
                content: fileContent
              })
              console.log(`  ✅ Added LaTeX file to CLSI: ${fileName}`)
            }
          } catch (fileError: any) {
            console.warn(`  ⚠️ Failed to load ${fileName} for CLSI:`, fileError.message)
            // Continue with other files
          }
        }
      }
    } catch (listError: any) {
      console.warn(`⚠️ Failed to list project files for CLSI:`, listError.message)
      // Continue compilation even if file listing fails
    }
    
    const result = await compileWithCLSI(projectId, latexContent, additionalFiles, entryFileName)
    
    if (result.success && result.pdfUrl) {
      // Download PDF from CLSI
      const pdfResponse = await fetch(result.pdfUrl)
      if (pdfResponse.ok) {
        const pdfBuffer = Buffer.from(await pdfResponse.arrayBuffer())
        pdfUrl = await savePDF(projectId, pdfBuffer)
        success = true
        logOutput = 'Compiled successfully using Overleaf CLSI'
      } else {
        logOutput = 'Failed to download PDF from CLSI'
        success = false
      }

      // Download log if available
      if (result.logUrl) {
        try {
          const logResponse = await fetch(result.logUrl)
          if (logResponse.ok) {
            logOutput = await logResponse.text()
          }
        } catch (e) {
          // Log download failure is not critical
        }
      }
    } else {
      logOutput = result.error || 'CLSI compilation failed'
      success = false
    }
  } catch (error: any) {
    logOutput = error.message || 'CLSI compilation error'
    success = false
  }

  const { error: logError } = await supabase.from('compile_logs').insert({
    project_id: projectId,
    success,
    log_output: logOutput,
    pdf_url: pdfUrl || null,
  })

  if (logError) {
    console.error('Failed to persist compile log:', logError)
  }

  return { success, logOutput, pdfUrl }
}

async function compileWithLocalPdflatex(projectId: string, storageKey: string, entryFileName: string = 'main.tex'): Promise<CompileResult> {
  let success = false
  let logOutput = ''
  let pdfUrl = ''
  let tempDir: string | null = null

  try {
    console.log(`📁 Creating temp directory for compilation...`)
    tempDir = mkdtempSync(join(tmpdir(), 'paperstudio-'))
    console.log(`📁 Temp directory: ${tempDir}`)

    console.log(`📄 Loading LaTeX file from storage: ${storageKey}`)
    const latexContent = await getProjectFile(storageKey)
    console.log(`📄 LaTeX content loaded (${latexContent.length} characters)`)
    
    const texPath = join(tempDir, entryFileName)
    writeFileSync(texPath, latexContent)
    console.log(`💾 LaTeX file written to: ${texPath}`)

    // Copy all project files (images, .cls, .sty, etc.) to temp directory
    console.log(`📦 Copying project files to temp directory...`)
    try {
      const allFiles = await listProjectFiles(projectId)
      const imageExtensions = new Set(['.jpg', '.jpeg', '.png', '.gif', '.svg', '.pdf'])
      const latexExtensions = new Set(['.cls', '.sty', '.bib'])
      
      for (const fileName of allFiles) {
        if (fileName === entryFileName) continue // Already copied
        
        const ext = fileName.toLowerCase().substring(fileName.lastIndexOf('.'))
        if (imageExtensions.has(ext) || latexExtensions.has(ext)) {
          try {
            const fileStorageKey = `${projectId}/${fileName}`
            const fileContent = await getProjectFile(fileStorageKey)
            const filePath = join(tempDir, fileName)
            
            // For images, get as buffer
            if (imageExtensions.has(ext)) {
              const { data, error } = await supabase.storage
                .from('paperstudio-projects')
                .download(fileStorageKey)
              if (!error && data) {
                const arrayBuffer = await data.arrayBuffer()
                const buffer = Buffer.from(arrayBuffer)
                writeFileSync(filePath, buffer)
                console.log(`  ✅ Copied: ${fileName}`)
              }
            } else {
              // For text files (.cls, .sty, .bib)
              writeFileSync(filePath, fileContent)
              console.log(`  ✅ Copied: ${fileName}`)
            }
          } catch (fileError: any) {
            console.warn(`  ⚠️ Failed to copy ${fileName}:`, fileError.message)
            // Continue with other files
          }
        }
      }
    } catch (listError: any) {
      console.warn(`⚠️ Failed to list project files:`, listError.message)
      // Continue compilation even if file listing fails
    }

    try {
      // Find pdflatex executable
      console.log(`🔍 Finding pdflatex executable...`)
      let pdflatexPath: string
      try {
        pdflatexPath = findPdflatexPath()
        // Verify it works
        const versionOutput = execSync(`"${pdflatexPath}" --version`, { encoding: 'utf-8', stdio: 'pipe' })
        console.log(`✅ pdflatex found: ${versionOutput.split('\n')[0]}`)
      } catch (findError: any) {
        const errorMsg = 'pdflatex is not installed or not found. ' +
          'Please install a LaTeX distribution (e.g., MiKTeX for Windows, TeX Live for Linux/Mac). ' +
          'Or enable Overleaf CLSI by setting USE_OVERLEAF_CLSI=true in .env'
        console.error(`❌ pdflatex not found:`, findError.message)
        throw new Error(errorMsg)
      }

      console.log(`🚀 Starting pdflatex compilation (timeout: ${config.compileTimeoutMs}ms)...`)
      // LaTeX often needs multiple passes for references, TOC, etc.
      // Run 2-3 times to ensure proper compilation
      const originalCwd = process.cwd()
      let allLogOutput = ''
      
      try {
        process.chdir(tempDir)
        
        // First pass
        console.log(`📝 Running pdflatex (pass 1/2)...`)
        try {
          const pass1Output = execSync(
            `"${pdflatexPath}" -interaction=nonstopmode -no-shell-escape "${entryFileName}"`,
            {
              timeout: config.compileTimeoutMs,
              encoding: 'utf-8',
              stdio: 'pipe',
              cwd: tempDir,
            }
          ).toString()
          allLogOutput += `=== Pass 1 ===\n${pass1Output}\n\n`
        } catch (pass1Error: any) {
          // First pass might have warnings, but continue if it's not a fatal error
          const pass1Output = (pass1Error.stdout || pass1Error.stderr || pass1Error.message || '').toString()
          allLogOutput += `=== Pass 1 (with warnings) ===\n${pass1Output}\n\n`
          
          // If it's a timeout, throw immediately
          if (pass1Error.message?.includes('ETIMEDOUT') || pass1Error.message?.includes('timeout')) {
            throw new Error(`Compilation timeout after ${config.compileTimeoutMs}ms. The document may be too complex or MiKTeX is installing packages. Try again or increase COMPILE_TIMEOUT_MS.`)
          }
        }
        
        // Second pass (needed for references, TOC, etc.)
        console.log(`📝 Running pdflatex (pass 2/2)...`)
        try {
          const pass2Output = execSync(
            `"${pdflatexPath}" -interaction=nonstopmode -no-shell-escape "${entryFileName}"`,
            {
              timeout: config.compileTimeoutMs,
              encoding: 'utf-8',
              stdio: 'pipe',
              cwd: tempDir,
            }
          ).toString()
          allLogOutput += `=== Pass 2 ===\n${pass2Output}\n\n`
        } catch (pass2Error: any) {
          // Second pass errors are usually less critical
          const pass2Output = (pass2Error.stdout || pass2Error.stderr || pass2Error.message || '').toString()
          allLogOutput += `=== Pass 2 (with warnings) ===\n${pass2Output}\n\n`
          
          // Only throw on timeout
          if (pass2Error.message?.includes('ETIMEDOUT') || pass2Error.message?.includes('timeout')) {
            throw new Error(`Compilation timeout on second pass after ${config.compileTimeoutMs}ms.`)
          }
        }
        
        logOutput = allLogOutput
      } finally {
        process.chdir(originalCwd)
      }
      console.log(`✅ pdflatex compilation completed`)

      // Generate PDF filename from entry file name
      const pdfFileName = entryFileName.replace(/\.tex$/, '.pdf')
      const pdfPath = join(tempDir, pdfFileName)
      console.log(`📄 Checking for PDF at: ${pdfPath}`)
      
      // Check if PDF was created
      try {
        const pdfBuffer = readFileSync(pdfPath)
        console.log(`📄 PDF found (${pdfBuffer.length} bytes), uploading to storage...`)
        pdfUrl = await savePDF(projectId, pdfBuffer)
        console.log(`✅ PDF uploaded: ${pdfUrl}`)
        success = true
      } catch (pdfError: any) {
        console.error(`❌ PDF file not found or upload failed:`, pdfError.message)
        logOutput = (logOutput || '') + '\n\nError: PDF file was not generated. ' + pdfError.message
        success = false
      }
    } catch (compileError: any) {
      // Capture both stdout and stderr
      const stdout = compileError.stdout || ''
      const stderr = compileError.stderr || ''
      const message = compileError.message || ''
      
      // Check for timeout specifically
      const isTimeout = message.includes('ETIMEDOUT') || 
                       message.includes('timeout') || 
                       message.includes('TIMEDOUT')
      
      if (isTimeout) {
        console.error(`⏱️ Compilation timeout after ${config.compileTimeoutMs}ms`)
        logOutput = `Compilation timed out after ${config.compileTimeoutMs}ms (${Math.round(config.compileTimeoutMs / 1000)} seconds).\n\n` +
                   `This can happen if:\n` +
                   `- The document is very complex\n` +
                   `- MiKTeX is installing packages for the first time\n` +
                   `- The system is slow\n\n` +
                   `Try:\n` +
                   `- Increasing COMPILE_TIMEOUT_MS in .env (current: ${config.compileTimeoutMs}ms)\n` +
                   `- Running compilation again (packages may be cached now)\n\n` +
                   `Partial output:\n${stdout.substring(0, 1000)}${stderr.substring(0, 1000)}`
      } else {
        console.error(`❌ Compilation error:`, {
          message,
          stdout: stdout.substring(0, 200),
          stderr: stderr.substring(0, 200),
        })
        logOutput = [stdout, stderr, message].filter(Boolean).join('\n') || 'Compilation failed with unknown error'
      }
      
      success = false
    }
  } catch (error: any) {
    console.error(`❌ Outer compilation error:`, error.message)
    logOutput = error.message
    success = false
  } finally {
    if (tempDir) {
      console.log(`🧹 Cleaning up temp directory: ${tempDir}`)
      rmSync(tempDir, { recursive: true, force: true })
    }
  }

  console.log(`📊 Compilation result:`, {
    success,
    hasLog: !!logOutput,
    logLength: logOutput.length,
    hasPdfUrl: !!pdfUrl,
  })

  const { error: logError } = await supabase.from('compile_logs').insert({
    project_id: projectId,
    success,
    log_output: logOutput,
    pdf_url: pdfUrl || null,
  })

  if (logError) {
    console.error('❌ Failed to persist compile log:', logError)
  } else {
    console.log(`✅ Compile log saved to database`)
  }

  return { success, logOutput, pdfUrl }
}

