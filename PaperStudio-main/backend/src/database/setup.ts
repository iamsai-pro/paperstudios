import pg from 'pg'
import { config } from '../config.js'

const { Pool } = pg

export const pool = config.databaseUrl
  ? new Pool({
      connectionString: config.databaseUrl,
      connectionTimeoutMillis: 10000,
      max: 10,
      idleTimeoutMillis: 30000,
      ssl: config.databaseUrl.includes('supabase')
        ? {
            rejectUnauthorized: false,
          }
        : undefined,
    })
  : null

if (pool) {
  pool.on('error', (err) => {
    console.warn('Database pool error (database may not be available):', err.message)
  })
}

async function runQuery(text: string, params?: any[]) {
  if (!pool) {
    throw new Error('DATABASE_URL is not configured.')
  }
  return pool.query(text, params)
}

export async function setupDatabase() {
  if (!pool) {
    console.warn('Skipping database setup because DATABASE_URL is not configured.')
    return
  }
  try {
    // Create projects table
    await runQuery(`
      CREATE TABLE IF NOT EXISTS projects (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        title TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW(),
        metadata JSONB DEFAULT '{}'::jsonb
      )
    `)

    // Create files table
    await runQuery(`
      CREATE TABLE IF NOT EXISTS project_files (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
        file_name TEXT NOT NULL,
        storage_key TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW(),
        UNIQUE(project_id, file_name)
      )
    `)

    // Create provenance/audit table
    await runQuery(`
      CREATE TABLE IF NOT EXISTS generation_provenance (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
        timestamp TIMESTAMP DEFAULT NOW(),
        model_version TEXT,
        prompt_summary TEXT,
        retrieval_context TEXT,
        source_documents TEXT[],
        metadata JSONB DEFAULT '{}'::jsonb
      )
    `)

    // Create compile logs table
    await runQuery(`
      CREATE TABLE IF NOT EXISTS compile_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
        timestamp TIMESTAMP DEFAULT NOW(),
        success BOOLEAN,
        log_output TEXT,
        pdf_url TEXT,
        metadata JSONB DEFAULT '{}'::jsonb
      )
    `)

    // Audit log table
    await runQuery(`
      CREATE TABLE IF NOT EXISTS audit_log (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID,
        project_id UUID,
        action TEXT NOT NULL,
        details JSONB,
        ip_address TEXT,
        user_agent TEXT,
        timestamp TIMESTAMP DEFAULT NOW()
      )
    `)

    await runQuery(`CREATE INDEX IF NOT EXISTS idx_audit_project ON audit_log(project_id)`)
    await runQuery(`CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_log(action)`)
    await runQuery(`CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_log(timestamp)`)

    console.log('✅ Database tables initialized')
  } catch (error) {
    console.error('❌ Database setup error:', error)
    throw error
  }
}
