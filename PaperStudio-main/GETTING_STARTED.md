# Getting Started with PaperStudio

This guide will help you set up and run PaperStudio locally for development.

## Prerequisites

Before you begin, ensure you have the following installed:

- **Node.js** 18+ ([Download](https://nodejs.org/))
- **npm** or **yarn** (comes with Node.js)
- **Docker** and **Docker Compose** ([Download](https://www.docker.com/))
- **Git** ([Download](https://git-scm.com/))
- **A Gemini API Key** ([Get one here](https://makersuite.google.com/app/apikey))
- **Supabase Account** ([Sign up here](https://supabase.com/)) - For database hosting
- **LaTeX Distribution** (optional, for local compilation):
  - **macOS**: [MacTeX](https://www.tug.org/mactex/) or `brew install --cask mactex-no-gui`
  - **Linux**: `sudo apt-get install texlive-latex-base texlive-latex-extra`
  - **Windows**: [MiKTeX](https://miktex.org/download)

## Quick Start

### 1. Clone the Repository

```bash
git clone https://github.com/yourusername/paperstudio.git
cd paperstudio
```

### 2. Install Dependencies

```bash
# Install all dependencies (frontend + backend)
npm run install:all
```

### 3. Start Infrastructure

Start PostgreSQL, Redis, and MinIO using Docker Compose:

```bash
docker-compose up -d
```

Wait about 30 seconds for services to initialize. Verify they're running:

```bash
docker-compose ps
```

You should see all services in "Up" state.

### 4. Configure Environment Variables

#### Backend Configuration

```bash
cd backend
cp .env.example .env
```

Edit `backend/.env` and configure the following essential variables:

```env
# Server
PORT=3000
NODE_ENV=development

# Gemini API (Required)
GEMINI_API_KEY=your_actual_gemini_api_key_here
GEMINI_API_BASE_URL=https://generativelanguage.googleapis.com/v1beta
GEMINI_CHAT_MODEL=gemini-2.5-flash

# Database (Supabase - Required)
DATABASE_URL=postgresql://postgres:[YOUR-PASSWORD]@db.[PROJECT-REF].supabase.co:5432/postgres
SUPABASE_URL=https://[PROJECT-REF].supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key_here

# MinIO/S3 Storage
MINIO_ENDPOINT=localhost
MINIO_PORT=9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin
MINIO_USE_SSL=false
MINIO_BUCKET_PROJECTS=paperstudio-projects
MINIO_BUCKET_PDFS=paperstudio-pdfs

# JWT Secret (Generate a secure random string)
JWT_SECRET=your_jwt_secret_here

# Rate Limiting
RATE_LIMIT_MAX=100
RATE_LIMIT_WINDOW=15m

# Compilation
COMPILE_TIMEOUT_MS=30000
MAX_FILE_SIZE_MB=10
```

**Important**: Replace placeholder values with your actual credentials. Never commit `.env` files to version control.

#### Frontend Configuration

```bash
cd ../frontend
cp .env.example .env
```

The frontend `.env` should work out of the box:

```env
VITE_API_URL=http://localhost:3000
VITE_WS_URL=ws://localhost:3000
```

### 5. Start Development Servers

From the root directory:

```bash
npm run dev
```

This starts both frontend and backend concurrently.

Alternatively, start them separately:

```bash
# Terminal 1: Backend
cd backend
npm run dev

# Terminal 2: Frontend
cd frontend
npm run dev
```

### 6. Access the Application

Open your browser and navigate to:

```
http://localhost:5173
```

You should see the PaperStudio landing page!

## Verify Everything Works

### Test 1: Generate a Paper

1. On the home page, type a research topic in the chat box
2. Click "Write Research Paper"
3. Fill in the form:
   - **Title**: "Machine Learning for Climate Prediction"
   - **Authors**: "John Doe, Jane Smith"
   - **Abstract bullets**: Add 2-3 bullet points
   - **Keywords**: "machine learning, climate, prediction"
4. Click "Generate Draft"
5. Wait for generation (10-30 seconds)
6. You should be redirected to the editor

### Test 2: View Projects

1. Click "All Projects" in the sidebar
2. You should see your generated project
3. Click on it to open in the editor

### Test 3: Compile to PDF

1. In the editor, click "Compile"
2. Wait for compilation (5-15 seconds)
3. The PDF should appear in the right preview pane

**Note**: PDF compilation requires `pdflatex` to be installed locally. The compilation service will use your system's LaTeX installation.

**Installation**:
- **macOS** (with Homebrew): `brew install --cask mactex-no-gui`
- **Ubuntu/Debian**: `sudo apt-get install texlive-latex-base texlive-latex-extra`
- **Windows**: Download and install [MiKTeX](https://miktex.org/download)

If you don't have LaTeX installed, compilation will fail with a "command not found" error. The editor will still work for editing LaTeX files.

### Test 4: AI Detector

1. Click "AI Detector" in the sidebar
2. Paste some text (at least 50 characters)
3. Click "Analyze Text"
4. You should see an AI probability score

## Development Workflow

### Project Structure

```
paperstudio/
├── frontend/          # React + Vite + shadcn/ui
│   ├── src/
│   │   ├── components/  # UI components
│   │   ├── pages/       # Page components
│   │   ├── lib/         # Utilities
│   │   └── main.tsx     # Entry point
│   └── package.json
├── backend/           # Fastify + Node.js
│   ├── src/
│   │   ├── routes/      # API endpoints
│   │   ├── services/    # Business logic
│   │   ├── database/    # Database setup
│   │   ├── websocket/   # Yjs collaboration
│   │   └── server.ts    # Entry point
│   └── package.json
├── docker-compose.yml   # Local infrastructure
└── README.md
```

### Making Changes

#### Frontend Changes

All frontend code is in `frontend/src/`. The dev server hot-reloads automatically.

**Example: Add a new feature tile**

Edit `frontend/src/pages/HomePage.tsx`:

```typescript
const features = [
  // ... existing features
  {
    name: 'Your New Feature',
    description: 'Description here',
    icon: YourIcon,
    color: 'text-blue-600'
  },
]
```

#### Backend Changes

All backend code is in `backend/src/`. The dev server restarts automatically on save.

**Example: Add a new API endpoint**

Create `backend/src/routes/your-route.ts`:

```typescript
import { FastifyInstance } from 'fastify'

export async function yourRoutes(fastify: FastifyInstance) {
  fastify.get('/your-endpoint', async (request, reply) => {
    return { message: 'Hello from your endpoint!' }
  })
}
```

Register it in `backend/src/server.ts`:

```typescript
import { yourRoutes } from './routes/your-route.js'
// ...
await fastify.register(yourRoutes, { prefix: '/api' })
```

### Database Migrations

To add a new table or column:

1. Edit `backend/src/database/setup.ts`
2. Add your schema changes
3. Restart the backend server

Example:

```typescript
await pool.query(`
  CREATE TABLE IF NOT EXISTS your_table (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    your_field TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
  )
`)
```

### Adding shadcn Components

To add new shadcn/ui components:

```bash
cd frontend
npx shadcn-ui@latest add [component-name]
```

Example:
```bash
npx shadcn-ui@latest add dropdown-menu
```

This adds the component to `frontend/src/components/ui/`.

## Troubleshooting

### Backend won't start

**Error**: `ECONNREFUSED` connecting to PostgreSQL/Redis

**Solution**: Ensure Docker services are running:
```bash
docker-compose ps
docker-compose up -d
```

### Gemini API errors

**Error**: `Invalid API key` or `403 Forbidden`

**Solution**: 
1. Check your API key in `backend/.env`
2. Verify the key is active in [Google AI Studio](https://makersuite.google.com/)
3. Ensure no extra spaces or quotes around the key

### Compilation fails

**Error**: `pdflatex: command not found`

**Solution**: Install LaTeX distribution (see Test 3 above)

### Port already in use

**Error**: `EADDRINUSE: address already in use`

**Solution**: 
```bash
# Find process using port 3000 (backend) or 5173 (frontend)
lsof -i :3000
lsof -i :5173

# Kill the process
kill -9 <PID>
```

Or change the port in `backend/.env` or `frontend/vite.config.ts`.

### MinIO connection issues

**Error**: Cannot upload files

**Solution**: Check MinIO is running and buckets exist:
```bash
docker-compose logs minio
```

Access MinIO console at `http://localhost:9001` (login: minioadmin/minioadmin) and verify buckets `paperstudio-projects` and `paperstudio-pdfs` exist.

## Next Steps

### Explore Features

- **Generate Papers**: Try different formats (IEEE, ACM, Springer - currently IEEE implemented)
- **Real-time Collaboration**: Open the same project in two browser windows
- **AI Detection**: Test the AI detector with various texts
- **File Upload**: Upload PDF sources for RAG (Phase 4)

### Customize

- **Styling**: Modify Tailwind classes or `frontend/src/index.css`
- **Prompts**: Edit `backend/src/services/gemini.ts` to customize generation
- **Templates**: Add new paper formats beyond IEEE
- **Features**: Implement paraphrasing, grammar checking, summarization

### Learn More

- [Fastify Documentation](https://www.fastify.io/)
- [React Documentation](https://react.dev/)
- [shadcn/ui Components](https://ui.shadcn.com/)
- [Monaco Editor](https://microsoft.github.io/monaco-editor/)
- [Yjs Documentation](https://docs.yjs.dev/)
- [Gemini API Documentation](https://ai.google.dev/docs)

## Production Deployment

When you're ready to deploy, see:
- **[DEPLOYMENT.md](DEPLOYMENT.md)** - Kubernetes deployment guide
- **[SECURITY.md](SECURITY.md)** - Security hardening checklist

## Getting Help

- **Issues**: Open an issue on GitHub
- **Discussions**: Join the community discussions
- **Documentation**: Check the wiki

## Contributing

We welcome contributions! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

---

Happy building! 🚀

