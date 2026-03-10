import 'dotenv/config'

export const config = {
  port: parseInt(process.env.PORT || '3000'),
  nodeEnv: process.env.NODE_ENV || 'development',
  
  // Gemini
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiApiBaseUrl: process.env.GEMINI_API_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta',
  geminiChatModel: process.env.GEMINI_CHAT_MODEL || 'gemini-1.5-flash',
  
  // Database
  databaseUrl: process.env.DATABASE_URL || '',
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  
  // JWT (for Supabase Auth: use Supabase project JWT Secret from Dashboard > API)
  jwtSecret: process.env.JWT_SECRET || 'change_this_in_production',
  supabaseJwtSecret: process.env.SUPABASE_JWT_SECRET || process.env.JWT_SECRET || '',
  
  // Rate Limiting - DISABLED
  // Rate limiting has been removed for unlimited requests
  // rateLimitMax: parseInt(process.env.RATE_LIMIT_MAX || '1000'),
  // rateLimitWindow: process.env.RATE_LIMIT_WINDOW || '1h',
  
  // Compilation
  compileTimeoutMs: parseInt(process.env.COMPILE_TIMEOUT_MS || '120000'), // 2 minutes default
  maxFileSizeMB: parseInt(process.env.MAX_FILE_SIZE_MB || '10'),
  
  // Overleaf CLSI (optional - for alternative compilation)
  // Prefer LATEX_COMPILE_ENDPOINT or OVERLEAF_CLSI_URL if set; fallback when USE_OVERLEAF_CLSI is true
  overleafClsiUrl:
    (process.env.LATEX_COMPILE_ENDPOINT || process.env.OVERLEAF_CLSI_URL || '').trim() ||
    'http://localhost:3013',
  useOverleafClsi: process.env.USE_OVERLEAF_CLSI === 'true',

  // Invitations / Share (email)
  resendApiKey: process.env.RESEND_API_KEY || '',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  inviteExpiryDays: parseInt(process.env.INVITE_EXPIRY_DAYS || '7', 10),

  // CORS: origins allowed to call this backend (deployed frontend + local dev)
  // Normalize trailing slashes so deduplication works (strip trailing slash, trim)
  corsOrigins: ((): string[] => {
    const normalize = (o: string) => o.trim().replace(/\/+$/, '')
    const fromEnv = process.env.CORS_ORIGINS
      ? process.env.CORS_ORIGINS.split(',').map((o) => normalize(o)).filter(Boolean)
      : []
    const fromFrontend = process.env.FRONTEND_URL
      ? [normalize(process.env.FRONTEND_URL)]
      : []
    const local = [
      'http://localhost:3001',
      'http://localhost:5173',
      'http://127.0.0.1:3001',
      'http://127.0.0.1:5173',
    ]
    return [...fromEnv, ...fromFrontend, ...local].filter((o, i, a) => a.indexOf(o) === i)
  })(),
}

