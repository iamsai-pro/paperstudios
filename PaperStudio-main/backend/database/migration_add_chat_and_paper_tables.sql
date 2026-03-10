-- =====================================================
-- Migration: Add chat and find-relevant-papers tables
-- =====================================================
-- Run this migration if you have an existing database
-- and need to add chat and paper search storage.
-- Requires: projects table to exist (for chat_sessions.project_id FK).
-- =====================================================

-- 8. CHAT_SESSIONS
CREATE TABLE IF NOT EXISTS chat_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    title TEXT NOT NULL DEFAULT 'New Chat',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_id ON chat_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_project_id ON chat_sessions(project_id);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_updated_at ON chat_sessions(updated_at);
COMMENT ON TABLE chat_sessions IS 'Chat conversations (global or per project) for AI assistant';

-- 9. CHAT_MESSAGES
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
COMMENT ON TABLE chat_messages IS 'Individual messages in a chat session';

-- 10. PAPER_SEARCHES
CREATE TABLE IF NOT EXISTS paper_searches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    query TEXT NOT NULL,
    limit_count INT DEFAULT 10,
    offset_count INT DEFAULT 0,
    sort_by TEXT DEFAULT 'relevance',
    result_count INT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS idx_paper_searches_user_id ON paper_searches(user_id);
CREATE INDEX IF NOT EXISTS idx_paper_searches_created_at ON paper_searches(created_at);
CREATE INDEX IF NOT EXISTS idx_paper_searches_query ON paper_searches(query);
COMMENT ON TABLE paper_searches IS 'Log of find-relevant-papers search queries per user';

-- 11. SAVED_PAPERS
CREATE TABLE IF NOT EXISTS saved_papers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    paper_id TEXT NOT NULL,
    paper_data JSONB NOT NULL,
    source TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    notes TEXT,
    UNIQUE(user_id, paper_id)
);
CREATE INDEX IF NOT EXISTS idx_saved_papers_user_id ON saved_papers(user_id);
CREATE INDEX IF NOT EXISTS idx_saved_papers_paper_id ON saved_papers(paper_id);
CREATE INDEX IF NOT EXISTS idx_saved_papers_created_at ON saved_papers(created_at);
COMMENT ON TABLE saved_papers IS 'Papers saved by user from find relevant papers';
