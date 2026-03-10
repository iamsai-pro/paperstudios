import { config } from '../config.js'

export interface CLSICompileRequest {
  compile: {
    options: {
      compiler?: 'pdflatex' | 'latex' | 'xelatex' | 'lualatex'
      timeout?: number
    }
    rootResourcePath: string
    resources: Array<{
      path: string
      content?: string
      url?: string
      modified?: number
    }>
  }
}

export interface CLSICompileResponse {
  compile: {
    status: 'success' | 'failure' | 'error'
    error?: string
    outputFiles?: Array<{
      type: string
      url: string
    }>
  }
}

/**
 * Compile LaTeX using Overleaf's CLSI service
 * 
 * @param projectId - Unique project identifier
 * @param latexContent - The main LaTeX file content
 * @param additionalFiles - Optional additional files (images, .sty files, etc.)
 * @returns Compilation result with PDF URL and logs
 */
export async function compileWithCLSI(
  projectId: string,
  latexContent: string,
  additionalFiles: Array<{ path: string; content: string }> = [],
  entryFileName: string = 'main.tex'
): Promise<{ success: boolean; pdfUrl?: string; logUrl?: string; error?: string }> {
  const clsiUrl = config.overleafClsiUrl || 'http://localhost:3013'
  
  const requestBody: CLSICompileRequest = {
    compile: {
      options: {
        compiler: 'pdflatex',
        timeout: 60,
      },
      rootResourcePath: entryFileName,
      resources: [
        {
          path: entryFileName,
          content: latexContent,
        },
        ...additionalFiles.map(file => ({
          path: file.path,
          content: file.content,
        })),
      ],
    },
  }

  try {
    const response = await fetch(`${clsiUrl}/project/${projectId}/compile`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    })

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`CLSI compilation failed: ${response.status} ${response.statusText} - ${errorText}`)
    }

    const data: CLSICompileResponse = await response.json()

    if (data.compile.status === 'success' && data.compile.outputFiles) {
      const pdfFile = data.compile.outputFiles.find(f => f.type === 'pdf')
      const logFile = data.compile.outputFiles.find(f => f.type === 'log')

      return {
        success: true,
        pdfUrl: pdfFile?.url,
        logUrl: logFile?.url,
      }
    } else {
      return {
        success: false,
        error: data.compile.error || 'Compilation failed',
      }
    }
  } catch (error: any) {
    console.error('CLSI compilation error:', error)
    return {
      success: false,
      error: error.message || 'Failed to compile with CLSI',
    }
  }
}

/**
 * Check if CLSI service is available
 */
export async function checkCLSIAvailability(): Promise<boolean> {
  const clsiUrl = config.overleafClsiUrl || 'http://localhost:3013'
  
  try {
    const response = await fetch(`${clsiUrl}/status`, {
      method: 'GET',
      signal: AbortSignal.timeout(5000), // 5 second timeout
    })
    return response.ok && (await response.text()).includes('CLSI is alive')
  } catch (error) {
    return false
  }
}

/**
 * Clear CLSI cache for a project
 */
export async function clearCLSICache(projectId: string): Promise<boolean> {
  const clsiUrl = config.overleafClsiUrl || 'http://localhost:3013'
  
  try {
    const response = await fetch(`${clsiUrl}/project/${projectId}`, {
      method: 'DELETE',
    })
    return response.ok
  } catch (error) {
    console.error('Failed to clear CLSI cache:', error)
    return false
  }
}

