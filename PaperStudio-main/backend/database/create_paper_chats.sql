-- PaperStudio: table for storing per-paper chat history
-- Run this in your Supabase SQL editor or Postgres database.

create table if not exists public.paper_chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  paper_id text not null,
  question text,
  answer text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_paper_chats_user_id on public.paper_chats(user_id);
create index if not exists idx_paper_chats_paper_id on public.paper_chats(paper_id, created_at desc);
