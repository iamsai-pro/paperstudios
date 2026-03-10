# PaperStudio – File Structure

This document describes where files live and how the repo is split between **frontend** and **backend**.

## Root (monorepo)

- **package.json** – Workspace scripts: `npm run dev` (frontend + backend), `build`, `install:all`
- **docker-compose.yml** – Optional local services
- **netlify.toml** – Frontend deploy config (build base: `frontend/`)
- **.netlifyignore** – Excludes backend from Netlify deploy
- **.gitignore** – Repo-wide ignores
- **README.md**, **LICENSE**, **ARCHITECTURE.md**, **AUTH_SUPABASE.md**, **CONTRIBUTING.md**, **DEPLOYMENT.md**, **GETTING_STARTED.md**, **SECURITY.md**, etc. – Project docs

## Frontend (`frontend/`)

All UI and client-side code:

- **frontend/src/** – React app
  - **pages/** – Route pages (HomePage, EditorPage, PaperSearchResultsPage, PaperDetailsPage, etc.)
  - **components/** – Reusable UI (Sidebar, TopNav, ui/*, images)
  - **lib/** – supabase.ts, utils
  - **App.tsx**, **main.tsx**, **index.css**
- **frontend/public/** – Static assets (e.g. assist.png)
- **frontend/index.html**, **vite.config.ts**, **tailwind.config.js**, **tsconfig.json**, **package.json**

## Backend (`backend/`)

All server, API, and DB-related code:

- **backend/src/** – Node/Express app
  - **routes/** – API handlers (paper-search, compile, chatbot, projects, etc.)
  - **services/** – Business logic (gemini, rag, storage, compile-queue, etc.)
  - **middleware/** – auth
  - **database/** – Supabase/setup
  - **server.ts**, **config.ts**
- **backend/database/** – SQL schema and migrations
  - **schema.sql** – Main schema
  - **migration_*.sql** – Migrations
  - **create_paper_chats.sql**, **create_paper_searches.sql** – Optional standalone table scripts
- **backend/templates/** – LaTeX templates (acm, apa, elsevier, etc.)
- **backend/sql/** – Removed; SQL lives under **backend/database/**
- **backend/requirements.txt** – Optional Python tooling for scripts (pip install from `backend/`)
- **backend/env.example**, **Dockerfile.compile-worker**, **tsconfig.json**, **package.json**
- **backend/INSTALL_PANDOC.md**, **backend/SUPABASE_STORAGE_SETUP.md** – Backend-specific docs

## Summary

| Area              | Location        |
|-------------------|-----------------|
| React / Vite / UI | `frontend/`     |
| API / Server / DB | `backend/`      |
| Monorepo scripts  | Root `package.json` |
| Frontend deploy   | Root `netlify.toml` (base: frontend) |
| Optional Python   | `backend/requirements.txt` |
