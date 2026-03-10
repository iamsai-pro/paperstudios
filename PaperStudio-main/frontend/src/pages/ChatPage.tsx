import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import Logo from '@/components/Logo.png'
import Logo2 from '@/components/Logo2.png'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/use-toast'
import { useTheme } from '@/components/ThemeProvider'
import { getAuthHeaders } from '@/lib/supabase'
import { apiFetch } from '@/lib/api'
import { getActiveGeminiApiKey } from '@/lib/geminiKey'
import { MessageSquare, Loader2, X, SkipForward, CheckCircle, Edit2, Save, PanelLeftClose, PanelLeftOpen, Upload, FileText, Bookmark, Plus } from 'lucide-react'
import AnimatedChatInput from '@/components/AnimatedChatInput'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Label } from '@/components/ui/label'

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
}

interface ChatSession {
  id: string
  title: string
  created_at: string
  updated_at: string
}

interface DraftVersion {
  id: string
  sourceIndex: number
  role: 'user' | 'assistant'
  content: string
  createdAt?: string
  sections: Record<string, string>
  score: number
}

type DraftSectionKey =
  | 'title'
  | 'abstract'
  | 'introduction'
  | 'relatedWork'
  | 'method'
  | 'implementation'
  | 'results'
  | 'conclusion'
  | 'futureWork'
  | 'references'

interface LaTeXStructure {
  sections: Array<{ level: number; title: string; lineNumber?: number }>
  hasAbstract: boolean
  hasTitle: boolean
  hasReferences: boolean
}

const DRAFT_SECTIONS = [
  { key: 'title' as DraftSectionKey, title: 'Title', desc: 'Name of your research.' },
  { key: 'abstract' as DraftSectionKey, title: 'Abstract', desc: 'A short summary of your entire paper.' },
  { key: 'introduction' as DraftSectionKey, title: 'Introduction', desc: 'Problem, importance, and project overview.' },
  { key: 'relatedWork' as DraftSectionKey, title: 'Related Work', desc: 'What others have done before you.' },
  { key: 'method' as DraftSectionKey, title: 'Method / Proposed System', desc: 'How you solved the problem (steps/model).' },
  { key: 'implementation' as DraftSectionKey, title: 'Implementation', desc: 'Tools, data, experiments.' },
  { key: 'results' as DraftSectionKey, title: 'Results', desc: 'Accuracy, outputs, graphs.' },
  { key: 'conclusion' as DraftSectionKey, title: 'Conclusion', desc: 'What you learned or achieved.' },
  { key: 'futureWork' as DraftSectionKey, title: 'Future Work', desc: 'What can be improved later.' },
  { key: 'references' as DraftSectionKey, title: 'References', desc: 'Papers/websites you used.' },
]

const PAPER_FORMATS = [
  { 
    value: 'ieee', 
    label: 'IEEE Conference', 
    description: 'Standard IEEE conference paper format',
    templatePath: 'IEEE Conference Template.sty'
  },
  { 
    value: 'acm', 
    label: 'ACM', 
    description: 'ACM SIG proceedings format',
    templatePath: 'acm.tex'
  },
  { 
    value: 'springer', 
    label: 'Springer LNCS', 
    description: 'Springer Lecture Notes in Computer Science',
    templatePath: 'springer.tex'
  },
  { 
    value: 'elsevier', 
    label: 'Elsevier', 
    description: 'Elsevier article format',
    templatePath: 'elsevier.tex'
  },
  { 
    value: 'apa', 
    label: 'APA', 
    description: 'American Psychological Association format',
    templatePath: 'apa.tex'
  },
  { 
    value: 'mla', 
    label: 'MLA', 
    description: 'Modern Language Association format',
    templatePath: 'mla.tex'
  },
]

const CHAT_LIST_LOCAL_KEY = 'paperstudio-chat-list'

