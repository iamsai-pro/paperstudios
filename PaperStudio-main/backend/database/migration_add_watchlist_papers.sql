-- =====================================================
-- Migration: Add watchlist_papers column to generation_provenance
-- =====================================================
-- Run this migration if you have an existing database
-- and need to add the watchlist_papers column
-- =====================================================

-- Add watchlist_papers column to generation_provenance table
ALTER TABLE generation_provenance 
ADD COLUMN IF NOT EXISTS watchlist_papers JSONB;

-- Add comment to document the column
COMMENT ON COLUMN generation_provenance.watchlist_papers IS 
'JSONB object mapping section keys to arrays of watchlist papers used during generation. 
Format: {"relatedWork": [...papers...], "references": [...papers...]}';
