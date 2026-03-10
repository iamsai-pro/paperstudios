-- =====================================================
-- PaperStudio Database Schema
-- =====================================================
-- This file contains all table definitions for PaperStudio
-- Compatible with PostgreSQL (Supabase)
-- Version: 2.0 (Updated with watchlist support structure)
-- =====================================================

-- =====================================================
-- 1. PROJECTS TABLE
-- =====================================================
-- Stores research paper projects
CREATE TABLE IF NOT EXISTS projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,  -- Owner of the project (required by Supabase schema)
    title TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'::jsonb
);

-- Indexes for projects
CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id);
CREATE INDEX IF NOT EXISTS idx_projects_created_at ON projects(created_at);
CREATE INDEX IF NOT EXISTS idx_projects_updated_at ON projects(updated_at);

-- =====================================================
-- 2. PROJECT_FILES TABLE
-- =====================================================
-- Stores file metadata for project files (LaTeX, images, etc.)
-- Supports: .tex, .cls, .sty, .bib (LaTeX files)
--           .jpg, .jpeg, .png, .gif, .svg, .pdf (images and PDFs)
-- Images are stored in Supabase Storage and referenced in LaTeX via \includegraphics
CREATE TABLE IF NOT EXISTS project_files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    storage_key TEXT NOT NULL,  -- Supabase Storage key (format: <project_id>/<file_name>)
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(project_id, file_name)
);

-- Indexes for project_files
CREATE INDEX IF NOT EXISTS idx_project_files_project_id ON project_files(project_id);
CREATE INDEX IF NOT EXISTS idx_project_files_storage_key ON project_files(storage_key);

-- =====================================================
-- 3. GENERATION_PROVENANCE TABLE
-- =====================================================
-- Tracks AI generation metadata for audit and reproducibility
CREATE TABLE IF NOT EXISTS generation_provenance (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    model_version TEXT,  -- e.g., "gemini-2.5-flash"
    prompt_summary TEXT,  -- Summary of the prompt used
    retrieval_context TEXT,  -- RAG context if used
    source_documents TEXT[],  -- Array of source document references
    watchlist_papers JSONB,  -- Watchlist papers used for generation (section -> papers array)
    metadata JSONB DEFAULT '{}'::jsonb  -- Additional metadata
);

-- Indexes for generation_provenance
CREATE INDEX IF NOT EXISTS idx_provenance_project_id ON generation_provenance(project_id);
CREATE INDEX IF NOT EXISTS idx_provenance_timestamp ON generation_provenance(timestamp);
CREATE INDEX IF NOT EXISTS idx_provenance_model_version ON generation_provenance(model_version);

-- =====================================================
-- 4. COMPILE_LOGS TABLE
-- =====================================================
-- Stores LaTeX compilation logs and results
CREATE TABLE IF NOT EXISTS compile_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    success BOOLEAN,  -- Whether compilation succeeded
    log_output TEXT,  -- Full compilation log output
    pdf_url TEXT,  -- URL/path to generated PDF
    metadata JSONB DEFAULT '{}'::jsonb  -- Additional compilation metadata
);

-- Indexes for compile_logs
CREATE INDEX IF NOT EXISTS idx_compile_logs_project_id ON compile_logs(project_id);
CREATE INDEX IF NOT EXISTS idx_compile_logs_timestamp ON compile_logs(timestamp);
CREATE INDEX IF NOT EXISTS idx_compile_logs_success ON compile_logs(success);