export default function ChatPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [chatTitle, setChatTitle] = useState('New Chat')
  const [input, setInput] = useState('')
  const [isTyping, setIsTyping] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [displayedText, setDisplayedText] = useState('')
  const [placeholderText, setPlaceholderText] = useState('')
  // Saved chats: from API when logged in, or from localStorage as fallback
  const [chatSessions, setChatSessions] = useState<ChatSession[]>([])
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)
  const [sessionsLoading, setSessionsLoading] = useState(true)
  const [useLocalChatList, setUseLocalChatList] = useState(false) // true = fallback to localStorage
  const localChatsWithMessagesRef = useRef<Array<{ id: string; title: string; messages: ChatMessage[]; updated_at: string; created_at: string }>>([])

  const fullText = 'What are you working on ?'
  const fullPlaceholder = 'Ask Anything...'

  // Typing animation effect for heading
  useEffect(() => {
    if (messages.length > 0) return // Don't animate if there are messages
    
    setDisplayedText('')
    let currentIndex = 0

    const typingInterval = setInterval(() => {
      if (currentIndex < fullText.length) {
        setDisplayedText(fullText.substring(0, currentIndex + 1))
        currentIndex++
      } else {
        clearInterval(typingInterval)
      }
    }, 100) // Adjust speed here (lower = faster)

    return () => clearInterval(typingInterval)
  }, [messages.length, fullText.length])

  // Typing animation effect for placeholder
  useEffect(() => {
    if (messages.length > 0) return // Don't animate if there are messages
    
    setPlaceholderText('')
    let currentIndex = 0
    let typingInterval: NodeJS.Timeout | null = null

    // Start placeholder animation after heading animation completes
    const delay = fullText.length * 100 + 500 // Wait for heading + 500ms delay
    const timeout = setTimeout(() => {
      typingInterval = setInterval(() => {
        if (currentIndex < fullPlaceholder.length) {
          setPlaceholderText(fullPlaceholder.substring(0, currentIndex + 1))
          currentIndex++
        } else {
          if (typingInterval) {
            clearInterval(typingInterval)
            typingInterval = null
          }
        }
      }, 50) // Faster typing for placeholder
    }, delay)

    return () => {
      clearTimeout(timeout)
      if (typingInterval) {
        clearInterval(typingInterval)
      }
    }
  }, [messages.length, fullText.length, fullPlaceholder.length])

  // Load saved chat list: try API first, fall back to localStorage
  useEffect(() => {
    let cancelled = false
    setSessionsLoading(true)
    getAuthHeaders()
      .then((headers) => apiFetch('/api/chatbot/sessions', { headers }))
      .then((res) => {
        if (cancelled) return
        if (res.ok) return res.json()
        setUseLocalChatList(true)
        return null
      })
      .then((data: { sessions?: ChatSession[] } | null) => {
        if (cancelled) return
        if (data?.sessions && Array.isArray(data.sessions)) {
          setChatSessions(data.sessions)
          setUseLocalChatList(false)
        } else {
          try {
            const raw = localStorage.getItem(CHAT_LIST_LOCAL_KEY)
            const list = raw ? JSON.parse(raw) : []
            if (!Array.isArray(list)) {
              setChatSessions([])
              setUseLocalChatList(true)
              return
            }
            const withMessages = list.map((s: { id: string; title: string; messages?: Array<{ id: string; role: string; content: string; timestamp?: string }>; updated_at?: string; created_at?: string }) => ({
              id: s.id,
              title: s.title || 'Chat',
              created_at: s.created_at || new Date().toISOString(),
              updated_at: s.updated_at || new Date().toISOString(),
              messages: (s.messages || []).map((m) => ({
                id: m.id,
                role: m.role as 'user' | 'assistant',
                content: m.content,
                timestamp: m.timestamp ? new Date(m.timestamp) : new Date(),
              })),
            }))
            localChatsWithMessagesRef.current = withMessages
            setChatSessions(withMessages.map(({ id, title, created_at, updated_at }) => ({ id, title, created_at, updated_at })))
            setUseLocalChatList(true)
          } catch {
            setChatSessions([])
          }
        }
      })
      .catch(() => {
        if (cancelled) return
        try {
          const raw = localStorage.getItem(CHAT_LIST_LOCAL_KEY)
          const list = raw ? JSON.parse(raw) : []
          if (Array.isArray(list) && list.length > 0) {
            const withMessages = list.map((s: { id: string; title: string; messages?: Array<{ id: string; role: string; content: string; timestamp?: string }>; updated_at?: string; created_at?: string }) => ({
              id: s.id,
              title: s.title || 'Chat',
              created_at: s.created_at || new Date().toISOString(),
              updated_at: s.updated_at || new Date().toISOString(),
              messages: (s.messages || []).map((m) => ({
                id: m.id,
                role: m.role as 'user' | 'assistant',
                content: m.content,
                timestamp: m.timestamp ? new Date(m.timestamp) : new Date(),
              })),
            }))
            localChatsWithMessagesRef.current = withMessages
            setChatSessions(withMessages.map(({ id, title, created_at, updated_at }) => ({ id, title, created_at, updated_at })))
          } else {
            setChatSessions([])
          }
          setUseLocalChatList(true)
        } catch {
          setChatSessions([])
        }
      })
      .finally(() => {
        if (!cancelled) setSessionsLoading(false)
      })
    return () => { cancelled = true }
  }, [])

  // Persist current session to local list when messages or title change (local mode only)
  useEffect(() => {
    if (!activeSessionId || !useLocalChatList) return
    const now = new Date().toISOString()
    const rest = localChatsWithMessagesRef.current.filter((c) => c.id !== activeSessionId)
    const existing = localChatsWithMessagesRef.current.find((c) => c.id === activeSessionId)
    const created_at = existing?.created_at ?? now
    localChatsWithMessagesRef.current = [
      { id: activeSessionId, title: chatTitle, messages, updated_at: now, created_at },
      ...rest,
    ]
    setChatSessions((prev) => {
      const restS = prev.filter((s) => s.id !== activeSessionId)
      return [{ id: activeSessionId, title: chatTitle, created_at, updated_at: now }, ...restS]
    })
    try {
      const toStore = localChatsWithMessagesRef.current.map((s) => ({
        id: s.id,
        title: s.title,
        updated_at: s.updated_at,
        created_at: s.created_at,
        messages: s.messages.map((m) => ({ ...m, timestamp: m.timestamp.toISOString() })),
      }))
      localStorage.setItem(CHAT_LIST_LOCAL_KEY, JSON.stringify(toStore))
    } catch (e) {
      console.warn('Failed to persist chat list', e)
    }
  }, [activeSessionId, chatTitle, messages, useLocalChatList])

  // Update API session title when title changes (API mode only)
  useEffect(() => {
    if (!activeSessionId || useLocalChatList || !chatTitle) return
    const now = new Date().toISOString()
    getAuthHeaders()
      .then((headers) =>
        apiFetch(`/api/chatbot/sessions/${activeSessionId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({ title: chatTitle }),
        })
      )
      .then((res) => {
        if (res.ok) {
          setChatSessions((prev) =>
            prev.map((s) => (s.id === activeSessionId ? { ...s, title: chatTitle, updated_at: now } : s))
          )
        }
      })
      .catch((e) => console.warn('Failed to update session title', e))
  }, [activeSessionId, chatTitle, useLocalChatList])

  // selectedQuickAction: what is currently shown as a chip under the input
  // pendingQuickAction: what the user picked from "+" but not yet sent
  const [selectedQuickAction, setSelectedQuickAction] = useState<'draft' | 'upload' | null>(null)
  const [pendingQuickAction, setPendingQuickAction] = useState<'draft' | 'upload' | null>(null)
  const abortControllerRef = useRef<AbortController | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const { toast } = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const { theme } = useTheme()
  const [draftMode, setDraftMode] = useState(false)
  const draftModeFromState = useRef<boolean>(false)
  const [draftModeBySession, setDraftModeBySession] = useState<Record<string, boolean>>({})
  const DRAFT_MODE_BY_SESSION_KEY = 'paperstudio_draft_mode_by_session'
  const [draftStarted, setDraftStarted] = useState(false)
  const [showDraftHint, setShowDraftHint] = useState(false)
  const [selectedTemplate, setSelectedTemplate] = useState<string>('')
  const [uploadedTemplate, setUploadedTemplate] = useState<{ name: string; content: string; structure?: LaTeXStructure } | null>(null)
  const [isConvertingTemplate, setIsConvertingTemplate] = useState(false)
  const [convertPdfToLatex, setConvertPdfToLatex] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  
  // Watchlist state for Literature Review/References sections
  interface WatchlistPaper {
    id: string
    title: string
    authors: string[]
    journal: string
    year: number
    citations: number
    doi?: string
    abstract: string
    summary: string
  }
  const [watchlists, setWatchlists] = useState<Record<string, WatchlistPaper[]>>({})
  const [watchlistNames, setWatchlistNames] = useState<string[]>([])
  const [selectedWatchlistForSection, setSelectedWatchlistForSection] = useState<Record<string, string>>({}) // section key -> watchlist name
  
  // Extract content from LaTeX braces, handling nested braces
  const extractBracedContent = (text: string, startIndex: number): { content: string; endIndex: number } | null => {
    if (text[startIndex] !== '{') return null
    
    let depth = 0
    let i = startIndex
    let content = ''
    
    for (; i < text.length; i++) {
      const char = text[i]
      
      if (char === '\\') {
        // Skip escaped characters
        if (i + 1 < text.length) {
          content += char + text[i + 1]
          i++
        } else {
          content += char
        }
        continue
      }
      
      if (char === '{') {
        depth++
        if (depth > 1) {
          content += char
        }
      } else if (char === '}') {
        if (depth === 1) {
          return { content, endIndex: i }
        }
        depth--
        content += char
      } else {
        if (depth > 0) {
          content += char
        }
      }
    }
    
    return null
  }
  
  // Parse LaTeX structure from content - improved to catch ALL headings
  const parseLaTeXStructure = (latexContent: string): LaTeXStructure => {
    const sections: Array<{ level: number; title: string; lineNumber?: number }> = []
    let hasAbstract = false
    let hasTitle = false
    let hasReferences = false
    
    // Join lines to handle multi-line headings, but keep track of line numbers
    const fullText = latexContent
    const lines = latexContent.split('\n')
    
    // Build a map of character positions to line numbers
    const charToLine: number[] = []
    let charPos = 0
    for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
      for (let i = 0; i < lines[lineIdx].length + 1; i++) { // +1 for newline
        charToLine[charPos++] = lineIdx + 1
      }
    }
    
    // Pattern to match all sectioning commands
    // Matches: \part, \chapter, \section, \subsection, \subsubsection, \paragraph, \subparagraph
    // With optional * (unnumbered) and optional [Short] argument
    const sectionPattern = /\\(part|chapter|section|subsection|subsubsection|paragraph|subparagraph)\s*\*?\s*(?:\[[^\]]*\])?\s*\{/g
    
    let match: RegExpExecArray | null
    while ((match = sectionPattern.exec(fullText)) !== null) {
      const command = match[1]
      const startPos = match.index + match[0].length - 1 // Position of opening brace
      
      // Extract the content from braces
      const braced = extractBracedContent(fullText, startPos)
      if (!braced) continue
      
      let title = braced.content.trim()
      
      // Clean up title - remove LaTeX formatting commands and nested structures
      title = title
        // Remove formatting commands with braces
        .replace(/\\textbf\{([^}]+)\}/g, '$1')
        .replace(/\\textit\{([^}]+)\}/g, '$1')
        .replace(/\\emph\{([^}]+)\}/g, '$1')
        .replace(/\\text\{([^}]+)\}/g, '$1')
        .replace(/\\texttt\{([^}]+)\}/g, '$1')
        .replace(/\\textsc\{([^}]+)\}/g, '$1')
        .replace(/\\textsf\{([^}]+)\}/g, '$1')
        .replace(/\\textrm\{([^}]+)\}/g, '$1')
        .replace(/\\textmd\{([^}]+)\}/g, '$1')
        .replace(/\\underline\{([^}]+)\}/g, '$1')
        // Remove formatting commands without braces (simple)
        .replace(/\\textbf\s*([^{}\s]+)/g, '$1')
        .replace(/\\textit\s*([^{}\s]+)/g, '$1')
        .replace(/\\emph\s*([^{}\s]+)/g, '$1')
        // Remove other LaTeX commands
        .replace(/\\[a-zA-Z]+\*/g, '') // Remove starred commands
        .replace(/\\[a-zA-Z]+/g, '') // Remove remaining LaTeX commands
        // Remove remaining braces and special characters
        .replace(/\{([^}]*)\}/g, '$1') // Remove any remaining braces
        .replace(/\[([^\]]*)\]/g, '') // Remove square brackets
        // Normalize whitespace
        .replace(/\s+/g, ' ')
        .trim()
      
      // Only add if title is not empty after cleaning
      if (!title) continue
      
      // Determine level based on command
      let level = 1
      if (command === 'part') {
        level = 0
      } else if (command === 'chapter') {
        level = 0
      } else if (command === 'section') {
        level = 1
      } else if (command === 'subsection') {
        level = 2
      } else if (command === 'subsubsection') {
        level = 3
      } else if (command === 'paragraph') {
        level = 4
      } else if (command === 'subparagraph') {
        level = 5
      }
      
      // Get line number
      const lineNumber = charToLine[match.index] || 1
      
      sections.push({
        level,
        title,
        lineNumber,
      })
    }
    
    // Check for title, abstract, and references (case-insensitive, handle whitespace)
    const titlePattern = /\\title\s*\{/i
    const maketitlePattern = /\\maketitle/i
    if (titlePattern.test(fullText) || maketitlePattern.test(fullText)) {
      hasTitle = true
    }
    
    const abstractPattern = /\\begin\s*\{\s*abstract\s*\}/i
    const abstractCmdPattern = /\\abstract\s*\{/i
    if (abstractPattern.test(fullText) || abstractCmdPattern.test(fullText)) {
      hasAbstract = true
    }
    
    const referencesPattern = /\\begin\s*\{\s*references\s*\}/i
    const bibliographyPattern = /\\bibliography/i
    const thebibliographyPattern = /\\begin\s*\{\s*thebibliography\s*\}/i
    if (referencesPattern.test(fullText) || 
        bibliographyPattern.test(fullText) ||
        thebibliographyPattern.test(fullText)) {
      hasReferences = true
    }
    
    return {
      sections,
      hasAbstract,
      hasTitle,
      hasReferences,
    }
  }
  const [completedSections, setCompletedSections] = useState<Record<DraftSectionKey, boolean>>({
    title: false,
    abstract: false,
    introduction: false,
    relatedWork: false,
    method: false,
    implementation: false,
    results: false,
    conclusion: false,
    futureWork: false,
    references: false,
  })
  const [skippedSections, setSkippedSections] = useState<Record<DraftSectionKey, boolean>>({
    title: false,
    abstract: false,
    introduction: false,
    relatedWork: false,
    method: false,
    implementation: false,
    results: false,
    conclusion: false,
    futureWork: false,
    references: false,
  })
  const [showReviewModal, setShowReviewModal] = useState(false)
  const [selectedFormat, setSelectedFormat] = useState<string>('')
  const [sectionData, setSectionData] = useState<Record<DraftSectionKey, string>>({
    title: '',
    abstract: '',
    introduction: '',
    relatedWork: '',
    method: '',
    implementation: '',
    results: '',
    conclusion: '',
    futureWork: '',
    references: '',
  })
  const [editingSection, setEditingSection] = useState<DraftSectionKey | null>(null)
  const [editValues, setEditValues] = useState<Record<DraftSectionKey, string>>({
    title: '',
    abstract: '',
    introduction: '',
    relatedWork: '',
    method: '',
    implementation: '',
    results: '',
    conclusion: '',
    futureWork: '',
    references: '',
  })
  const [isGenerating, setIsGenerating] = useState(false)
  const [generationStep, setGenerationStep] = useState<'idle' | 'humanizing' | 'creating'>('idle')
  const [draftVersions, setDraftVersions] = useState<DraftVersion[]>([])
  const [recommendedVersionId, setRecommendedVersionId] = useState<string | null>(null)
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null)
  const [isLoadingDraftVersions, setIsLoadingDraftVersions] = useState(false)
  const [draftVersionError, setDraftVersionError] = useState<string | null>(null)
  const [showVersionSelector, setShowVersionSelector] = useState(false)

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isTyping])

  // Load recommended draft version(s) when opening the review modal in draft mode
  useEffect(() => {
    const shouldLoadVersions =
      showReviewModal &&
      draftMode &&
      messages.some((m) => m.role === 'assistant')

    // Don't re-fetch if we already have versions and no error
    if (!shouldLoadVersions || draftVersions.length > 0 && !draftVersionError) {
      return
    }

    let cancelled = false

    const loadDraftVersions = async () => {
      try {
        setIsLoadingDraftVersions(true)
        setDraftVersionError(null)

        const conversationHistory = messages.map((m) => ({
          role: m.role,
          content: m.content,
          timestamp: m.timestamp.toISOString(),
        }))

        const userGeminiApiKey = getActiveGeminiApiKey()
        if (!userGeminiApiKey) {
          console.warn('No per-user Gemini API key found. Draft review from chat requires a user key.')
          toast({
            title: 'Add your Gemini API key',
            description: 'Go to Settings → API settings and save a Gemini API key before analyzing drafts.',
            variant: 'destructive',
          })
          setIsLoadingDraftVersions(false)
          return
        }

        const response = await apiFetch('/api/drafts/review-from-chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ conversationHistory, userGeminiApiKey }),
        })

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}))
          throw new Error(
            errorData.message ||
              `Failed to analyze chat history: ${response.status} ${response.statusText}`,
          )
        }

        const data = await response.json()

        if (!data.success) {
          throw new Error(
            data.message || 'Failed to analyze chat history for draft versions.',
          )
        }

        if (cancelled) return

        const versions: DraftVersion[] = data.versions || []
        setDraftVersions(versions)

        if (data.bestVersion) {
          setRecommendedVersionId(data.bestVersion.id)
          setSelectedVersionId((prev) => prev || data.bestVersion.id)

          const best = data.bestVersion as DraftVersion
          if (best.sections && Object.keys(best.sections).length > 0) {
            setSectionData((prev) => {
              const updated: Record<DraftSectionKey, string> = { ...prev }
              Object.entries(best.sections).forEach(([key, value]) => {
                const k = key as DraftSectionKey
                if (k in updated && typeof value === 'string' && value.trim().length > 0) {
                  updated[k] = value
                }
              })
              return updated
            })

            // Automatically mark sections with extracted content as completed
            setCompletedSections((prevCompleted) => {
              const updatedCompleted: Record<DraftSectionKey, boolean> = { ...prevCompleted }
              Object.entries(best.sections).forEach(([rawKey, value]) => {
                const k = rawKey as DraftSectionKey
                if (
                  k in updatedCompleted &&
                  typeof value === 'string' &&
                  value.trim().length > 0
                ) {
                  updatedCompleted[k] = true
                }
              })
              return updatedCompleted
            })
          }
        } else {
          setRecommendedVersionId(null)
        }
      } catch (error: any) {
        if (cancelled) return
        console.error('Failed to load draft versions from chat history:', error)
        setDraftVersionError(
          error.message ||
            'Could not analyze chat history for draft versions. You can still proceed with manual sections.',
        )
      } finally {
        if (!cancelled) {
          setIsLoadingDraftVersions(false)
        }
      }
    }

    void loadDraftVersions()

    return () => {
      cancelled = true
    }
  }, [showReviewModal, draftMode, messages])

  // Extract content from messages for completed sections
  useEffect(() => {
    if (messages.length === 0) return
    
    // Extract content for completed sections
    DRAFT_SECTIONS.forEach((section) => {
      if (completedSections[section.key] && !sectionData[section.key]) {
        // Find relevant messages for this section
        const sectionKeywords: Record<string, string[]> = {
          title: ['title', 'research paper title', 'paper title'],
          abstract: ['abstract', 'summary', 'overview'],
          introduction: ['introduction', 'problem', 'overview', 'background'],
          relatedWork: ['related work', 'literature', 'previous work', 'existing research'],
          method: ['method', 'methodology', 'approach', 'proposed system', 'algorithm'],
          implementation: ['implementation', 'tools', 'experiments', 'data', 'dataset'],
          results: ['results', 'findings', 'accuracy', 'output', 'performance'],
          conclusion: ['conclusion', 'summary', 'learned', 'achieved'],
          futureWork: ['future work', 'future', 'improvements', 'enhancements', 'limitations'],
          references: ['references', 'citations', 'papers', 'bibliography', 'cite'],
        }
        
        const keywords = sectionKeywords[section.key] || []
        const relevantMessages = messages.filter(m => 
          keywords.some(kw => m.content.toLowerCase().includes(kw))
        )
        
        if (relevantMessages.length > 0) {
          const extractedContent = relevantMessages
            .map(m => `${m.role === 'user' ? 'You' : 'Assistant'}: ${m.content}`)
            .join('\n\n')
            .substring(0, 1000)
          
          setSectionData(prev => ({
            ...prev,
            [section.key]: extractedContent
          }))
        }
      }
    })
  }, [messages, completedSections])

  const sendMessage = useCallback(async (overrideMessage?: string) => {
    const trimmedOverride = overrideMessage?.trim()
    const text = trimmedOverride ?? input.trim()
    if (!text || isTyping) return

    // Capture the selected quick action before resetting
    const currentQuickAction = selectedQuickAction || pendingQuickAction
    const willEnableDraftForThisMessage = currentQuickAction === 'draft' || draftMode

    const userMessage: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: text, // Store original text in message history
      timestamp: new Date(),
    }

    const baseConversationHistory = [...messages, userMessage].map(msg => ({
      role: msg.role,
      content: msg.content,
    }))
    const conversationHistory =
      currentQuickAction === 'draft'
        ? [
            ...baseConversationHistory,
            {
              role: 'user',
              // Hidden context just for the AI, not shown in chat UI
              content:
                'Context: The user is writing or refining a draft research paper in PaperStudio. Focus your responses on helping with academic writing, structure, clarity, and relevant research support.',
            },
          ]
        : baseConversationHistory

    // If we already have an active session, remember that this session uses draft mode
    if (willEnableDraftForThisMessage && activeSessionId) {
      setDraftModeBySession((prev) => ({ ...prev, [activeSessionId]: true }))
    }

    // If local mode and no session yet, create one so this chat appears in sidebar and is persisted
    if (useLocalChatList && activeSessionId === null) {
      const newId = `local-${Date.now()}`
      const now = new Date().toISOString()
      const newItem = { id: newId, title: 'New Chat', messages: [...messages, userMessage], updated_at: now, created_at: now }
      localChatsWithMessagesRef.current = [newItem, ...localChatsWithMessagesRef.current]
      setChatSessions((prev) => [{ id: newId, title: 'New Chat', created_at: now, updated_at: now }, ...prev])
      setActiveSessionId(newId)
      if (willEnableDraftForThisMessage) {
        setDraftModeBySession((prev) => ({ ...prev, [newId]: true }))
      }
    }

    setMessages(prev => [...prev, userMessage])

    // Set chat title from message content (summary) so sidebar shows it immediately
    setChatTitle((currentTitle) => {
      if (currentTitle !== 'New Chat') return currentTitle
      const content = text.trim()
      if (!content) return currentTitle
      const firstLine = content.split(/\r?\n/)[0].trim()
      const summary = firstLine || content
      const maxLen = 56
      return summary.length > maxLen ? summary.slice(0, maxLen) + '...' : summary
    })

    // When draft is enabled for this message, show the draft sidebar/status
    // after the user has actually sent the first message.
    if (willEnableDraftForThisMessage && !draftStarted) {
      if (!draftMode && currentQuickAction === 'draft') {
        setDraftMode(true)
      }
      setDraftStarted(true)
      setShowDraftHint(true)
    }
    
    // Clear the selected quick action and chip after capturing it
    // This resets the chip while keeping sidebar state unchanged
    if (currentQuickAction) {
      setSelectedQuickAction(null)
      setPendingQuickAction(null)
    }
    
    if (!trimmedOverride) {
      setInput('')
    }
    setIsTyping(true)

    try {
      // If using API and no session yet, create one so this chat is stored and appears in sidebar
      let sessionIdToUse: string | null = activeSessionId
      if (!useLocalChatList && activeSessionId === null) {
        const headers = await getAuthHeaders()
        const createRes = await apiFetch('/api/chatbot/sessions', { method: 'POST', headers })
        if (createRes.ok) {
          const createData = await createRes.json()
          sessionIdToUse = createData.id
          setChatSessions((prev) => [{ id: createData.id, title: 'New Chat', created_at: createData.created_at, updated_at: createData.updated_at }, ...prev])
          setActiveSessionId(createData.id)
          if (willEnableDraftForThisMessage) {
            setDraftModeBySession((prev) => ({ ...prev, [createData.id]: true }))
          }
        }
      }

      // Create abort controller so we can support "Stop" while generating
      const controller = new AbortController()
      abortControllerRef.current = controller

      const chatHeaders = { 'Content-Type': 'application/json', ...(await getAuthHeaders()) }
      const userGeminiApiKey = getActiveGeminiApiKey() || undefined

      if (!userGeminiApiKey) {
        console.warn('No per-user Gemini API key found. Chat requires a user key in Settings → API settings.')
        toast({
          title: 'Add your Gemini API key',
          description: 'Go to Settings → API settings and save a Gemini API key before using chat.',
          variant: 'destructive',
        })
        return
      }

      const response = await apiFetch('/api/chatbot/chat', {
        method: 'POST',
        headers: chatHeaders,
        body: JSON.stringify({
          message: text,
          conversationHistory,
          ...(sessionIdToUse && { sessionId: sessionIdToUse }),
          apiPreference: 'user_only',
          userGeminiApiKey,
        }),
        signal: controller.signal,
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.message || `Server error: ${response.status} ${response.statusText}`)
      }

      const data = await response.json()

      if (data.success) {
        const aiMessage: ChatMessage = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: data.response,
          timestamp: new Date(),
        }
        setMessages(prev => [...prev, aiMessage])

        // Update chat title once we have enough context:
        // Use the first non-trivial user message as a short title.
        setChatTitle((currentTitle) => {
          if (currentTitle !== 'New Chat') return currentTitle
          const meaningfulUserMessage =
            conversationHistory
              .filter((m) => m.role === 'user')
              .map((m) => m.content.trim())
              .find((c) => c.length > 10) || text

          if (!meaningfulUserMessage || meaningfulUserMessage.length <= 3) {
            return currentTitle
          }

          const trimmed =
            meaningfulUserMessage.length > 60
              ? meaningfulUserMessage.slice(0, 57) + '...'
              : meaningfulUserMessage

          return trimmed
        })

        // Very simple heuristic: if user explicitly mentions "title" in a reasonably long message, mark Title as done
        const lowerText = text.toLowerCase()
        if (lowerText.includes('title') && text.length > 15) {
          setCompletedSections((prev) => ({
            ...prev,
            title: true,
          }))
          // Extract title content
          setSectionData(prev => ({
            ...prev,
            title: prev.title || text
          }))
        }
      } else {
        throw new Error(data.message || 'Failed to get response')
      }
    } catch (error: any) {
      if (error.name === 'AbortError') {
        // User pressed stop; just exit quietly
        return
      }
      console.error('Chat error:', error)
      const errorMsg = error.message || "Could not get AI response. Please try again."

      toast({
        title: "Chat error",
        description: errorMsg,
        variant: "destructive",
      })

      const errorChatMessage: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: "I apologize, but I'm having trouble processing your request right now. Please try again in a moment.",
        timestamp: new Date(),
      }
      setMessages(prev => [...prev, errorChatMessage])
    } finally {
      if (abortControllerRef.current) {
        abortControllerRef.current = null
      }
      setIsTyping(false)
    }
  }, [input, isTyping, messages, toast, selectedQuickAction, pendingQuickAction, draftMode, draftStarted, activeSessionId, useLocalChatList])

  const handleSend = () => {
    // Send the message - the selected quick action will be passed as context
    // and then cleared after sending, while sidebar state remains unchanged
    void sendMessage()
  }

  const handleStop = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
    setIsTyping(false)
  }

  const initialMessageHandled = useRef(false)

  // Load per-session draft mode preferences from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem(DRAFT_MODE_BY_SESSION_KEY)
      if (stored) {
        const parsed = JSON.parse(stored)
        if (parsed && typeof parsed === 'object') {
          setDraftModeBySession(parsed)
        }
      }
    } catch (e) {
      console.warn('Failed to load draft mode by session', e)
    }
  }, [])

  // Persist per-session draft mode preferences
  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_MODE_BY_SESSION_KEY, JSON.stringify(draftModeBySession))
    } catch (e) {
      console.warn('Failed to persist draft mode by session', e)
    }
  }, [draftModeBySession])

  // Restore draft mode from navigation state (takes precedence)
  useEffect(() => {
    const state = location.state as { initialMessage?: string; draftMode?: boolean; topic?: string } | null
    const initialMessage = state?.initialMessage?.trim()
    const isDraft = !!state?.draftMode

    // Set draft mode from navigation state if provided
    // Only set if we haven't already processed it from state AND draft mode is not already enabled
    if (isDraft && !draftModeFromState.current && !draftMode) {
      setDraftMode(true)
      draftModeFromState.current = true
      setDraftStarted(false)
      setShowDraftHint(true)
      setPendingQuickAction('draft')
    }

    // Send initial message if provided
    if (initialMessage && !initialMessageHandled.current) {
      initialMessageHandled.current = true
      // Clear state AFTER draft mode is set, but preserve draftMode in local state
      navigate(location.pathname, { replace: true, state: {} })
      // Send message after navigation state is cleared
      void sendMessage(initialMessage)
    }
  }, [location.state, navigate, sendMessage, draftMode])

  // Load watchlists from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem('paperWatchlists')
      if (stored) {
        const parsed = JSON.parse(stored)
        if (parsed.papers) {
          setWatchlists(parsed.papers)
          setWatchlistNames(parsed.names || [])
        }
      }
    } catch (error) {
      console.error('Error loading watchlists:', error)
    }
  }, [])

  // Check if a section needs watchlist (Literature Review, Related Work, References)
  const needsWatchlist = (sectionKey: DraftSectionKey): boolean => {
    const watchlistSections: DraftSectionKey[] = ['relatedWork', 'references']
    return watchlistSections.includes(sectionKey)
  }

  // Check if template has Literature Review or similar section
  const hasLiteratureSection = (): boolean => {
    if (!uploadedTemplate?.structure) return false
    const sections = uploadedTemplate.structure.sections.map(s => s.title.toLowerCase())
    return sections.some(title => 
      title.includes('literature') || 
      title.includes('related work') || 
      title.includes('previous work') ||
      title.includes('existing work')
    )
  }

  const resetChat = async () => {
    // Persist current chat before starting new one (so it stays in sidebar with history)
    if (messages.length > 0) {
      if (useLocalChatList) {
        const idToSave = activeSessionId ?? `local-${Date.now()}`
        const now = new Date().toISOString()
        const item = { id: idToSave, title: chatTitle || 'New Chat', messages: [...messages], updated_at: now, created_at: activeSessionId ? (chatSessions.find(s => s.id === activeSessionId)?.created_at ?? now) : now }
        const existing = localChatsWithMessagesRef.current.filter((c) => c.id !== idToSave)
        localChatsWithMessagesRef.current = [item, ...existing]
        setChatSessions((prev) => {
          const rest = prev.filter((s) => s.id !== idToSave)
          return [{ id: item.id, title: item.title, created_at: item.created_at, updated_at: item.updated_at }, ...rest]
        })
        try {
          const toStore = localChatsWithMessagesRef.current.map((s) => ({
            id: s.id,
            title: s.title,
            updated_at: s.updated_at,
            created_at: s.created_at,
            messages: s.messages.map((m) => ({ ...m, timestamp: m.timestamp.toISOString() })),
          }))
          localStorage.setItem(CHAT_LIST_LOCAL_KEY, JSON.stringify(toStore))
        } catch (e) {
          console.warn('Failed to save chat to localStorage', e)
        }
      } else if (activeSessionId) {
        // API: title is updated via PATCH when setChatTitle runs; messages already saved via /chat with sessionId
        try {
          const headers = await getAuthHeaders()
          await apiFetch(`/api/chatbot/sessions/${activeSessionId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', ...headers },
            body: JSON.stringify({ title: chatTitle || 'New Chat' }),
          })
        } catch (e) {
          console.warn('Failed to update session title', e)
        }
      }
    }

    // Create new empty session and add to top of sidebar
    if (useLocalChatList) {
      const newId = `local-${Date.now()}`
      const now = new Date().toISOString()
      const newItem = { id: newId, title: 'New Chat', messages: [], updated_at: now, created_at: now }
      localChatsWithMessagesRef.current = [newItem, ...localChatsWithMessagesRef.current]
      setChatSessions((prev) => [{ id: newId, title: 'New Chat', created_at: now, updated_at: now }, ...prev])
      setActiveSessionId(newId)
      try {
        const toStore = localChatsWithMessagesRef.current.map((s) => ({
          id: s.id,
          title: s.title,
          updated_at: s.updated_at,
          created_at: s.created_at,
          messages: s.messages.map((m) => ({ ...m, timestamp: m.timestamp.toISOString() })),
        }))
        localStorage.setItem(CHAT_LIST_LOCAL_KEY, JSON.stringify(toStore))
      } catch (e) {
        console.warn('Failed to save chat list to localStorage', e)
      }
    } else {
      try {
        const headers = await getAuthHeaders()
        const res = await apiFetch('/api/chatbot/sessions', { method: 'POST', headers })
        if (res.ok) {
          const data = await res.json()
          const newSession = { id: data.id, title: data.title || 'New Chat', created_at: data.created_at, updated_at: data.updated_at }
          setChatSessions((prev) => [newSession, ...prev])
          setActiveSessionId(data.id)
        } else {
          return // Don't clear current chat if creation failed
        }
      } catch (e) {
        console.warn('Failed to create session', e)
        toast({ title: 'Could not create new chat', description: (e as Error).message, variant: 'destructive' })
        return
      }
    }

    setMessages([])
    setChatTitle('New Chat')
    setInput('')
    setIsTyping(false)
    setSelectedQuickAction(null)
    setPendingQuickAction(null)
    // New chat starts with draft mode disabled by default
    setDraftMode(false)
    draftModeFromState.current = false
    setDraftStarted(false)
    setShowDraftHint(false)
    setCompletedSections({
      title: false,
      abstract: false,
      introduction: false,
      relatedWork: false,
      method: false,
      implementation: false,
      results: false,
      conclusion: false,
      futureWork: false,
      references: false,
    })
    setSkippedSections({
      title: false,
      abstract: false,
      introduction: false,
      relatedWork: false,
      method: false,
      implementation: false,
      results: false,
      conclusion: false,
      futureWork: false,
      references: false,
    })
    setShowReviewModal(false)
    setSelectedFormat('')
    setSelectedTemplate('')
    setUploadedTemplate(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
    setSelectedWatchlistForSection({})
    setSectionData({
      title: '',
      abstract: '',
      introduction: '',
      relatedWork: '',
      method: '',
      implementation: '',
      results: '',
      conclusion: '',
      futureWork: '',
      references: '',
    })
    setEditingSection(null)
    setEditValues({
      title: '',
      abstract: '',
      introduction: '',
      relatedWork: '',
      method: '',
      implementation: '',
      results: '',
      conclusion: '',
      futureWork: '',
      references: '',
    })
    setIsGenerating(false)
    setDraftVersions([])
    setRecommendedVersionId(null)
    setSelectedVersionId(null)
    setIsLoadingDraftVersions(false)
    setDraftVersionError(null)
    setShowVersionSelector(false)
    // Abort any ongoing requests
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
      abortControllerRef.current = null
    }
  }

  const loadSession = useCallback(async (sessionId: string) => {
    if (sessionId === activeSessionId) return
    if (useLocalChatList) {
      const found = localChatsWithMessagesRef.current.find((c) => c.id === sessionId)
      if (found) {
        setMessages(found.messages)
        setChatTitle(found.title)
        setActiveSessionId(sessionId)
        const enabled = !!draftModeBySession[sessionId]
        setDraftMode(enabled)
        setDraftStarted(false)
        setShowDraftHint(enabled)
      }
      return
    }
    try {
      const headers = await getAuthHeaders()
      const res = await apiFetch(`/api/chatbot/sessions/${sessionId}`, { headers })
      if (!res.ok) throw new Error('Failed to load chat')
      const data = await res.json()
      const msgs: ChatMessage[] = (data.messages || []).map((m: { id: string; role: string; content: string; created_at: string }, i: number) => ({
        id: m.id || `msg-${i}`,
        role: m.role as 'user' | 'assistant',
        content: m.content,
        timestamp: new Date(m.created_at || Date.now()),
      }))
      setMessages(msgs)
      setChatTitle(data.title || 'Chat')
      setActiveSessionId(sessionId)
      const enabled = !!draftModeBySession[sessionId]
      setDraftMode(enabled)
      setDraftStarted(false)
      setShowDraftHint(enabled)
    } catch (e) {
      console.error('Load session error:', e)
      toast({ title: 'Could not load chat', description: (e as Error).message, variant: 'destructive' })
    }
  }, [activeSessionId, useLocalChatList, toast, draftModeBySession])

  const handleFilesSelected = async (files: File[]) => {
    if (files.length === 0) return

    try {
      // Show toast notification
      const fileNames = files.map(f => f.name).join(', ')
      toast({
        title: 'Files selected',
        description: `${files.length} file(s) selected: ${fileNames.substring(0, 50)}${fileNames.length > 50 ? '...' : ''}`,
      })

      // Create a user message showing the files
      const fileList = files.map(f => `- ${f.name} (${(f.size / 1024).toFixed(2)} KB)`).join('\n')
      const fileMessage: ChatMessage = {
        id: Date.now().toString(),
        role: 'user',
        content: `Uploaded ${files.length} file(s):\n${fileList}`,
        timestamp: new Date(),
      }

      setMessages(prev => [...prev, fileMessage])

      // Here you can add file upload logic to your backend
      // For example, upload to storage and get URLs, then send to AI
      // const formData = new FormData()
      // files.forEach(file => formData.append('files', file))
      // const uploadResponse = await fetch('/api/upload', { method: 'POST', body: formData })
      
    } catch (error: any) {
      console.error('Error handling files:', error)
      toast({
        title: 'File upload error',
        description: error.message || 'Failed to process files',
        variant: 'destructive',
      })
    }
  }

  return (
    <div className="flex h-screen min-h-screen home-page-bg">
      {/* Left sidebar: chat list + New chat */}
      {sidebarOpen && (
        <>
          <div
            className="fixed inset-0 bg-background/80 backdrop-blur-sm z-40 lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-hidden
          />
          <aside className="flex w-64 sm:w-72 flex-col border-r border-border/80 bg-card/95 dark:bg-card/95 backdrop-blur-sm shadow-lg shadow-black/5 dark:shadow-black/20 fixed lg:relative h-full z-50 lg:z-auto">
            {/* Header: logo + actions */}
            <div className="p-4 border-b border-border/60 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <Link to="/home" className="rounded-lg p-1 -m-1 inline-flex" aria-label="Go to homepage">
                  <img
                    src={theme === 'dark' ? Logo2 : Logo}
                    alt="PaperStudio"
                    className="h-9 w-auto object-contain"
                  />
                </Link>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setSidebarOpen(false)}
                  className="h-9 w-9 rounded-lg shrink-0"
                  title="Close sidebar"
                >
                  <PanelLeftClose className="h-4 w-4" />
                </Button>
              </div>
              <Button
                type="button"
                size="default"
                variant="default"
                className="w-full mt-4 justify-center font-medium rounded-xl gap-2 h-11"
                onClick={resetChat}
              >
                <Plus className="h-4 w-4" />
                New chat
              </Button>
            </div>
            {/* Chat list */}
            <div className="flex-1 overflow-y-auto min-h-0">
              <div className="px-3 py-3">
                <div className="flex items-center gap-2 px-2 mb-2">
                  <MessageSquare className="h-4 w-4 text-muted-foreground shrink-0" />
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Your chats
                  </p>
                </div>
                {sessionsLoading ? (
                  <div className="flex items-center gap-2 px-3 py-4 text-sm text-muted-foreground rounded-xl bg-muted/30">
                    <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                    Loading…
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {activeSessionId === null && messages.length > 0 && (
                      <button
                        type="button"
                        className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-left font-medium border-2 border-primary bg-primary/10 text-foreground shadow-sm hover:bg-primary/15 transition-colors"
                      >
                        <MessageSquare className="h-4 w-4 text-primary shrink-0" />
                        <span className="flex-1 min-w-0 truncate">{chatTitle}</span>
                        <span className="text-[10px] font-medium uppercase tracking-wide text-primary shrink-0">Current</span>
                      </button>
                    )}
                    {chatSessions.map((session) => (
                      <button
                        key={session.id}
                        type="button"
                        onClick={() => loadSession(session.id)}
                        className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-left font-medium transition-colors ${
                          activeSessionId === session.id
                            ? 'bg-primary/10 text-foreground border border-primary/30 shadow-sm'
                            : 'border border-transparent bg-muted/30 text-foreground hover:bg-muted/50'
                        }`}
                      >
                        <MessageSquare className={`h-4 w-4 shrink-0 ${activeSessionId === session.id ? 'text-primary' : 'text-muted-foreground'}`} />
                        <span className="flex-1 min-w-0 truncate">{session.title}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </aside>
        </>
      )}
      {!sidebarOpen && (
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setSidebarOpen(true)}
          className="fixed left-4 top-4 z-50 rounded-xl"
          title="Open chat list"
        >
          <PanelLeftOpen className="h-4 w-4" />
        </Button>
      )}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Messages Area + Draft Sidebar — no nav bar */}
        <div className="flex-1 overflow-y-auto relative scrollbar-thin scrollbar-thumb-muted-foreground/30 scrollbar-track-transparent hover:scrollbar-thumb-muted-foreground/50">
          <div className={`px-3 sm:px-4 lg:px-6 py-6 sm:py-8 mx-auto max-w-6xl transition-all duration-300 ${draftMode && draftStarted ? 'lg:pr-[360px]' : ''}`}>
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center min-h-[calc(100vh-6rem)] space-y-6 sm:space-y-8 px-4">
                <div className="w-full max-w-xl">
                  <h2 className="text-xl sm:text-2xl font-semibold text-center text-foreground mb-6">
                    {displayedText || fullText}
                    {displayedText && displayedText.length < fullText.length && (
                      <span className="animate-pulse" aria-hidden>|</span>
                    )}
                  </h2>
                  <AnimatedChatInput
                  input={input}
                  setInput={setInput}
                  onSend={handleSend}
                  onStop={handleStop}
                  isTyping={isTyping}
                  selectedQuickAction={selectedQuickAction}
                  onSelectQuickAction={(action) => {
                    setSelectedQuickAction(action)
                    if (action === 'draft') {
                      setPendingQuickAction('draft')
                    } else if (action === 'upload') {
                      setPendingQuickAction('upload')
                    }
                  }}
                  onDeselectQuickAction={() => {
                    setSelectedQuickAction(null)
                    setPendingQuickAction(null)
                    setDraftMode(false)
                    setDraftStarted(false)
                    setShowDraftHint(false)
                    if (activeSessionId) {
                      setDraftModeBySession((prev) => ({ ...prev, [activeSessionId]: false }))
                    }
                  }}
                  onDeselectUpload={() => {
                    setSelectedQuickAction(null)
                    setPendingQuickAction(null)
                  }}
                  onSelectDraft={() => {
                    setSelectedQuickAction('draft')
                    setPendingQuickAction('draft')
                  }}
                  onFilesSelected={handleFilesSelected}
                  placeholder={placeholderText || fullPlaceholder}
                />
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {messages.map((message) => {
                  const isUser = message.role === 'user'
                  let contextLabel: string | null = null
                  let mainContent = message.content

                  // Extract optional [Context: ...] prefix from assistant messages for nicer formatting
                  if (!isUser && message.content.startsWith('[Context:')) {
                    const endIdx = message.content.indexOf(']')
                    if (endIdx !== -1) {
                      contextLabel = message.content.slice(1, endIdx) // remove leading '['
                      mainContent = message.content.slice(endIdx + 1).trimStart()
                    }
                  }

                  return (
                    <div
                      key={message.id}
                      className={`flex gap-2 ${isUser ? 'justify-end' : 'justify-start'} animate-in fade-in duration-200`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap shadow-sm ${
                          isUser
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-muted text-foreground'
                        }`}
                      >
                        {contextLabel && (
                          <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                            {contextLabel}
                          </p>
                        )}
                        <p>{mainContent}</p>
                      </div>
                    </div>
                  )
                })}
                {draftMode && showDraftHint && messages.some((m) => m.role === 'assistant') && (
                  <p className="text-xs text-muted-foreground">
                    First chat with PaperStudio about your topic. Once we understand your requirements,
                    a draft paper will be generated from this conversation.
                  </p>
                )}
                {isTyping && (
                  <div className="flex justify-start gap-2 items-center text-muted-foreground">
                    <span className="inline-flex gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-current animate-bounce" style={{ animationDelay: '0ms' }} />
                      <span className="w-2 h-2 rounded-full bg-current animate-bounce" style={{ animationDelay: '150ms' }} />
                      <span className="w-2 h-2 rounded-full bg-current animate-bounce" style={{ animationDelay: '300ms' }} />
                    </span>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* Fixed Floating Draft Sidebar */}
          {draftMode && (
            <aside className="hidden lg:flex fixed right-6 top-4 w-80 rounded-2xl border border-border/80 bg-card/95 dark:bg-card/95 backdrop-blur-sm shadow-lg shadow-black/5 dark:shadow-black/20 z-50 flex-col overflow-hidden" style={{ height: 'calc(100vh - 2rem)' }}>
              {/* Draft sidebar header */}
              <div className="p-4 border-b border-border/60 shrink-0 flex-none">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="shrink-0">
                      <img
                        src="/assist.png"
                        alt="Draft assistant"
                        className="h-10 w-10 object-contain"
                      />
                    </div>
                    <div>
                      <h2 className="text-base font-semibold text-foreground">Draft Paper</h2>
                      <p className="text-xs text-muted-foreground">Template & sections</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftMode(false)
                      setDraftStarted(false)
                      setShowDraftHint(false)
                      if (activeSessionId) {
                        setDraftModeBySession((prev) => ({ ...prev, [activeSessionId]: false }))
                      }
                    }}
                    className="h-7 w-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors"
                    aria-label="Close draft sidebar"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div
                className="flex-1 p-4 space-y-6 overflow-x-hidden overflow-y-auto"
                style={{
                  minHeight: 0,
                  maxHeight: 'calc(100vh - 2rem - 5rem)',
                  touchAction: 'pan-y',
                  overscrollBehavior: 'contain',
                }}
              >
              {/* Draft Paper section */}
              <div className="space-y-4">
                <div className="space-y-2">
                  {!selectedTemplate ? (
                    <p className="text-sm text-muted-foreground">
                      Select a paper template below to get started.
                    </p>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Discuss each section in chat. Once all are covered, you can proceed to create a paper.
                    </p>
                  )}
                </div>

                {/* Template Selection - Show first */}
                {!selectedTemplate && !uploadedTemplate ? (
                  <div className="space-y-4">
                    <Label htmlFor="template-select" className="text-sm font-medium">Select Paper Template</Label>
                    <Select 
                      value={selectedTemplate} 
                      onValueChange={(value) => {
                        setSelectedTemplate(value)
                        // Clear uploaded template when selecting from dropdown
                        setUploadedTemplate(null)
                        if (fileInputRef.current) {
                          fileInputRef.current.value = ''
                        }
                      }}
                    >
                      <SelectTrigger id="template-select" className="w-full">
                        <SelectValue placeholder="Choose a template..." />
                      </SelectTrigger>
                      <SelectContent>
                        {PAPER_FORMATS.map((format) => (
                          <SelectItem key={format.value} value={format.value}>
                            <div className="flex flex-col">
                              <span className="font-medium">{format.label}</span>
                              <span className="text-xs text-muted-foreground">{format.description}</span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    
                    {/* Divider */}
                    <div className="relative">
                      <div className="absolute inset-0 flex items-center">
                        <span className="w-full border-t" />
                      </div>
                      <div className="relative flex justify-center text-xs uppercase">
                        <span className="bg-card px-2 text-muted-foreground">Or</span>
                      </div>
                    </div>
                    
                    {/* Upload PDF or Template Option */}
                    <div className="space-y-2">
                      <Label htmlFor="template-upload" className="text-sm font-medium">Upload PDF or Template</Label>
                      <p className="text-xs text-muted-foreground">
                        For PDFs: convert to LaTeX (pdf2latex)
                      </p>
                      <input
                        ref={fileInputRef}
                        id="template-upload"
                        type="file"
                        accept=".pdf,.tex,.sty,.docx,.doc"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0]
                          if (file) {
                            // Validate file extension
                            const validExtensions = ['.tex', '.sty', '.docx', '.doc', '.pdf']
                            const fileExtension = file.name.toLowerCase().substring(file.name.lastIndexOf('.'))
                            if (!validExtensions.includes(fileExtension)) {
                              toast({
                                title: 'Invalid file type',
                                description: 'Please upload a PDF or a .tex, .sty, .docx, .doc file.',
                                variant: 'destructive',
                              })
                              if (fileInputRef.current) {
                                fileInputRef.current.value = ''
                              }
                              return
                            }
                            
                            setIsConvertingTemplate(true)
                            
                            try {
                              // If it's a LaTeX file, read directly and parse structure
                              if (fileExtension === '.tex' || fileExtension === '.sty') {
                                const content = await file.text()
                                // Parse structure from LaTeX content
                                const structure = parseLaTeXStructure(content)
                                
                                // Debug logging
                                console.log('Parsed structure:', structure)
                                console.log('Sections found:', structure.sections.map(s => `"${s.title}" (level ${s.level})`).join(', '))
                                
                                setUploadedTemplate({ name: file.name, content, structure })
                                setSelectedTemplate('custom')
                                setIsConvertingTemplate(false)
                                
                                if (structure.sections.length > 0) {
                                  toast({
                                    title: 'Template loaded',
                                    description: `Found ${structure.sections.length} sections in template.`,
                                  })
                                } else {
                                  toast({
                                    title: 'Template loaded',
                                    description: 'No sections found. Check if the file contains LaTeX sectioning commands.',
                                    variant: 'default',
                                  })
                                }
                              } else {
                                // For Word/PDF, convert via API (PDF: optional full LaTeX via pdf2latex)
                                const formData = new FormData()
                                if (fileExtension === '.pdf' && convertPdfToLatex) {
                                  formData.append('convertPdfToLatex', 'true')
                                }
                                formData.append('file', file)
                                
                                const response = await apiFetch('/api/convert-template', {
                                  method: 'POST',
                                  body: formData,
                                })
                                
                                if (!response.ok) {
                                  const error = await response.json()
                                  throw new Error(error.message || 'Conversion failed')
                                }
                                
                                const result = await response.json()
                                
                                if (result.success) {
                                  setUploadedTemplate({ 
                                    name: file.name, 
                                    content: result.latexContent ?? '',
                                    structure: result.structure
                                  })
                                  setSelectedTemplate('custom')
                                  const isPdf = file.name.toLowerCase().endsWith('.pdf')
                                  const hasLatex = isPdf && (result.latexContent ?? '').length > 0
                                  toast({
                                    title: isPdf ? (hasLatex ? 'PDF converted to LaTeX' : 'PDF parsed') : 'Conversion successful',
                                    description: isPdf
                                      ? hasLatex
                                        ? `Converted to LaTeX with pdf2latex. ${result.structure.sections.length} sections.`
                                        : `Extracted ${result.structure.sections.length} heading${result.structure.sections.length !== 1 ? 's' : ''} from PDF.`
                                      : `Converted ${file.name} to LaTeX. Found ${result.structure.sections.length} sections.`,
                                  })
                                } else {
                                  throw new Error('Conversion failed')
                                }
                              }
                            } catch (error: any) {
                              toast({
                                title: 'Upload/Conversion failed',
                                description: error.message || 'Failed to process template file. Please try again.',
                                variant: 'destructive',
                              })
                              if (fileInputRef.current) {
                                fileInputRef.current.value = ''
                              }
                            } finally {
                              setIsConvertingTemplate(false)
                            }
                          }
                        }}
                      />
                      <div className="flex items-center gap-2 mt-2">
                        <input
                          type="checkbox"
                          id="convert-pdf-latex"
                          checked={convertPdfToLatex}
                          onChange={(e) => setConvertPdfToLatex(e.target.checked)}
                          className="h-4 w-4 rounded border-input"
                        />
                        <Label htmlFor="convert-pdf-latex" className="text-xs text-muted-foreground cursor-pointer">
                          For PDFs: convert to LaTeX (pdf2latex)
                        </Label>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full mt-2"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isConvertingTemplate}
                      >
                        {isConvertingTemplate ? (
                          <>
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            Converting...
                          </>
                        ) : (
                          <>
                            <Upload className="h-4 w-4 mr-2" />
                            Upload PDF or Template
                          </>
                        )}
                      </Button>
                      <p className="text-xs text-muted-foreground mt-2">
                        Upload a PDF (extract headings or convert to LaTeX), or upload LaTeX/Word template (.tex, .sty, .docx, .doc)
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Progress Sections - Show after template selection */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-medium text-muted-foreground">Template</Label>
                        <button
                          onClick={() => {
                            setSelectedTemplate('')
                            setUploadedTemplate(null)
                            if (fileInputRef.current) {
                              fileInputRef.current.value = ''
                            }
                          }}
                          className="text-xs text-primary hover:underline"
                        >
                          Change
                        </button>
                      </div>
                      <div className="text-sm font-medium flex items-center gap-2">
                        {uploadedTemplate ? (
                          <>
                            <FileText className="h-4 w-4" />
                            <span className="truncate">{uploadedTemplate.name}</span>
                          </>
                        ) : (
                          <span>{PAPER_FORMATS.find(f => f.value === selectedTemplate)?.label}</span>
                        )}
                      </div>
                      
                      {/* Template Structure Display */}
                      {uploadedTemplate?.structure && uploadedTemplate.structure.sections.length > 0 && (
                        <div className="space-y-2 pt-2 border-t">
                          <Label className="text-xs font-medium text-muted-foreground">Template Structure</Label>
                          <div className="space-y-1.5 max-h-48 overflow-y-auto">
                            {uploadedTemplate.structure.hasTitle && (
                              <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
                                Title
                              </div>
                            )}
                            {uploadedTemplate.structure.hasAbstract && (
                              <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
                                Abstract
                              </div>
                            )}
                            {uploadedTemplate.structure.sections.map((section, idx) => (
                              <div 
                                key={idx} 
                                className="text-xs text-muted-foreground flex items-center gap-1.5"
                                style={{ paddingLeft: `${(section.level - 1) * 12}px` }}
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
                                {section.level === 1 && '📄'}
                                {section.level === 2 && '📑'}
                                {section.level === 3 && '📋'}
                                <span className="truncate">{section.title}</span>
                              </div>
                            ))}
                            {uploadedTemplate.structure.hasReferences && (
                              <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
                                References
                              </div>
                            )}
                          </div>
                          <p className="text-[10px] text-muted-foreground pt-1">
                            {uploadedTemplate.structure.sections.length} section{uploadedTemplate.structure.sections.length !== 1 ? 's' : ''} found
                          </p>
                        </div>
                      )}
                    </div>
                    <ol className="space-y-3 text-sm">
                      {DRAFT_SECTIONS.map((step, index) => {
                        const done = completedSections[step.key]
                        const skipped = skippedSections[step.key]
                        
                        let statusText = 'PENDING'
                        let statusColor = 'text-muted-foreground'
                        if (done) {
                          statusText = 'DONE'
                          statusColor = 'text-green-500'
                        } else if (skipped) {
                          statusText = 'SKIPPED'
                          statusColor = 'text-orange-500'
                        }
                        
                        const needsWatchlistForThis = needsWatchlist(step.key) || 
                          (step.key === 'relatedWork' && hasLiteratureSection())
                        const selectedWatchlist = selectedWatchlistForSection[step.key]
                        const watchlistPapers = selectedWatchlist ? (watchlists[selectedWatchlist] || []) : []
                        
                        return (
                          <li key={step.title} className="flex flex-col gap-2">
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex-1 space-y-1">
                                <div className="flex items-center gap-2">
                                  <span className="font-medium">{index + 1}. {step.title}</span>
                                  {!done && !skipped && (
                                    <span className="text-muted-foreground">▷</span>
                                  )}
                                </div>
                                <p className="text-xs text-muted-foreground">{step.desc}</p>
                              </div>
                              <div className="flex items-center gap-2 flex-shrink-0">
                                <span className={`text-[10px] uppercase tracking-wide font-semibold ${statusColor}`}>
                                  {statusText}
                                </span>
                                {!done && !skipped && (
                                  <button
                                    onClick={() => {
                                      setSkippedSections(prev => ({ ...prev, [step.key]: true }))
                                      setCompletedSections(prev => ({ ...prev, [step.key]: false }))
                                    }}
                                    className="p-0.5 hover:bg-muted rounded transition-colors"
                                    title="Skip this section"
                                  >
                                    <SkipForward className="h-3 w-3 text-muted-foreground hover:text-foreground" />
                                  </button>
                                )}
                                {skipped && (
                                  <button
                                    onClick={() => {
                                      setSkippedSections(prev => ({ ...prev, [step.key]: false }))
                                    }}
                                    className="p-0.5 hover:bg-muted rounded transition-colors"
                                    title="Unskip this section"
                                  >
                                    <X className="h-3 w-3 text-muted-foreground hover:text-foreground" />
                                  </button>
                                )}
                              </div>
                            </div>
                            {/* Watchlist Selection for Literature Review/References */}
                            {needsWatchlistForThis && watchlistNames.length > 0 && (
                              <div className="pl-4 border-l-2 border-primary/20 space-y-2">
                                <div className="flex items-center gap-2">
                                  <Bookmark className="h-3.5 w-3.5 text-primary" />
                                  <Label className="text-xs font-medium text-muted-foreground">Select Watchlist</Label>
                                </div>
                                <Select
                                  value={selectedWatchlist || ''}
                                  onValueChange={(value) => {
                                    setSelectedWatchlistForSection(prev => ({
                                      ...prev,
                                      [step.key]: value
                                    }))
                                    toast({
                                      title: 'Watchlist selected',
                                      description: `Using ${watchlists[value]?.length || 0} papers from "${value}" for ${step.title}`,
                                    })
                                  }}
                                >
                                  <SelectTrigger className="h-8 text-xs">
                                    <SelectValue placeholder="Choose a watchlist..." />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {watchlistNames.map((name) => (
                                      <SelectItem key={name} value={name}>
                                        <div className="flex items-center justify-between w-full">
                                          <span>{name}</span>
                                          <span className="text-xs text-muted-foreground ml-2">
                                            ({watchlists[name]?.length || 0} papers)
                                          </span>
                                        </div>
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                {selectedWatchlist && watchlistPapers.length > 0 && (
                                  <div className="text-xs text-muted-foreground">
                                    {watchlistPapers.length} paper{watchlistPapers.length !== 1 ? 's' : ''} will be used to generate this section
                                  </div>
                                )}
                              </div>
                            )}
                          </li>
                        )
                      })}
                    </ol>
                    <Button 
                      size="default" 
                      className="w-full font-medium" 
                      disabled={!completedSections.title && !skippedSections.title}
                      onClick={(e) => {
                        e.preventDefault()
                        e.stopPropagation()
                        // Sync selectedTemplate to selectedFormat for review modal
                        if (uploadedTemplate) {
                          setSelectedFormat('custom')
                        } else {
                          setSelectedFormat(selectedTemplate)
                        }
                        console.log('Button clicked, opening review modal')
                        setShowReviewModal(true)
                      }}
                    >
                      Proceed to create paper
                    </Button>
                  </>
                )}
              </div>
              </div>
            </aside>
          )}
        </div>

        {/* Input Area — transparent so dotted grid shows through */}
        {messages.length > 0 && (
          <div className="relative z-40 py-4 shrink-0">
            <div className={`px-4 mx-auto max-w-6xl transition-all duration-300 ${draftMode && draftStarted ? 'pr-[360px]' : ''}`}>
              <AnimatedChatInput
                input={input}
                setInput={setInput}
                onSend={handleSend}
                onStop={handleStop}
                isTyping={isTyping}
                selectedQuickAction={selectedQuickAction}
                onSelectQuickAction={(action) => {
                  setSelectedQuickAction(action)
                  if (action === 'draft') {
                    setPendingQuickAction('draft')
                  } else if (action === 'upload') {
                    setPendingQuickAction('upload')
                  }
                }}
                onDeselectQuickAction={() => {
                  setSelectedQuickAction(null)
                  setPendingQuickAction(null)
                  setDraftMode(false)
                  setDraftStarted(false)
                  setShowDraftHint(false)
                  if (activeSessionId) {
                    setDraftModeBySession((prev) => ({ ...prev, [activeSessionId]: false }))
                  }
                }}
                onDeselectUpload={() => {
                  setSelectedQuickAction(null)
                  setPendingQuickAction(null)
                }}
                onSelectDraft={() => {
                  setSelectedQuickAction('draft')
                  setPendingQuickAction('draft')
                }}
                onSelectUpload={() => {
                  toast({
                    title: 'Upload coming soon',
                    description: 'File upload will be integrated with the editor.',
                  })
                }}
                onFilesSelected={handleFilesSelected}
                placeholder="Ask Anything..."
              />
              <p className="text-xs text-muted-foreground mt-3 text-center">
                PaperStudio can make mistakes. Check important information.
              </p>
            </div>
          </div>
        )}

        {/* Review Modal */}
        <Dialog open={showReviewModal} onOpenChange={(open) => {
          setShowReviewModal(open)
          // Initialize selectedFormat from selectedTemplate when opening modal
          if (open && selectedTemplate && !selectedFormat) {
            setSelectedFormat(selectedTemplate)
          }
        }}>
          <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto z-50">
            <DialogHeader>
              <DialogTitle>Review Selected Sections</DialogTitle>
              <DialogDescription>
                Review the sections that will be included in your paper. You can go back to make changes.
              </DialogDescription>
            </DialogHeader>
            {/* Recommended version banner */}
            {draftMode && (
              <div className="mb-4 space-y-2">
                {isLoadingDraftVersions && (
                  <div className="rounded-md border border-dashed border-muted-foreground/40 bg-muted/40 px-3 py-2 text-xs text-muted-foreground flex items-center gap-2">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    <span>Analyzing your chat to find the best draft version...</span>
                  </div>
                )}
                {!isLoadingDraftVersions && draftVersionError && (
                  <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    {draftVersionError}
                  </div>
                )}
                {!isLoadingDraftVersions &&
                  !draftVersionError &&
                  draftVersions.length > 0 &&
                  recommendedVersionId && (
                    <div className="rounded-md border border-primary/40 bg-primary/5 px-3 py-3 text-xs space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <p className="font-medium text-sm">
                            We selected a recommended draft from your chat.
                          </p>
                          <p className="text-muted-foreground">
                            This version was automatically chosen as the best match based on
                            your conversation. You can use it or switch to another version.
                          </p>
                        </div>
                        <span className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
                          Recommended
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="default"
                          onClick={() => {
                            setSelectedVersionId(recommendedVersionId)
                            setShowVersionSelector(false)
                          }}
                        >
                          Use this version
                        </Button>
                        {draftVersions.length > 1 && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setShowVersionSelector(!showVersionSelector)}
                          >
                            {showVersionSelector ? 'Hide other versions' : 'Change version'}
                          </Button>
                        )}
                      </div>
                      {showVersionSelector && (
                        <div className="mt-3 space-y-2 border-t border-border/60 pt-2">
                          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
                            Other versions from this chat
                          </p>
                          <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                            {draftVersions.map((version) => {
                              const isRecommended = version.id === recommendedVersionId
                              const isSelected = version.id === selectedVersionId
                              const preview = version.content.slice(0, 200)
                              return (
                                <button
                                  key={version.id}
                                  type="button"
                                  onClick={() => {
                                    setSelectedVersionId(version.id)
                                    if (
                                      version.sections &&
                                      Object.keys(version.sections).length > 0
                                    ) {
                                      setSectionData((prev) => {
                                        const updated = { ...prev }
                                        Object.entries(version.sections).forEach(
                                          ([key, value]) => {
                                            const k = key as DraftSectionKey
                                            if (
                                              k in updated &&
                                              typeof value === 'string' &&
                                              value.trim().length > 0
                                            ) {
                                              updated[k] = value
                                            }
                                          },
                                        )
                                        return updated
                                      })
                                    }
                                  }}
                                  className={`w-full text-left rounded-md border px-3 py-2 text-[11px] transition-colors ${
                                    isSelected
                                      ? 'border-primary bg-primary/10'
                                      : 'border-border hover:border-primary/50 hover:bg-muted/60'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2 mb-1">
                                    <span className="font-medium">
                                      {isRecommended ? 'Recommended version' : 'Alternative version'}
                                    </span>
                                    <span className="text-[10px] text-muted-foreground">
                                      Score: {version.score.toFixed(1)}
                                    </span>
                                  </div>
                                  <p className="text-muted-foreground">
                                    {preview}
                                    {version.content.length > 200 ? '…' : ''}
                                  </p>
                                </button>
                              )
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
              </div>
            )}
            <div className="space-y-3 py-4">
              {DRAFT_SECTIONS.map((step, index) => {
                const done = completedSections[step.key]
                const skipped = skippedSections[step.key]
                const isEditing = editingSection === step.key
                
                let sectionContent = sectionData[step.key]
                if (!sectionContent) {
                  if (done) {
                    sectionContent = 'Content will be extracted from chat...'
                  } else if (skipped) {
                    sectionContent = 'This section will be skipped.'
                  } else {
                    sectionContent = 'Not yet discussed.'
                  }
                }
                
                let statusText = 'Pending'
                let statusColor = 'text-muted-foreground'
                let StatusIcon = null
                
                if (done) {
                  statusText = 'Done'
                  statusColor = 'text-green-500'
                  StatusIcon = CheckCircle
                } else if (skipped) {
                  statusText = 'Skipped'
                  statusColor = 'text-orange-500'
                  StatusIcon = SkipForward
                }
                
                return (
                  <div
                    key={step.title}
                    className="p-4 rounded-lg border bg-card space-y-2"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-medium">{index + 1}. {step.title}</span>
                          {StatusIcon && (
                            <StatusIcon className={`h-4 w-4 ${statusColor}`} />
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground mb-2">{step.desc}</p>
                        
                        {isEditing ? (
                          <div className="space-y-2">
                            <textarea
                              value={editValues[step.key]}
                              onChange={(e) => {
                                setEditValues(prev => ({
                                  ...prev,
                                  [step.key]: e.target.value
                                }))
                              }}
                              className="w-full min-h-[100px] p-2 text-sm border rounded-md bg-background resize-y"
                              placeholder={`Enter content for ${step.title}...`}
                            />
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setEditingSection(null)
                                  setEditValues(prev => ({
                                    ...prev,
                                    [step.key]: sectionData[step.key]
                                  }))
                                }}
                              >
                                Cancel
                              </Button>
                              <Button
                                size="sm"
                                onClick={() => {
                                  setSectionData(prev => ({
                                    ...prev,
                                    [step.key]: editValues[step.key]
                                  }))
                                  setEditingSection(null)
                                  toast({
                                    title: 'Content updated',
                                    description: `${step.title} content has been saved.`,
                                  })
                                }}
                              >
                                <Save className="h-3 w-3 mr-1" />
                                Save
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <div className="p-3 bg-muted/50 rounded-md text-sm whitespace-pre-wrap">
                              {sectionContent}
                            </div>
                            {(done || skipped) && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setEditingSection(step.key)
                                  setEditValues(prev => ({
                                    ...prev,
                                    [step.key]: sectionData[step.key] || sectionContent
                                  }))
                                }}
                                className="h-7 text-xs"
                              >
                                <Edit2 className="h-3 w-3 mr-1" />
                                Edit
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                      <span className={`text-xs uppercase tracking-wide font-medium flex-shrink-0 ${statusColor}`}>
                        {statusText}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
            
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowReviewModal(false)}>
                Go Back
              </Button>
              <Button
                disabled={(!selectedFormat && !selectedTemplate && !uploadedTemplate) || isGenerating}
                onClick={async () => {
                  const formatToUse = uploadedTemplate ? 'custom' : (selectedFormat || selectedTemplate)
                  if (!formatToUse) {
                    toast({
                      title: 'Format required',
                      description: 'Please select a paper format or upload a template before proceeding.',
                      variant: 'destructive',
                    })
                    return
                  }
                  
                  if (isGenerating) return
                  
                  setIsGenerating(true)
                  setGenerationStep('creating')
                  
                  try {
                    // Prepare auth headers and chat history
                    const authHeaders = await getAuthHeaders()
                    
                    // Prepare chat history from messages
                    const chatHistory = messages
                      .filter(m => m.role === 'user' || m.role === 'assistant')
                      .map(m => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
                    
                    // Collect watchlist papers for sections that need them
                    const watchlistPapersForGeneration: Record<string, WatchlistPaper[]> = {}
                    Object.keys(selectedWatchlistForSection).forEach(sectionKey => {
                      const watchlistName = selectedWatchlistForSection[sectionKey]
                      if (watchlistName && watchlists[watchlistName]) {
                        watchlistPapersForGeneration[sectionKey] = watchlists[watchlistName]
                      }
                    })
                    
                    // Use section data directly without additional humanization
                    const dataToUse: Record<DraftSectionKey, string> = { ...sectionData }
                    
                    console.log('Step 1: Generating paper from template...', {
                      format: formatToUse,
                      sectionDataKeys: Object.keys(dataToUse),
                      chatHistoryLength: chatHistory.length,
                      watchlistPapers: watchlistPapersForGeneration,
                    })
                    
                    // Ensure the user has an active Gemini key before calling generation API
                    const userGeminiApiKey = getActiveGeminiApiKey()
                    if (!userGeminiApiKey) {
                      toast({
                        title: 'Add your Gemini API key',
                        description:
                          'Go to Settings → API settings and save a Gemini API key before generating a paper.',
                        variant: 'destructive',
                      })
                      setIsGenerating(false)
                      setGenerationStep('idle')
                      return
                    }

                    // Call API to generate paper from template (using user-provided Gemini key)
                    const response = await apiFetch('/api/generate-from-template', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        ...authHeaders,
                      },
                      body: JSON.stringify({
                        format: formatToUse,
                        sectionData: dataToUse,
                        chatHistory: chatHistory,
                        title: dataToUse.title || 'Untitled Paper',
                        customTemplate: uploadedTemplate?.content || undefined,
                        watchlistPapers:
                          Object.keys(watchlistPapersForGeneration).length > 0
                            ? watchlistPapersForGeneration
                            : undefined,
                        userGeminiApiKey,
                      }),
                    })
                    
                    console.log('Step 2: Response status:', response.status, response.statusText)
                    
                    // Read response body once (as text first, then parse if possible)
                    const responseText = await response.text()
                    
                    if (!response.ok) {
                      let errorData: any = {}
                      try {
                        errorData = JSON.parse(responseText)
                      } catch (parseError) {
                        // If not JSON, use the text as the error message
                        console.error('Failed to parse error response:', responseText, parseError)
                        errorData = { message: responseText || `Server error: ${response.status}` }
                      }
                      console.error('API error:', errorData)
                      throw new Error(errorData.message || `Server error: ${response.status} ${response.statusText}`)
                    }
                    
                    // Parse successful response as JSON
                    let data: any
                    try {
                      data = JSON.parse(responseText)
                    } catch (parseError) {
                      console.error('Failed to parse success response:', responseText, parseError)
                      throw new Error(`Invalid response format: ${responseText.substring(0, 100)}`)
                    }
                    console.log('Step 3: Generation response:', data)
                    
                    if (data.success && data.projectId) {
                      console.log('Step 4: Navigating to editor with projectId:', data.projectId)
                      
                      // Close modal and reset state first
                      setShowReviewModal(false)
                      setIsGenerating(false)
                      setGenerationStep('idle')
                      
                      toast({
                        title: 'Paper generated successfully',
                        description: `Your paper has been created. Redirecting to paper editor...`,
                      })
                      
                      // Navigate to Paper Editor page with humanized section data
                      console.log('Step 5: Executing navigation to:', `/paper-editor/${data.projectId}`)
                      const finalFormat = formatToUse
                      navigate(`/paper-editor/${data.projectId}`, {
                        replace: false,
                        state: {
                          format: finalFormat,
                          sectionData: dataToUse,
                          formatLabel: PAPER_FORMATS.find(f => f.value === finalFormat)?.label,
                        },
                      })
                    } else {
                      console.error('Invalid response data:', data)
                      throw new Error(data.message || `Failed to generate paper: Missing projectId. Response: ${JSON.stringify(data)}`)
                    }
                  } catch (error: any) {
                    console.error('Paper generation error:', error)
                    setIsGenerating(false)
                    setGenerationStep('idle')
                    toast({
                      title: 'Generation failed',
                      description: error.message || 'Failed to generate paper. Please try again.',
                      variant: 'destructive',
                    })
                  }
                }}
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    {generationStep === 'humanizing' ? 'Humanizing content...' : 'Creating Paper...'}
                  </>
                ) : (
                  'Confirm & Create Paper'
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  )
}

