# PaperStudio

A comprehensive research paper generation and editing platform with AI-powered content creation, real-time collaboration, and integrated LaTeX compilation.

[![License](https://img.shields.io/badge/license-Proprietary-red.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen.svg)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3+-blue.svg)](https://www.typescriptlang.org/)

## ✨ Features

- **🤖 AI-Powered Generation**: Generate IEEE-formatted LaTeX papers using Google Gemini AI
- **📝 Overleaf-like Editor**: Three-pane interface with file tree, Monaco editor, and PDF preview with selectable text and sync-to-source
- **👥 Real-time Collaboration**: Multi-user editing with Yjs and presence awareness
- **🔒 Secure Compilation**: Sandboxed LaTeX compilation with resource limits
- **🔍 Academic Integrity**: AI detection, plagiarism checking, and provenance tracking
- **✍️ Content Humanizer**: Human-first rewriting engine that reduces AI detection signals—section content is humanized before paper creation (synonym replacement, sentence restructuring, epistemic stance, rhythm variation)
- **📄 Template Conversion**: Convert Word documents and PDFs to LaTeX templates
- **🔎 Paper Search**: Search academic papers from multiple sources
- **💬 Chat Interface**: Interactive chat for paper generation assistance
- **📤 Share & Invitations**: Invite collaborators by email (Editor/Reviewer/Viewer). Invitees see pending invitations on the Projects page and can accept or decline. Optional email delivery via Resend.
- **📥 Download**: Export project as PDF, Word (DOCX), or LaTeX source
- **🎨 Modern UI**: Built with shadcn/ui components and Tailwind CSS

## 🏗️ Architecture

- **Frontend**: React 18 + TypeScript + Vite + shadcn/ui + Monaco Editor + PDF.js + Yjs
- **Backend**: Node.js + Fastify + TypeScript + Supabase Postgres
- **Storage**: MinIO/S3 for files, Supabase Postgres for metadata
- **Compilation**: Inline pdflatex execution with sandboxing + Mobile-compatible web-based compilation (Overleaf CLSI)
- **Real-time**: y-websocket server for collaboration
- **AI**: Google Gemini API for content generation
- **Humanizer**: Rule-based rewriting engine (pattern removal, synonym replacement, sentence restructuring) to reduce AI-like statistical patterns

## 🚀 Quick Start

### Prerequisites

- **Node.js** 18+ ([Download](https://nodejs.org/))
- **Docker** and **Docker Compose** ([Download](https://www.docker.com/))
- **Git** ([Download](https://git-scm.com/))
- **Gemini API Key** ([Get one here](https://makersuite.google.com/app/apikey))
- **Supabase Project** ([Create one here](https://supabase.com/))

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/yourusername/paperstudio.git
   cd paperstudio
   ```

2. **Install dependencies**
   ```bash
   npm run install:all
   ```
   (On Windows, if root install fails due to Linux-only dependencies, run `npm install` in `frontend/` and `backend/` separately.)

3. **Start infrastructure services**
   ```bash
   docker-compose up -d
   ```

4. **Configure environment variables**
   
   Copy the example files and fill in your values (never commit real `.env` files; they are in `.gitignore`).
   
   **Backend:** copy `backend/env.example` → `backend/.env`
   ```bash
   cp backend/env.example backend/.env
   ```
   Then set at least: `GEMINI_API_KEY`, `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`. See `backend/env.example` for MinIO and optional Resend (invitation emails).
   
   **Frontend:** copy `frontend/.env.example` → `frontend/.env`
   ```bash
   cp frontend/.env.example frontend/.env
   ```
   Then set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from [Supabase Dashboard](https://supabase.com/dashboard) → Project Settings → API.

5. **Run database migrations (Supabase)**
   
   In the [Supabase Dashboard](https://supabase.com/dashboard) → **SQL Editor**, run:
   - **Main schema**: `backend/database/schema.sql` (if not already applied)
   - **Share feature**: `backend/database/migration_project_invitations.sql` (required for project invitations and sharing)
   
   Without the invitations migration, the Share dialog will not create invitations.

6. **Run the application**
   ```bash
   npm run dev
   ```

7. **Access the application**
   - Frontend: http://localhost:3001
   - Backend API: http://localhost:3000
   - MinIO Console: http://localhost:9001 (minioadmin/minioadmin)

### Optional: Mobile-Compatible LaTeX Compilation

For mobile device support, enable web-based LaTeX compilation using Overleaf CLSI:

1. **Self-hosted Overleaf CLSI** (recommended for production):
   ```bash
   # Install and run Overleaf CLSI
   # See: https://github.com/overleaf/clsi
   ```

2. **Configure in `backend/.env`**:
   ```env
   USE_OVERLEAF_CLSI=true
   # Optional: override compilation endpoint (preferred if set)
   OVERLEAF_CLSI_URL=http://your-clsi-server:3013
   # Or use a different LaTeX compile API (e.g. LaTeX.Online):
   # LATEX_COMPILE_ENDPOINT=https://latexonline.cc/api/compile
   ```
   The backend honors `USE_OVERLEAF_CLSI` and uses `LATEX_COMPILE_ENDPOINT` or `OVERLEAF_CLSI_URL` (in that order) when set; otherwise it falls back to the default Overleaf CLSI URL.

**Note**: Without Overleaf CLSI, compilation uses local `pdflatex` which only works on desktop/server, not mobile devices. See `backend/requirements.txt` for more mobile compilation options.

### Deployed frontend + backend in the cloud (use from mobile)

To use the app from **mobile or anywhere**, deploy the **backend to the cloud** and point the Netlify frontend to it. See **[DEPLOYMENT.md](DEPLOYMENT.md)** → **Run backend in the cloud** for step-by-step (Render, then set `VITE_API_URL` / `VITE_WS_URL` on Netlify and `FRONTEND_URL` on the backend).

### Deployed frontend (e.g. Netlify) with local backend

To use the **deployed frontend** (e.g. on Netlify) while the **backend runs locally** on your machine (same computer only):

1. **Backend** — Allow the frontend origin in CORS. In `backend/.env` set:
   ```env
   FRONTEND_URL=https://your-app.netlify.app
   ```
   (Or set `CORS_ORIGINS` to a comma-separated list of allowed origins.) The backend already allows `localhost` dev origins.

2. **Frontend (Netlify)** — Point the deployed app at your local API. In **Netlify** → Site → **Site configuration** → **Environment variables**, add:
   - `VITE_API_URL` = `http://localhost:3000`
   - `VITE_WS_URL` = `ws://localhost:3000`
   Then **Trigger deploy** so the new build uses these values.

3. **Run the backend locally**: `npm run dev:backend` (or `cd backend && npm run dev`).

4. Open your Netlify URL in the browser. Requests will go to your local backend. This only works when you use the app from the same machine where the backend is running.

### Optional: Invitation emails

To send invite emails (instead of only creating the invitation and sharing the link manually), uncomment and set in `backend/.env` (see `backend/env.example`):

- `RESEND_API_KEY` (from [Resend](https://resend.com))
- `INVITE_FROM_EMAIL`, `FRONTEND_URL`, `INVITE_EXPIRY_DAYS`

## 📖 Documentation

- **[GETTING_STARTED.md](GETTING_STARTED.md)** - Detailed setup and development guide
- **[ARCHITECTURE.md](ARCHITECTURE.md)** - Technical architecture and design decisions
- **[CONTRIBUTING.md](CONTRIBUTING.md)** - Contribution guidelines and code style
- **[DEPLOYMENT.md](DEPLOYMENT.md)** - Production deployment guide
- **[SECURITY.md](SECURITY.md)** - Security policies and best practices

## ⌨️ Keyboard Shortcuts (Editor)

Shortcuts use **Ctrl** on Windows/Linux and **Cmd** on macOS.

### Global (Editor page)

| Shortcut | Action |
|----------|--------|
| **Ctrl+Shift+V** | Toggle Code Editor / Formatted View |
| **Ctrl+Shift+C** | Compile project |

### Editor (when focus is in the code pane)

| Shortcut | Action |
|----------|--------|
| **Ctrl+L** | Open / close assistant chat (Cursor-style) |
| **Ctrl+K** | Open assistant and focus input to generate |
| **Alt+L** | Select current line |
| **Ctrl+Shift+S** | Save (trigger auto-save) |
| **Ctrl+Enter** | Compile |
| **Ctrl+B** | Bold (`\textbf{...}`); press again to unwrap |
| **Ctrl+I** | Italic (`\textit{...}`); press again to unwrap |
| **Ctrl+S** | Section (`\section{...}`); press again to unwrap |
| **Ctrl+E** | Equation (`\[...\]`); press again to unwrap |
| **Ctrl+U** | Itemize (`\begin{itemize}` block); press again to unwrap |
| **Ctrl+F** | Find |
| **Ctrl+H** | Find and replace |
| **Ctrl+G** | Go to line |
| **Ctrl+/** | Toggle line comment |
| **Shift+Alt+F** | Format document |
| **Shift+Alt+Down** | Duplicate line |
| **Alt+Up / Alt+Down** | Move line up / down |
| **Ctrl+Shift+K** | Delete line |
| **Ctrl+Shift+L** | Select all occurrences of selection |
| **Ctrl+Alt+Up / Ctrl+Alt+Down** | Add cursor above / below |

LaTeX formatting shortcuts (Bold, Italic, Section, Equation, Itemize) are **toggle**: first use applies the command, second use on the same content removes it.

## 🛠️ Development

### Available Scripts

```bash
# Install all dependencies
npm run install:all

# Run frontend and backend together
npm run dev

# Run only frontend
npm run dev:frontend

# Run only backend
npm run dev:backend

# Build for production
npm run build

# Build frontend only
npm run build:frontend

# Build backend only
npm run build:backend
```


### Project Structure

```
paperstudio/
├── frontend/              # React frontend application
│   ├── .env.example       # Copy to .env and set VITE_SUPABASE_* (see Quick Start)
│   ├── src/
│   │   ├── components/    # React components
│   │   ├── pages/         # Page components (Chat, Editor, Find Papers, etc.)
│   │   └── lib/           # Utilities
│   └── package.json
├── backend/               # Fastify backend API
│   ├── env.example        # Copy to .env and set Gemini, Supabase, MinIO, etc.
│   ├── src/
│   │   ├── routes/        # API endpoints (generation, humanizer, ai-detector, etc.)
│   │   ├── services/      # Business logic (gemini, humanizer, rag, compile, etc.)
│   │   ├── database/      # Database setup
│   │   └── server.ts      # Entry point
│   └── package.json
├── docker-compose.yml     # Local infrastructure
└── README.md
```

Real `.env` files are in `.gitignore`; only `.env.example` / `env.example` are committed.

## 🔌 API Endpoints

### Generation
- `POST /api/generate-ieee` - Generate IEEE-formatted LaTeX paper
- `POST /api/generate-from-template` - Generate paper from template (section data, format, chat history); section content is humanized before generation
- `POST /api/convert-template` - Convert Word/PDF to LaTeX template

### Projects
- `GET /api/projects` - List all projects (owned + shared with current user)
- `GET /api/projects/:id` - Get project details
- `PATCH /api/projects/:id` - Update project (e.g. title)
- `DELETE /api/projects/:id` - Delete project (owner only)
- `GET /api/projects/:id/files/:fileName` - Get file content
- `PUT /api/projects/:id/files/:fileName` - Update file content
- `POST /api/projects/:id/compile` - Compile LaTeX to PDF
- `GET /api/projects/:id/compile-logs` - Get compilation history
- `GET /api/projects/:id/pdf` - Download compiled PDF (attachment)
- `GET /api/projects/:id/export/docx` - Export project as Word (DOCX)
- `POST /api/projects/:id/invite` - Invite collaborator by email (body: `{ email, role }`; owner only)

### Invitations (Share)
- `GET /api/invitations` - List pending invitations for current user
- `POST /api/invitations/accept` - Accept by token (body: `{ token }`; from email link)
- `POST /api/invitations/:id/accept` - Accept by invitation id (from Projects → Invitations)
- `POST /api/invitations/:id/decline` - Decline invitation

### Paper Search
- `GET /api/papers/search` - Search academic papers
- `POST /api/papers/chat` - Chat with papers for summaries

### AI Detection
- `POST /api/ai-detector/analyze` - Analyze text for AI probability

### Humanizer (Content Humanization)
- `POST /api/humanizer/humanize` - Humanize a single text (modes: `maximum`, `quick`, `academic`)
- `POST /api/humanizer/humanize/batch` - Humanize multiple texts (up to 10)
- `GET /api/humanizer/humanize/info` - Algorithm info and options

### WebSocket
- `WS /ws/collab/:projectId` - Real-time collaboration

## 🔒 Security

- All Gemini API calls are server-side only (keys never exposed to client)
- Sandboxed LaTeX compilation with Docker containers
- JWT authentication for WebSocket connections
- Rate limiting on all endpoints
- Comprehensive audit logging for AI generation
- Input validation and sanitization

See [SECURITY.md](SECURITY.md) for detailed security information.

## 📊 Development Phases

### ✅ Phase 1: Core Generation
- Landing page with shadcn components
- Chat interface for paper generation
- Gemini integration for LaTeX generation
- Project management

### ✅ Phase 2: Editor & Compilation
- Monaco editor integration
- PDF.js preview pane
- LaTeX compilation service
- File management

### ✅ Phase 3: Collaboration
- Yjs real-time collaboration
- Supabase persistence
- S3/MinIO file storage
- WebSocket server

### ✅ Phase 4: Advanced Features
- RAG/file search for grounded generation
- AI detector integration
- Template conversion (Word/PDF to LaTeX)
- Paper search functionality
- Draft review from chat history
- **Content humanizer**: Rule-based rewriting (AI pattern removal, synonym replacement, sentence restructuring, epistemic stance, rhythm variation) applied to section content before paper creation to reduce AI detection signals
- **Share & invitations**: Invite by email (Editor/Reviewer/Viewer), accept/decline on Projects page, optional Resend email
- **Download**: PDF, Word (DOCX), and LaTeX source export
- **PDF viewer**: Text selection, sync-to-editor (jump to line from PDF selection)

## 🤝 Contributing

We welcome contributions! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'feat: add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📝 License

This project is proprietary software. See [LICENSE](LICENSE) for details.

## 🙏 Acknowledgments

- [shadcn/ui](https://ui.shadcn.com/) for beautiful UI components
- [Monaco Editor](https://microsoft.github.io/monaco-editor/) for code editing
- [Yjs](https://docs.yjs.dev/) for real-time collaboration
- [Google Gemini](https://ai.google.dev/) for AI capabilities
- [Fastify](https://www.fastify.io/) for the fast backend framework

## 📧 Contact

For questions, issues, or contributions:
- **Issues**: [GitHub Issues](https://github.com/yourusername/paperstudio/issues)
- **Security**: See [SECURITY.md](SECURITY.md) for reporting security vulnerabilities

---

Made with ❤️ by the PaperStudio team