-- =====================================================
-- 5. AUDIT_LOG TABLE
-- =====================================================
-- Comprehensive audit trail for compliance and security
CREATE TABLE IF NOT EXISTS audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,  -- User who performed the action (nullable for system actions)
    project_id UUID,  -- Related project (nullable for non-project actions)
    action TEXT NOT NULL,  -- Action type (e.g., "CHAT_MESSAGE", "GENERATE_PAPER", "COMPILE", "PAPER_SEARCH", "WATCHLIST_ADD")
    details JSONB,  -- Additional action details
    ip_address TEXT,  -- IP address of the requester
    user_agent TEXT,  -- User agent string
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for audit_log
CREATE INDEX IF NOT EXISTS idx_audit_log_user_id ON audit_log(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_project_id ON audit_log(project_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_action ON audit_log(action);
CREATE INDEX IF NOT EXISTS idx_audit_log_timestamp ON audit_log(timestamp);

-- =====================================================
-- 6. WATCHLISTS TABLE (Optional - for server-side watchlist storage)
-- =====================================================
-- Stores user watchlists and paper collections
-- Note: Currently watchlists are stored in localStorage (client-side)
-- This table is provided for future server-side persistence
CREATE TABLE IF NOT EXISTS watchlists (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,  -- Owner of the watchlist
    name TEXT NOT NULL,  -- Watchlist name (e.g., "My Watchlist", "Literature Review Papers")
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'::jsonb,
    UNIQUE(user_id, name)  -- Each user can have unique watchlist names
);

-- Indexes for watchlists
CREATE INDEX IF NOT EXISTS idx_watchlists_user_id ON watchlists(user_id);
CREATE INDEX IF NOT EXISTS idx_watchlists_name ON watchlists(name);
CREATE INDEX IF NOT EXISTS idx_watchlists_created_at ON watchlists(created_at);

-- =====================================================
-- 7. WATCHLIST_PAPERS TABLE (Optional - for server-side watchlist storage)
-- =====================================================
-- Stores papers in watchlists
-- Note: Currently papers are stored in localStorage (client-side)
-- This table is provided for future server-side persistence
CREATE TABLE IF NOT EXISTS watchlist_papers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    watchlist_id UUID NOT NULL REFERENCES watchlists(id) ON DELETE CASCADE,
    paper_id TEXT NOT NULL,  -- Paper ID from search results
    paper_data JSONB NOT NULL,  -- Full paper object (title, authors, abstract, etc.)
    added_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(watchlist_id, paper_id)  -- Prevent duplicate papers in same watchlist
);

-- Indexes for watchlist_papers
CREATE INDEX IF NOT EXISTS idx_watchlist_papers_watchlist_id ON watchlist_papers(watchlist_id);
CREATE INDEX IF NOT EXISTS idx_watchlist_papers_paper_id ON watchlist_papers(paper_id);
CREATE INDEX IF NOT EXISTS idx_watchlist_papers_added_at ON watchlist_papers(added_at);

-- =====================================================
-- 8. CHAT_SESSIONS TABLE
-- =====================================================
-- One row per chat conversation (global or per project)
CREATE TABLE IF NOT EXISTS chat_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,  -- nullable: global chat vs project chat
    title TEXT NOT NULL DEFAULT 'New Chat',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_id ON chat_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_project_id ON chat_sessions(project_id);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_updated_at ON chat_sessions(updated_at);

-- =====================================================
-- 9. CHAT_MESSAGES TABLE
-- =====================================================
-- Messages belonging to a chat session
CREATE TABLE IF NOT EXISTS chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_session_id ON chat_messages(session_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_created_at ON chat_messages(created_at);

-- =====================================================
-- 10. PAPER_SEARCHES TABLE
-- =====================================================
-- Log of "find relevant papers" search queries per user
CREATE TABLE IF NOT EXISTS paper_searches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    query TEXT NOT NULL,
    limit_count INT DEFAULT 10,
    offset_count INT DEFAULT 0,
    sort_by TEXT DEFAULT 'relevance',
    result_count INT,  -- optional: how many results returned
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_paper_searches_user_id ON paper_searches(user_id);
CREATE INDEX IF NOT EXISTS idx_paper_searches_created_at ON paper_searches(created_at);
CREATE INDEX IF NOT EXISTS idx_paper_searches_query ON paper_searches(query);

-- =====================================================
-- 11. SAVED_PAPERS TABLE
-- =====================================================
-- Papers a user saved from "find relevant papers" (per user)
CREATE TABLE IF NOT EXISTS saved_papers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    paper_id TEXT NOT NULL,  -- external ID from OpenAlex/arXiv/Semantic Scholar
    paper_data JSONB NOT NULL,  -- full paper object: title, authors, abstract, year, etc.
    source TEXT,  -- 'openalex' | 'arxiv' | 'semantic_scholar'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    notes TEXT,
    UNIQUE(user_id, paper_id)
);

CREATE INDEX IF NOT EXISTS idx_saved_papers_user_id ON saved_papers(user_id);
CREATE INDEX IF NOT EXISTS idx_saved_papers_paper_id ON saved_papers(paper_id);
CREATE INDEX IF NOT EXISTS idx_saved_papers_created_at ON saved_papers(created_at);

-- =====================================================
-- 12. USER_API_KEYS TABLE
-- =====================================================
-- Stores per-user API keys (e.g., Gemini) for optional advanced features.
-- Keys are sensitive and should never be exposed fully to the client.
CREATE TABLE IF NOT EXISTS user_api_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    provider TEXT NOT NULL, -- e.g. 'gemini'
    name TEXT NOT NULL,     -- user-friendly label
    api_key TEXT NOT NULL,  -- stored encrypted/secured at rest if possible
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_user_api_keys_user_id ON user_api_keys(user_id);
CREATE INDEX IF NOT EXISTS idx_user_api_keys_provider ON user_api_keys(provider);

-- =====================================================
-- 13. USERS TABLE (Optional - for future authentication)
-- =====================================================
-- Uncomment if you want to add user management
/*
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    name TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
*/

-- =====================================================
-- COMMENTS
-- =====================================================
COMMENT ON TABLE projects IS 'Research paper projects created by users';
COMMENT ON TABLE project_files IS 'File metadata for project files stored in Supabase Storage. Includes LaTeX source files (.tex, .cls, .sty, .bib) and images (.jpg, .png, .gif, .svg, .pdf). Images can be referenced in LaTeX using \includegraphics{filename}';
COMMENT ON TABLE generation_provenance IS 'AI generation metadata for audit and reproducibility. Includes watchlist papers used for Literature Review/References sections';
COMMENT ON TABLE compile_logs IS 'LaTeX compilation logs and results';
COMMENT ON TABLE audit_log IS 'Comprehensive audit trail for compliance and security';
COMMENT ON TABLE watchlists IS 'User watchlists for organizing research papers (optional server-side storage)';
COMMENT ON TABLE watchlist_papers IS 'Papers stored in watchlists (optional server-side storage)';
COMMENT ON TABLE chat_sessions IS 'Chat conversations (global or per project) for AI assistant';
COMMENT ON TABLE chat_messages IS 'Individual messages in a chat session';
COMMENT ON TABLE paper_searches IS 'Log of find-relevant-papers search queries per user';
COMMENT ON TABLE saved_papers IS 'Papers saved by user from find relevant papers (per user)';
COMMENT ON TABLE user_api_keys IS 'Per-user API keys (e.g., Gemini). Keys are sensitive and never returned in full to clients.';

COMMENT ON COLUMN projects.user_id IS 'Owner of the project. Use system UUID (00000000-0000-0000-0000-000000000000) for anonymous projects until authentication is implemented';
COMMENT ON COLUMN project_files.storage_key IS 'MinIO/S3 storage key for the file';
COMMENT ON COLUMN generation_provenance.model_version IS 'AI model version used (e.g., gemini-2.5-flash)';
COMMENT ON COLUMN generation_provenance.watchlist_papers IS 'JSONB object mapping section keys to arrays of watchlist papers used during generation';
COMMENT ON COLUMN compile_logs.pdf_url IS 'URL or path to the generated PDF file';
COMMENT ON COLUMN audit_log.action IS 'Action type: CHAT_MESSAGE, GENERATE_PAPER, COMPILE, DELETE_PROJECT, PAPER_SEARCH, WATCHLIST_ADD, WATCHLIST_REMOVE, etc.';
COMMENT ON COLUMN watchlists.name IS 'Watchlist name (e.g., "My Watchlist", "Literature Review Papers")';
COMMENT ON COLUMN watchlist_papers.paper_data IS 'Full paper object stored as JSONB: {id, title, authors, journal, year, citations, doi, abstract, summary, etc.}';
COMMENT ON COLUMN chat_sessions.project_id IS 'If set, chat is scoped to this project; otherwise global chat';
COMMENT ON COLUMN chat_messages.role IS 'user or assistant';
COMMENT ON COLUMN paper_searches.query IS 'Search query text used for find relevant papers';
COMMENT ON COLUMN saved_papers.paper_data IS 'Full paper object as returned by search API (title, authors, abstract, year, etc.)';

-- =====================================================
-- MIGRATION NOTES
-- =====================================================
-- If upgrading from an existing schema:
-- 
-- 1. Add watchlist_papers column to generation_provenance:
--    ALTER TABLE generation_provenance ADD COLUMN IF NOT EXISTS watchlist_papers JSONB;
--
-- 2. Create watchlists and watchlist_papers tables (optional):
--    Run the CREATE TABLE statements above for watchlists and watchlist_papers
--
-- 3. Update audit_log action types to include:
--    - PAPER_SEARCH
--    - WATCHLIST_CREATE
--    - WATCHLIST_UPDATE
--    - WATCHLIST_DELETE
--    - WATCHLIST_ADD_PAPER
--    - WATCHLIST_REMOVE_PAPER
--
-- 4. Add chat and paper search tables (run migration_add_chat_and_paper_tables.sql if not using full schema)
