# PaperStudio Database Schema

This directory contains the complete database schema for PaperStudio.

## Files

- `schema.sql` - Complete SQL schema with all tables, indexes, and comments
- `migration_add_chat_and_paper_tables.sql` - Migration to add chat and paper search tables to an existing DB
- `migration_add_watchlist_papers.sql` - Migration to add watchlist_papers column to generation_provenance

## Quick Setup

### For Supabase/PostgreSQL:

```bash
# Connect to your database and run:
psql $DATABASE_URL -f schema.sql
```

Or in Supabase Dashboard:
1. Go to SQL Editor
2. Copy and paste the contents of `schema.sql`
3. Run the query

## Tables Overview

### 1. `projects`
Stores research paper projects.
- **Required fields**: `id`, `user_id`, `title`
- **Key relationships**: Referenced by `project_files`, `generation_provenance`, `compile_logs`

### 2. `project_files`
Stores file metadata for project files (LaTeX, images, etc.).
- **Required fields**: `id`, `project_id`, `file_name`, `storage_key`
- **Unique constraint**: `(project_id, file_name)`

### 3. `generation_provenance`
Tracks AI generation metadata for audit and reproducibility.
- **Required fields**: `id`, `project_id`
- **Purpose**: Records which AI model was used, prompts, and context

### 4. `compile_logs`
Stores LaTeX compilation logs and results.
- **Required fields**: `id`, `project_id`
- **Purpose**: Tracks compilation attempts, success/failure, and PDF outputs

### 5. `audit_log`
Comprehensive audit trail for compliance and security.
- **Required fields**: `id`, `action`
- **Purpose**: Records all user actions for compliance and debugging

### 6–7. `watchlists`, `watchlist_papers`
Optional server-side storage for user watchlists and papers in watchlists.

### 8. `chat_sessions`
Stores chat conversations (global or per project).
- **Required fields**: `id`, `user_id`, `title`
- **Optional**: `project_id` – if set, chat is scoped to that project
- **Purpose**: Persist AI assistant chat sessions per user

### 9. `chat_messages`
Individual messages in a chat session.
- **Required fields**: `id`, `session_id`, `role` (`user` | `assistant`), `content`
- **Purpose**: Store each message in a conversation for history and resume

### 10. `paper_searches`
Log of "find relevant papers" search queries per user.
- **Required fields**: `id`, `user_id`, `query`
- **Optional**: `limit_count`, `offset_count`, `sort_by`, `result_count`
- **Purpose**: Search history and analytics

### 11. `saved_papers`
Papers a user saved from find-relevant-papers results.
- **Required fields**: `id`, `user_id`, `paper_id`, `paper_data` (JSONB)
- **Unique**: `(user_id, paper_id)` – one save per paper per user
- **Purpose**: User’s saved/relevant papers across sessions

## Important Notes

### User ID Handling

Currently, the system uses a system user ID for anonymous projects:
```sql
-- System user ID for unauthenticated requests
'00000000-0000-0000-0000-000000000000'
```

When implementing authentication, replace this with actual user IDs from your auth system.

### Foreign Key Constraints

All foreign keys use `ON DELETE CASCADE`, meaning:
- Deleting a project will automatically delete all related files, provenance records, and compile logs
- This ensures data consistency

### Indexes

Indexes are created for:
- Foreign keys (for fast joins)
- Timestamps (for time-based queries)
- Frequently queried fields (user_id, action, etc.)

## Migration Notes

If you're updating an existing database:

1. **Adding user_id to projects** (if missing):
```sql
ALTER TABLE projects 
ADD COLUMN IF NOT EXISTS user_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000';
```

2. **Adding chat and paper tables** (if missing):
```bash
psql $DATABASE_URL -f migration_add_chat_and_paper_tables.sql
```

3. **Adding indexes** (if missing):
```sql
-- Run the CREATE INDEX statements from schema.sql
-- They use IF NOT EXISTS so they're safe to run multiple times
```

## Database Requirements

- **PostgreSQL 12+** (Supabase uses PostgreSQL)
- **UUID extension** (usually enabled by default)
- **JSONB support** (for metadata fields)

## Storage Integration

Files are stored in MinIO/S3, not in the database. The `project_files` table only stores metadata:
- `storage_key`: The key/path in MinIO/S3
- `file_name`: The logical filename
- Actual file content is in object storage

