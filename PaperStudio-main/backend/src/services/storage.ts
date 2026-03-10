import { supabase } from '../database/supabase.js'
import { config } from '../config.js'
import { v4 as uuidv4 } from 'uuid'

// Supabase Storage buckets
const STORAGE_BUCKET_PROJECTS = 'paperstudio-projects'
const STORAGE_BUCKET_PDFS = 'paperstudio-pdfs'

/**
 * Ensure storage buckets exist in Supabase
 */
async function ensureBuckets(): Promise<void> {
  try {
    // Check if projects bucket exists
    const { data: buckets, error: listError } = await supabase.storage.listBuckets()
    
    if (listError) {
      console.warn('Failed to list Supabase buckets:', listError.message)
      return
    }

    const bucketNames = buckets?.map(b => b.name) || []
    
    // Create projects bucket if it doesn't exist
    if (!bucketNames.includes(STORAGE_BUCKET_PROJECTS)) {
      const { error: createError } = await supabase.storage.createBucket(STORAGE_BUCKET_PROJECTS, {
        public: false, // Private bucket for project files
      })
      if (createError) {
        console.warn(`Failed to create bucket ${STORAGE_BUCKET_PROJECTS}:`, createError.message)
      } else {
        console.log(`Created Supabase storage bucket: ${STORAGE_BUCKET_PROJECTS}`)
      }
    }

    // Create PDFs bucket if it doesn't exist
    if (!bucketNames.includes(STORAGE_BUCKET_PDFS)) {
      const { error: createError } = await supabase.storage.createBucket(STORAGE_BUCKET_PDFS, {
        public: true, // Public bucket for PDFs (read-only)
      })
      if (createError) {
        console.warn(`Failed to create bucket ${STORAGE_BUCKET_PDFS}:`, createError.message)
      } else {
        console.log(`Created Supabase storage bucket: ${STORAGE_BUCKET_PDFS}`)
      }
    }
  } catch (error: any) {
    console.warn('Failed to ensure Supabase storage buckets:', error.message)
  }
}

// Initialize buckets on module load (non-blocking)
void ensureBuckets().catch((error) => {
  console.warn('Supabase storage initialization warning:', error.message)
})

/**
 * Get content type for a file based on extension
 */
function getContentType(fileName: string): string {
  const ext = fileName.toLowerCase().split('.').pop() || ''
  const contentTypes: Record<string, string> = {
    'tex': 'text/plain',
    'txt': 'text/plain',
    'jpg': 'image/jpeg',
    'jpeg': 'image/jpeg',
    'png': 'image/png',
    'gif': 'image/gif',
    'pdf': 'application/pdf',
    'svg': 'image/svg+xml',
    'cls': 'text/plain',
    'sty': 'text/plain',
    'bib': 'text/plain',
  }
  return contentTypes[ext] || 'application/octet-stream'
}

/**
 * Save a project file to Supabase Storage
 */
export async function saveProjectFile(
  projectId: string,
  fileName: string,
  content: string | Buffer,
  contentType?: string
): Promise<string> {
  if (!config.supabaseUrl || !config.supabaseServiceRoleKey) {
    throw new Error('Supabase storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env')
  }

  const storageKey = `${projectId}/${fileName}`
  const buffer = typeof content === 'string' ? Buffer.from(content, 'utf-8') : content
  const fileContentType = contentType || getContentType(fileName)

  try {
    const { error } = await supabase.storage
      .from(STORAGE_BUCKET_PROJECTS)
      .upload(storageKey, buffer, {
        contentType: fileContentType,
        upsert: true, // Overwrite if exists
      })

    if (error) {
      throw error
    }

    return storageKey
  } catch (error: any) {
    throw new Error(`Failed to save file to Supabase storage: ${error.message}`)
  }
}

/**
 * Get a project file from Supabase Storage
 */
export async function getProjectFile(storageKey: string): Promise<string> {
  if (!config.supabaseUrl || !config.supabaseServiceRoleKey) {
    throw new Error('Supabase storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env')
  }

  try {
    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKET_PROJECTS)
      .download(storageKey)

    if (error) {
      throw error
    }

    if (!data) {
      throw new Error(`File not found: ${storageKey}`)
    }

    // Convert Blob to string
    const arrayBuffer = await data.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)
    return buffer.toString('utf-8')
  } catch (error: any) {
    throw new Error(`Failed to get file from Supabase storage: ${error.message}`)
  }
}

/**
 * Delete a project file from Supabase Storage
 */
export async function deleteProjectFile(storageKey: string): Promise<void> {
  if (!config.supabaseUrl || !config.supabaseServiceRoleKey) {
    throw new Error('Supabase storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env')
  }

  try {
    const { error } = await supabase.storage
      .from(STORAGE_BUCKET_PROJECTS)
      .remove([storageKey])

    if (error) {
      throw error
    }
  } catch (error: any) {
    throw new Error(`Failed to delete file from Supabase storage: ${error.message}`)
  }
}

/**
 * Save a PDF to Supabase Storage and return public URL
 */
export async function savePDF(projectId: string, pdfBuffer: Buffer): Promise<string> {
  if (!config.supabaseUrl || !config.supabaseServiceRoleKey) {
    throw new Error('Supabase storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env')
  }

  const pdfKey = `${projectId}/${uuidv4()}.pdf`

  try {
    const { error } = await supabase.storage
      .from(STORAGE_BUCKET_PDFS)
      .upload(pdfKey, pdfBuffer, {
        contentType: 'application/pdf',
        upsert: true,
      })

    if (error) {
      throw error
    }

    // Get public URL
    const { data: urlData } = supabase.storage
      .from(STORAGE_BUCKET_PDFS)
      .getPublicUrl(pdfKey)

    if (!urlData?.publicUrl) {
      throw new Error('Failed to get public URL for PDF')
    }

    return urlData.publicUrl
  } catch (error: any) {
    throw new Error(`Failed to save PDF to Supabase storage: ${error.message}`)
  }
}

/**
 * List all files for a project
 */
export async function listProjectFiles(projectId: string): Promise<string[]> {
  if (!config.supabaseUrl || !config.supabaseServiceRoleKey) {
    throw new Error('Supabase storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env')
  }

  try {
    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKET_PROJECTS)
      .list(projectId, {
        limit: 100,
        offset: 0,
        sortBy: { column: 'name', order: 'asc' },
      })

    if (error) {
      throw error
    }

    return (data || []).map(file => file.name)
  } catch (error: any) {
    throw new Error(`Failed to list files from Supabase storage: ${error.message}`)
  }
}
