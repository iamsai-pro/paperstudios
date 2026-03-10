# PaperStudio Architecture

This document describes the technical architecture and design decisions for PaperStudio.

## System Overview

PaperStudio is a full-stack web application for AI-powered research paper generation and collaborative editing, built with a modern microservices-inspired architecture.

```
┌─────────────────────────────────────────────────────────────┐
│                         Frontend                             │
│  React + TypeScript + Vite + shadcn/ui + Monaco + PDF.js   │
│                     + Yjs (client)                          │
└──────────────────────┬──────────────────────────────────────┘
                       │ HTTP/WS
                       ▼
┌─────────────────────────────────────────────────────────────┐
│                    Backend API Server                        │
│            Fastify + TypeScript + Node.js                    │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  Routes: Generation, Projects, Compile, AI Detector  │  │
│  │  Services: Gemini, Storage, RAG, Audit              │  │
│  │  Middleware: Auth, Rate Limiting, Sanitization      │  │
│  └──────────────────────────────────────────────────────┘  │
└──────┬───────────┬───────────┬─────────────┬───────────────┘
       │           │           │             │
       ▼           ▼           ▼             ▼
   ┌────────┐  ┌──────┐   ┌────────┐   ┌──────────┐
   │Supabase│      │ MinIO  │   │  Gemini  │
   │Postgres│      │   S3   │   │   API    │
   └────────┘      └────────┘   └──────────┘
          │
          ▼
   ┌──────────────┐
   │Compile Runner│
   │  (pdflatex)  │
   └──────────────┘
```

## Components

### Frontend (React + Vite)

**Technology Stack**:
- **Framework**: React 18 with TypeScript
- **Build Tool**: Vite (fast HMR, optimized builds)
- **UI Library**: shadcn/ui (Radix primitives + Tailwind)
- **Editor**: Monaco Editor (VS Code engine)
- **PDF Rendering**: PDF.js
- **Collaboration**: Yjs + y-websocket
- **Routing**: React Router
- **HTTP Client**: Fetch API

**Key Pages**:
1. **HomePage** (`/`): Landing with chat interface and feature tiles
2. **ProjectsPage** (`/projects`): List of user's projects
3. **EditorPage** (`/editor/:projectId`): Three-pane editor (file tree, Monaco, PDF)
4. **AIDetectorPage** (`/ai-detector`): Text analysis tool

**State Management**:
- Local state with React hooks (useState, useEffect)
- Context API for global state (if needed)
- Yjs for collaborative document state

**Design System**:
- shadcn/ui provides consistent, accessible components
- Tailwind for utility-first styling
- CSS custom properties for theming
- Dark mode support (future)

### Backend (Fastify + Node.js)

**Technology Stack**:
- **Framework**: Fastify (fast, low-overhead)
- **Runtime**: Node.js 18+
- **Language**: TypeScript
- **Validation**: Zod schemas
- **Database Client**: pg (node-postgres)
- **Object Storage**: MinIO client
- **Compilation**: Inline LaTeX runner (pdflatex via child_process)
- **AI**: Google Generative AI SDK

**API Endpoints**:

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/generate-ieee` | Generate paper with Gemini |
| GET | `/api/projects` | List all projects |
| GET | `/api/projects/:id` | Get project details |
| DELETE | `/api/projects/:id` | Delete project |
| GET | `/api/projects/:id/files/:fileName` | Get file content |
| PUT | `/api/projects/:id/files/:fileName` | Update file content |
| POST | `/api/projects/:id/compile` | Trigger compilation |
| GET | `/api/projects/:id/compile-logs` | Get compile history |
| POST | `/api/ai-detector/analyze` | Analyze text for AI |
| POST | `/api/projects/:id/upload` | Upload source documents |
| GET | `/api/projects/:id/sources` | List uploaded sources |
| WS | `/ws/collab/:projectId` | Yjs collaboration |

**Service Layer**:
- **gemini.ts**: Gemini API calls, prompt engineering
- **storage.ts**: MinIO operations (save/get files, PDFs)
- **compile-queue.ts**: Inline LaTeX compilation service
- **rag.ts**: Retrieval-augmented generation
- **audit-log.ts**: Audit logging for compliance

**Middleware**:
- **CORS**: Allow cross-origin requests
- **Rate Limiting**: Prevent abuse
- **Multipart**: File uploads
- **WebSocket**: Real-time collaboration
- **Authentication**: JWT validation (implemented)

### Database (Supabase Postgres)

Supabase hosts a managed Postgres instance, so the schema remains standard SQL while Supabase handles auth, SSL, and backups.

**Schema**:

```sql
-- Projects
CREATE TABLE projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'
);

