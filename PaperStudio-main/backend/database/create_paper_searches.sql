-- PaperStudio: table for storing recent paper searches per user (powers "Recents" on Find Relevant Papers)
-- Run this in your Supabase SQL editor or Postgres database if the table does not exist.

create table if not exists public.paper_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  query text not null,
  limit_count int default 10,
  offset_count int default 0,
  sort_by text default 'relevance',
  result_count int,
  created_at timestamptz not null default now(),
  metadata jsonb default '{}'::jsonb
);

create index if not exists idx_paper_searches_user_id on public.paper_searches(user_id);
create index if not exists idx_paper_searches_created_at on public.paper_searches(created_at desc);
create index if not exists idx_paper_searches_query on public.paper_searches(query);

comment on table public.paper_searches is 'Log of find-relevant-papers search queries per user for Recents';
