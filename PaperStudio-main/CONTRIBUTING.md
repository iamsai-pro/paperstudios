# Contributing to PaperStudio

Thank you for your interest in contributing to PaperStudio! This document provides guidelines and instructions for contributing to the project.

## 📋 Table of Contents

- [Code of Conduct](#code-of-conduct)
- [How to Contribute](#how-to-contribute)
- [Development Setup](#development-setup)
- [Code Style](#code-style)
- [Project Structure](#project-structure)
- [Testing](#testing)
- [Documentation](#documentation)

## 📜 Code of Conduct

Be respectful, inclusive, and professional. We're building this together. Our community is committed to providing a harassment-free experience for everyone.

## 🤝 How to Contribute

### Reporting Bugs

If you find a bug:

1. **Check existing issues**: Search [Issues](https://github.com/yourusername/paperstudio/issues) to see if it's already reported
2. **Create a new issue** with:
   - Clear, descriptive title
   - Steps to reproduce
   - Expected vs actual behavior
   - Screenshots or error messages if applicable
   - Your environment (OS, browser, Node version)
   - Minimal reproduction case if possible

### Suggesting Features

We welcome feature suggestions! Open an issue with:

- Clear description of the feature
- Use case / problem it solves
- Proposed implementation (if you have ideas)
- Examples from other tools (if applicable)
- Mockups or wireframes (if UI-related)

### Pull Requests

#### Before You Start

1. **Check existing issues**: See if someone's already working on it
2. **Discuss big changes**: Open an issue first for major features to get feedback
3. **Fork the repo**: Create your own fork to work in

#### Development Process

1. **Clone your fork**:
   ```bash
   git clone https://github.com/yourusername/paperstudio.git
   cd paperstudio
   git remote add upstream https://github.com/original/paperstudio.git
   ```

2. **Create a branch**:
   ```bash
   git checkout -b feature/your-feature-name
   # or
   git checkout -b fix/bug-description
   ```

3. **Set up development environment** (see [Development Setup](#development-setup))

4. **Make your changes**:
   - Follow existing code style
   - Write clear commit messages
   - Add tests if applicable
   - Update documentation

5. **Test your changes**:
   ```bash
   # Frontend
   cd frontend
   npm run build
   npm run lint

   # Backend
   cd backend
   npm run build
   ```

6. **Commit with conventional commits**:
   ```bash
   git commit -m "feat: add paraphrasing tool"
   git commit -m "fix: resolve PDF preview bug"
   git commit -m "docs: update README with deployment steps"
   git commit -m "refactor: improve error handling in compile service"
   ```

   **Commit prefixes**:
   - `feat`: New feature
   - `fix`: Bug fix
   - `docs`: Documentation changes
   - `style`: Code style changes (formatting, etc.)
   - `refactor`: Code refactoring
   - `test`: Adding or updating tests
   - `chore`: Maintenance tasks
   - `perf`: Performance improvements

7. **Push and create PR**:
   ```bash
   git push origin feature/your-feature-name
   ```
   
   Then open a pull request on GitHub.

#### PR Guidelines

- **Title**: Clear and descriptive (use conventional commit format)
- **Description**: 
  - Explain what and why
  - Include screenshots for UI changes
  - List any breaking changes
  - Reference related issues
- **Link issue**: "Closes #123" or "Fixes #123" if applicable
- **Tests**: Include tests or explain why not needed
- **Documentation**: Update relevant docs if necessary
- **Checklist**: Mark items as you complete them

## 💻 Development Setup

1. **Fork and clone the repository**
2. **Install dependencies**:
   ```bash
   npm run install:all
   ```

3. **Set up environment variables**:
   ```bash
   # Backend
   cp backend/.env.example backend/.env
   # Edit backend/.env with your API keys
   
   # Frontend
   cp frontend/.env.example frontend/.env
   ```

4. **Start infrastructure**:
   ```bash
   docker-compose up -d
   ```

5. **Run development servers**:
   ```bash
   npm run dev
   ```

See [GETTING_STARTED.md](GETTING_STARTED.md) for detailed setup instructions.

## 🎨 Code Style

### TypeScript

- Use TypeScript for all new code
- Enable strict mode
- Avoid `any`, use proper types
- Use interfaces for objects, types for unions
- Prefer `const` over `let`, avoid `var`

```typescript
// ✅ Good
interface Project {
  id: string
  title: string
  createdAt: Date
}

function getProject(id: string): Promise<Project> {
  // ...
}

// ❌ Avoid
const project: any = { ... }
function getProject(id) { ... }
```

### React

- Functional components with hooks
- Named exports for components
- Props interfaces at top of file
- Use TypeScript for props
- Prefer composition over inheritance

```typescript
// ✅ Good
interface HomePageProps {
  title: string
  onAction?: () => void
}

export default function HomePage({ title, onAction }: HomePageProps) {
  const [state, setState] = useState<string>('')
  // ...
}

// ❌ Avoid
export default function HomePage(props: any) { ... }
```

### Backend (Fastify)

- Use async/await, not callbacks
- Validate inputs with Zod schemas
- Use proper error handling
- Log important events

```typescript
// ✅ Good
import { z } from 'zod'

const CreateProjectSchema = z.object({
  title: z.string().min(1).max(200),
  authors: z.array(z.string()),
})

export async function projectRoutes(fastify: FastifyInstance) {
  fastify.post('/projects', async (request, reply) => {
    try {
      const data = CreateProjectSchema.parse(request.body)
      // ...
    } catch (error) {
      fastify.log.error(error)
      reply.status(400).send({ error: 'Invalid input' })
    }
  })
}
```

### Naming Conventions

- **Files**: 
  - PascalCase for components (`HomePage.tsx`)
  - camelCase for utilities (`utils.ts`)
  - kebab-case for routes (`paper-search.ts`)
- **Components**: PascalCase (`<Button />`)
- **Functions**: camelCase (`fetchProjects()`)
- **Constants**: UPPER_SNAKE_CASE (`MAX_FILE_SIZE`)
- **Types/Interfaces**: PascalCase (`ProjectMetadata`)
- **Variables**: camelCase (`projectId`, `userName`)

### Formatting

We use Prettier for code formatting. Generally:

- 2 spaces indentation
- Single quotes for strings
- Semicolons
- Trailing commas in multi-line objects/arrays
- Max line length: 100 characters

Run formatting:
```bash
# If configured
npm run format
```

## 📁 Project Structure

### Frontend

```
frontend/src/
├── components/
│   ├── ui/              # shadcn/ui components
│   ├── Sidebar.tsx      # Custom components
│   └── ThemeProvider.tsx
├── pages/               # Page components
│   ├── HomePage.tsx
│   ├── EditorPage.tsx
│   ├── ProjectsPage.tsx
│   └── ...
├── lib/                 # Utilities
│   └── utils.ts
└── index.css            # Global styles
```

### Backend

```
backend/src/
├── routes/              # API endpoints
│   ├── generation.ts
│   ├── projects.ts
│   ├── paper-search.ts
│   └── ...
├── services/            # Business logic
│   ├── gemini.ts
│   ├── storage.ts
│   ├── rag.ts
│   └── ...
├── database/            # Database setup/queries
│   └── setup.ts
├── middleware/          # Auth, validation
├── websocket/           # Real-time collaboration
└── server.ts            # Entry point
```

## 🚀 Adding Features

### Example: Add a New Paper Format

1. **Update generation service**:
   ```typescript
   // backend/src/services/gemini.ts
   export async function generateACMPaper(request: GenerationRequest) {
     const prompt = buildACMPrompt(request)
     const response = await gemini.generateContent(prompt)
     return extractLaTeX(response)
   }
   ```

2. **Add API endpoint**:
   ```typescript
   // backend/src/routes/generation.ts
   const GenerateACMSchema = z.object({
     title: z.string(),
     authors: z.array(z.string()),
     // ...
   })

   fastify.post('/generate-acm', async (request, reply) => {
     const data = GenerateACMSchema.parse(request.body)
     const result = await generateACMPaper(data)
     // Save to database
     return { success: true, projectId: result.id }
   })
   ```

3. **Update frontend**:
   ```typescript
   // frontend/src/pages/HomePage.tsx
   const handleGenerateACM = async () => {
     const response = await fetch('/api/generate-acm', {
       method: 'POST',
       body: JSON.stringify(formData),
     })
     // Handle response
   }
   ```

4. **Test thoroughly**:
   - Generate ACM paper
   - Verify LaTeX is correct
   - Compile to PDF
   - Check provenance is recorded

5. **Document**:
   - Update README.md
   - Add to ARCHITECTURE.md if significant
   - Update API documentation

### Example: Add a shadcn Component

```bash
cd frontend
npx shadcn-ui@latest add select
```

Then use it:
```typescript
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

<Select>
  <SelectTrigger>
    <SelectValue placeholder="Select format" />
  </SelectTrigger>
  <SelectContent>
    <SelectItem value="ieee">IEEE</SelectItem>
    <SelectItem value="acm">ACM</SelectItem>
  </SelectContent>
</Select>
```

## 🧪 Testing

### Manual Testing

Before submitting a PR, test:

1. **Happy path**: Feature works as expected
2. **Edge cases**: Empty inputs, large files, network failures
3. **Error handling**: Invalid inputs, API failures, timeout scenarios
4. **UI/UX**: Responsive design, accessibility, intuitive interactions
5. **Cross-browser**: Chrome, Firefox, Safari, Edge
6. **Real-time features**: Test collaboration with multiple users

### Testing Checklist

- [ ] Feature works in development environment
- [ ] No console errors or warnings
- [ ] Responsive on mobile/tablet/desktop
- [ ] Error messages are user-friendly
- [ ] Loading states are shown appropriately
- [ ] API endpoints return proper status codes
- [ ] Database operations are atomic
- [ ] File uploads/downloads work correctly

### Automated Testing

We plan to add:
- **Unit tests**: Jest/Vitest for utilities and services
- **Integration tests**: Supertest for API endpoints
- **E2E tests**: Playwright for critical user flows
- **Type checking**: TypeScript strict mode

### Running Tests

```bash
# When tests are set up
npm test              # Run all tests
npm run test:watch    # Watch mode
npm run test:coverage # Coverage report
```

## 📚 Documentation

Update documentation when you:

- Add a new feature
- Change an API endpoint
- Modify configuration
- Fix a significant bug
- Change architecture decisions

### Files to Update

- **README.md** - High-level overview, quick start
- **GETTING_STARTED.md** - Detailed setup instructions
- **ARCHITECTURE.md** - Technical details, design decisions
- **DEPLOYMENT.md** - Production deployment steps
- **SECURITY.md** - Security practices and policies
- **CONTRIBUTING.md** - This file (if process changes)

### Documentation Style

- Use clear, concise language
- Include code examples where helpful
- Add screenshots for UI changes
- Keep documentation up-to-date with code
- Use proper markdown formatting

## ❓ Questions?

- **Issues**: [GitHub Issues](https://github.com/yourusername/paperstudio/issues)
- **Discussions**: [GitHub Discussions](https://github.com/yourusername/paperstudio/discussions)
- **Security**: See [SECURITY.md](SECURITY.md) for reporting vulnerabilities

## 📄 License

By contributing, you agree that your contributions will be licensed under the same license as the project (see [LICENSE](LICENSE)).

## 🙏 Recognition

Contributors will be:
- Listed in project documentation (if desired)
- Credited in release notes
- Appreciated by the community!

---

Thank you for contributing to PaperStudio! 🎉

Your contributions help make academic paper writing more accessible and efficient for researchers worldwide.