-- Files
CREATE TABLE project_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(project_id, file_name)
);

-- Provenance (AI generation metadata)
CREATE TABLE generation_provenance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  timestamp TIMESTAMP DEFAULT NOW(),
  model_version TEXT,
  prompt_summary TEXT,
  retrieval_context TEXT,
  source_documents TEXT[]
);

-- Compile Logs
CREATE TABLE compile_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  timestamp TIMESTAMP DEFAULT NOW(),
  success BOOLEAN,
  log_output TEXT,
  pdf_url TEXT
);

-- Audit Log
CREATE TABLE audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID,
  project_id UUID,
  action TEXT NOT NULL,
  details JSONB,
  ip_address TEXT,
  user_agent TEXT,
  timestamp TIMESTAMP DEFAULT NOW()
);
```

**Indexing**:
- Primary keys on all tables
- Foreign key indexes for joins
- Timestamp indexes for audit queries
- Unique constraints on (project_id, file_name)

### Object Storage (MinIO/S3)

**Buckets**:
1. **paperstudio-projects**: Project files (.tex, images, refs.bib)
2. **paperstudio-pdfs**: Generated PDFs (publicly readable)

**Key Structure**:
```
paperstudio-projects/
  <project-id>/
    main.tex
    figure1.png
    refs.bib
    sources/
      uploaded-paper.pdf

paperstudio-pdfs/
  <project-id>/
    <uuid>.pdf
```

**Access Control**:
- Projects bucket: Private, authenticated access only
- PDFs bucket: Public read, authenticated write

### Compilation Service

**Flow**:
```
User clicks Compile
  ↓
Backend fetches storage key (projectId, main.tex)
  ↓
Compile service creates temp directory
  ↓
Service fetches .tex from storage
  ↓
Service runs pdflatex locally (timeout-controlled)
  ↓
PDF output is uploaded to storage
  ↓
Result is logged to the database
  ↓
Response (success/log/pdfUrl) is returned to the client
```

**Notes**:
- Runs inline with the API request; Fastify waits for completion.
- `COMPILE_TIMEOUT_MS` caps runtime to avoid hanging requests.
- Future scaling path: move heavy workloads into a dedicated worker/queue if needed.

### Compile Worker (Docker + LaTeX)

**Dockerfile**:
```dockerfile
FROM texlive/texlive:latest
RUN useradd -m -u 1000 compiler
USER compiler
WORKDIR /work
```

**Security**:
- Non-root user (UID 1000)
- Read-only filesystem except `/work`
- No network access
- CPU limit: 2 cores
- Memory limit: 2GB
- Timeout: 30 seconds

**LaTeX Command**:
```bash
pdflatex -interaction=nonstopmode -no-shell-escape main.tex
```

**Flags**:
- `-interaction=nonstopmode`: Don't wait for user input
- `-no-shell-escape`: Disable \write18 shell commands

### Real-time Collaboration (Yjs)

**Architecture**:
```
Client 1                    Client 2
   │                           │
   │   Y.Text updates          │
   └──────────┬────────────────┘
              ▼
       y-websocket server
              │
       Broadcast to peers
              │
              ▼
        In-memory Y.Doc map
```

**Features**:
- CRDT-based conflict-free editing
- Presence awareness (cursors, selections)
- Undo/redo stack
- Offline editing with sync on reconnect

**Implementation**:
- WebSocket endpoint: `/ws/collab/:projectId`
- Y.Doc stored in memory (per project)
- Updates broadcast to all connected clients
- Persistence layer TBD (currently memory-only)

### AI Integration (Gemini)

**Prompt Engineering**:

```typescript
const prompt = `
Generate a complete IEEE conference paper in LaTeX format.

Requirements:
- Use \\documentclass[conference]{IEEEtran}
- Title: ${title}
- Authors: ${authors.join(', ')}
- Abstract: ${abstractBullets.join('; ')}
- Keywords: ${keywords.join(', ')}
- Sections: ${sections.join(', ')}

${retrievalContext ? `Ground content using: ${retrievalContext}` : ''}

Return ONLY LaTeX code, no explanations.
`
```

**Retrieval-Augmented Generation (RAG)**:
1. User uploads source PDFs
2. Extract text from PDFs
3. Store in database metadata
4. On generation, retrieve relevant passages
5. Inject into Gemini prompt
6. Model cites sources in output

**AI Detection**:
- Use Gemini to analyze text probability
- Return score 0-100%
- Provide verdict explanation
- Emphasize advisory nature (not definitive)

## Data Flow

### Paper Generation Flow

```
1. User fills form (title, authors, abstract, etc.)
   ↓
2. Frontend sends POST /api/generate-ieee
   ↓
3. Backend validates input with Zod
   ↓
4. Backend retrieves uploaded sources (if any)
   ↓
5. Backend builds Gemini prompt with RAG context
   ↓
6. Backend calls Gemini API
   ↓
7. Backend parses LaTeX from response
   ↓
8. Backend creates project in PostgreSQL
   ↓
9. Backend saves main.tex to MinIO
   ↓
10. Backend records provenance
   ↓
11. Backend returns projectId to frontend
   ↓
12. Frontend navigates to /editor/:projectId
```

### Compilation Flow

```
1. User clicks Compile in editor
   ↓
2. Frontend sends POST /api/projects/:id/compile
   ↓
3. Backend fetches main.tex storage key from DB
   ↓
4. Backend enqueues compile job in BullMQ
   ↓
5. Worker picks up job
   ↓
6. Worker creates temp directory
   ↓
7. Worker fetches main.tex from MinIO
   ↓
8. Worker runs pdflatex in Docker sandbox
   ↓
9. Worker reads PDF output
   ↓
10. Worker uploads PDF to MinIO
   ↓
11. Worker logs result to DB
   ↓
12. Worker returns result to backend
   ↓
13. Backend returns PDF URL to frontend
   ↓
14. Frontend displays PDF in preview pane
```

### Collaboration Flow

```
1. User A opens editor
   ↓
2. Frontend connects to WS /ws/collab/:projectId
   ↓
3. Backend sends initial Y.Doc state
   ↓
4. User A types in Monaco
   ↓
5. Monaco onChange → Y.Text.insert()
   ↓
6. Yjs generates update
   ↓
7. Y.Text update sent via WebSocket
   ↓
8. Backend broadcasts to other clients
   ↓
9. User B receives update
   ↓
10. User B's Monaco updates automatically
```

## Security Architecture

### Layers of Defense

1. **Network**: HTTPS/TLS, CORS, CSP headers
2. **Application**: Input validation, sanitization, rate limiting
3. **Authentication**: JWT tokens, session management
4. **Authorization**: Project ownership checks
5. **Data**: Encrypted storage, encrypted connections
6. **Compile Sandbox**: Docker isolation, resource limits, no network
7. **Audit**: Comprehensive logging, provenance tracking

### Threat Mitigation

| Threat | Mitigation |
|--------|------------|
| API key leak | Server-side only, never in client |
| LaTeX injection | Sanitize dangerous commands, -no-shell-escape |
| Resource exhaustion | CPU/memory limits, timeouts |
| Unauthorized access | JWT auth, ownership checks |
| Data leak | Encrypted connections, bucket policies |
| AI abuse | Rate limiting, usage quotas |
| XSS | React auto-escaping, CSP headers |
| CSRF | CORS, SameSite cookies |

## Scalability

### Horizontal Scaling

- **Frontend**: Static assets on CDN, multiple origin servers
- **Backend**: Multiple Fastify instances behind load balancer
- **Compilation**: Scale API instances; consider offloading to background workers when request latency becomes an issue
- **Database**: Read replicas, connection pooling
- **Storage**: Distributed object storage (S3)

### Performance Optimizations

- **Frontend**: Code splitting, lazy loading, bundle optimization
- **Backend**: Connection pooling, caching, async I/O
- **Database**: Indexes, query optimization, EXPLAIN ANALYZE
- **Storage**: CDN for PDFs, pre-signed URLs
- **Compilation**: Worker pool, job prioritization

## Monitoring & Observability

### Metrics

- **Application**: Request rate, latency, error rate
- **Business**: Generations per day, compile success rate
- **Infrastructure**: CPU, memory, disk, network
- **Compilation**: Duration, success rate, timeout count

### Logging

- **Structured Logs**: JSON format with context
- **Log Levels**: DEBUG, INFO, WARN, ERROR
- **Audit Logs**: All AI operations, file changes, compiles
- **Retention**: 90 days operational, indefinite audit

### Alerting

- **Critical**: API down, database unreachable
- **Warning**: High error rate, repeated compilation failures
- **Info**: Deployment complete, config change

## Future Enhancements

### Phase 5 (Planned)

- **Multi-format**: ACM, Springer, APA templates
- **Paraphrasing**: AI-powered rewriting
- **Grammar Check**: Integration with LanguageTool
- **Summarization**: Condense long papers
- **Paper Search**: Semantic search for related research
- **Citation Management**: BibTeX integration
- **Version Control**: Git-like history
- **Templates**: Custom paper templates
- **Export**: Word, Markdown, HTML formats

### Advanced Features

- **AI Training**: Fine-tuned models on academic corpus
- **Plagiarism Check**: Turnitin/iThenticate integration
- **Faculty Dashboard**: Review student AI usage
- **Submission Workflow**: Direct submit to conferences
- **Multi-language**: Support non-English papers
- **Voice Dictation**: Speech-to-text for drafting
- **Mobile App**: Native iOS/Android apps

## Technology Decisions

### Why React?

- Rich ecosystem, component-based architecture
- Excellent TypeScript support
- shadcn/ui provides production-ready components
- Large developer community

### Why Fastify?

- Fastest Node.js framework (benchmarked)
- First-class TypeScript support
- Plugin ecosystem
- Schema validation built-in

### Why Yjs?

- Best-in-class CRDT for text collaboration
- Framework agnostic
- Proven at scale (Notion, Figma, etc.)
- Offline-first architecture

### Why Supabase?

- Managed Postgres with automated backups and SSL
- Connection pooling + Row Level Security support
- JSONB for flexible metadata
- Built-in auth/storage options for future use

### Why MinIO?

- S3-compatible API
- Self-hosted option
- Easy local development
- Cost-effective

### Why Docker for Compilation?

- Strong isolation
- Resource limits
- Reproducible environments
- Easy to scale

## References

- [Fastify Documentation](https://www.fastify.io/)
- [React Documentation](https://react.dev/)
- [Yjs Documentation](https://docs.yjs.dev/)
- [Gemini API Documentation](https://ai.google.dev/)
- [IEEE LaTeX Template](https://www.ieee.org/conferences/publishing/templates.html)

