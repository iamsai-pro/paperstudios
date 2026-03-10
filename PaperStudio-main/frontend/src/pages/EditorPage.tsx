import { useState, useEffect, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useToast } from '@/components/ui/use-toast'
import { useTheme } from '@/components/ThemeProvider'
import { getAuthHeaders, supabase } from '@/lib/supabase'
import { apiFetch } from '@/lib/api'
import { getActiveGeminiApiKey } from '@/lib/geminiKey'
import { Play, Share2, Loader2, FileText, Download, CheckCircle2, Upload, Image as ImageIcon, X, ChevronRight, ChevronDown, Plus, File, FolderPlus, FilePlus, LayoutGrid, RefreshCw, AlertCircle, User, ArrowUp, ArrowRight, Mic } from 'lucide-react'
import Logo from '@/components/Logo.png'
import Logo2 from '@/components/Logo2.png'
import AssistImg from '@/components/assist.png'
import { PdfViewerWithSync } from '@/components/PdfViewerWithSync'
import Editor from '@monaco-editor/react'
import type { editor } from 'monaco-editor'
import * as monaco from 'monaco-editor'

interface ProjectFile {
  name: string
  type: 'image' | 'file' | 'folder'
  url?: string
  path?: string
  children?: ProjectFile[]
}

interface OutlineItem {
  level: number
  title: string
  line: number
  expanded?: boolean
  children?: OutlineItem[]
}

export default function EditorPage() {
  const { projectId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [content, setContent] = useState('')
  const [loading, setLoading] = useState(true)
  const [compiling, setCompiling] = useState(false)
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [compileError, setCompileError] = useState<string | null>(null)
  const [projectTitle, setProjectTitle] = useState<string>('Example Project')
  const [currentFileName, setCurrentFileName] = useState<string>('main.tex')
  const [files, setFiles] = useState<ProjectFile[]>([])
  const [filesLoading, setFilesLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [fileBrowserOpen, setFileBrowserOpen] = useState(true)
  const [dragOver, setDragOver] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({})
  const [outline, setOutline] = useState<OutlineItem[]>([])
  const [showNewFileDialog, setShowNewFileDialog] = useState(false)
  const [showNewFolderDialog, setShowNewFolderDialog] = useState(false)
  const [showRenameDialog, setShowRenameDialog] = useState(false)
  const [showRenameProjectDialog, setShowRenameProjectDialog] = useState(false)
  const [renameProjectTitleInput, setRenameProjectTitleInput] = useState('')
  const [showShareDialog, setShowShareDialog] = useState(false)
  const [_linkSharingOn, _setLinkSharingOn] = useState(false)
  const [shareInviteEmail, setShareInviteEmail] = useState('')
  const [shareInviteRole, setShareInviteRole] = useState<'Editor' | 'Reviewer' | 'Viewer'>('Editor')
  const [shareInviteLoading, setShareInviteLoading] = useState(false)
  const [shareDialogUserEmail, setShareDialogUserEmail] = useState<string | null>(null)
  const [newFileName, setNewFileName] = useState('')
  const [newFolderName, setNewFolderName] = useState('')
  const [renameFileName, setRenameFileName] = useState('')
  const [layoutMode, setLayoutMode] = useState<'split' | 'editor' | 'pdf'>('split')
  const [editorViewMode, setEditorViewMode] = useState<'code' | 'visual'>('code')
  const [formattedViewShowPreamble, setFormattedViewShowPreamble] = useState(false)
  const [editorSplitPercent, setEditorSplitPercent] = useState(50)
  const [chatOpen, setChatOpen] = useState(false)
  const [ctrlKPanelOpen, setCtrlKPanelOpen] = useState(false)
  const [ctrlKPanelInstruction, setCtrlKPanelInstruction] = useState('')
  const [ctrlKPanelStatus, setCtrlKPanelStatus] = useState<'input' | 'loading' | 'result'>('input')
  const [ctrlKPanelResult, setCtrlKPanelResult] = useState('')
  const [ctrlKPanelOriginalText, setCtrlKPanelOriginalText] = useState('')
  const [ctrlKPanelSelection, setCtrlKPanelSelection] = useState<{ startLineNumber: number; startColumn: number; endLineNumber: number; endColumn: number } | null>(null)
  const [ctrlKPanelError, setCtrlKPanelError] = useState<string | null>(null)
  const [floatingChatMessages, setFloatingChatMessages] = useState<Array<{ role: 'user' | 'assistant'; content: string }>>([])
  const [floatingChatInput, setFloatingChatInput] = useState('')
  const [floatingChatTyping, setFloatingChatTyping] = useState(false)
  const [_historyOpen, _setHistoryOpen] = useState(false)
  const [cursorPosition, setCursorPosition] = useState({ line: 1, column: 1 })
  const [lineCount, setLineCount] = useState(0)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const assistButtonRef = useRef<HTMLButtonElement>(null)
  const floatingChatInputRef = useRef<HTMLTextAreaElement>(null)
  const focusChatInputOnOpenRef = useRef(false)
  const [assistPanelPosition, setAssistPanelPosition] = useState<{ top: number; right: number } | null>(null)
  const isDraggingSplitRef = useRef(false)
  const splitContainerRef = useRef<HTMLDivElement>(null)
  const dropZoneRef = useRef<HTMLDivElement>(null)
  const lastSavedContentRef = useRef<string>('')
  const contentRef = useRef<string>('')
  const ignoreRealtimeUntilRef = useRef<number>(0)
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null)
  const autoCompileTriggeredRef = useRef(false)
  const { toast } = useToast()
  const { theme } = useTheme()
  
  // Determine Monaco editor theme based on app theme
  // Use VS Code's default themes
  const editorTheme = theme === 'dark' ? 'vs-dark' : 'vs'
  
  // Keep a ref with the latest content for realtime sync comparisons
  useEffect(() => {
    contentRef.current = content
  }, [content])

  useEffect(() => {
    if (projectId) {
      loadProject()
      loadFiles()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId])

  useEffect(() => {
    if (showShareDialog && supabase) {
      supabase.auth.getSession().then(({ data: { session } }) => {
        setShareDialogUserEmail(session?.user?.email ?? null)
      })
    }
  }, [showShareDialog])

  // Realtime collaboration: when any collaborator saves the same file for this project,
  // fetch the latest content so everyone stays in sync.
  useEffect(() => {
    if (!supabase || !projectId || !currentFileName) return

    const channel = supabase
      .channel(`project-file-${projectId}-${currentFileName}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'project_files',
          filter: `project_id=eq.${projectId},file_name=eq.${currentFileName}`,
        },
        async () => {
          // Ignore updates that likely originated from this tab's own recent save
          if (Date.now() < ignoreRealtimeUntilRef.current) return

          try {
            const headers = await getAuthHeaders()
            const response = await apiFetch(
              `/api/projects/${projectId}/files/${encodeURIComponent(currentFileName)}`,
              { headers },
            )
            if (!response.ok) return
            const data = await response.json().catch(() => ({} as any))
            const newContent = typeof data.content === 'string' ? data.content : ''
            if (newContent && newContent !== contentRef.current) {
              setContent(newContent)
              lastSavedContentRef.current = newContent
            }
          } catch {
            // Silent failure - realtime sync is best-effort
          }
        },
      )
      .subscribe()

    return () => {
      if (supabase) supabase.removeChannel(channel)
    }
    // We intentionally *do not* include getAuthHeaders/apiFetch/setContent in deps
    // to avoid resubscribing unnecessarily; they are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, currentFileName])

  // Global keyboard shortcuts (work even when editor doesn't have focus)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Toggle Paper Editor / Formatted View (Ctrl+Shift+V / Cmd+Shift+V)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'V') {
        e.preventDefault()
        setEditorViewMode((prev) => (prev === 'code' ? 'visual' : 'code'))
        return
      }
      // Compile (Ctrl+Shift+C / Cmd+Shift+C) - global alternative
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'C' && !compiling) {
        e.preventDefault()
        handleCompile()
        return
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [compiling])

  // Resizable split: handle mousemove/mouseup when dragging the editor/PDF divider
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!isDraggingSplitRef.current || !splitContainerRef.current) return
      const el = splitContainerRef.current
      const rect = el.getBoundingClientRect()
      const x = e.clientX - rect.left
      const pct = Math.max(20, Math.min(80, (x / rect.width) * 100))
      setEditorSplitPercent(pct)
    }
    const onUp = () => {
      isDraggingSplitRef.current = false
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
    return () => {
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', onUp)
    }
  }, [])

  // Extract outline from LaTeX content - updates in real-time with debouncing
  useEffect(() => {
    if (content === undefined || content === '') {
      setOutline([])
      return
    }

    // Debounce outline extraction to avoid excessive updates while typing
    const timeoutId = setTimeout(() => {
      extractOutline()
    }, 300) // 300ms debounce

    return () => clearTimeout(timeoutId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content])

  // Auto-save with short debounce for instant updates
  const [isSaving, setIsSaving] = useState(false)
  const saveQueueRef = useRef<NodeJS.Timeout | null>(null)
  
  useEffect(() => {
    if (content && !loading && projectId && content !== lastSavedContentRef.current) {
      // Clear any pending save
      if (saveQueueRef.current) {
        clearTimeout(saveQueueRef.current)
      }
      
      // Queue save with short debounce for instant feel
      saveQueueRef.current = setTimeout(() => {
        handleAutoSave({ reason: 'auto' })
      }, 500) // 500ms debounce for instant updates
      
      return () => {
        if (saveQueueRef.current) {
          clearTimeout(saveQueueRef.current)
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content, loading, projectId])

  // Auto-compile once for newly created projects when requested via navigation state
  useEffect(() => {
    const state = location.state as { autoCompile?: boolean } | null
    if (
      state?.autoCompile &&
      projectId &&
      !loading &&
      !compiling &&
      !autoCompileTriggeredRef.current
    ) {
      autoCompileTriggeredRef.current = true
      // Fire and forget; handleCompile already manages its own toast/errors
      void handleCompile()
    }
  }, [location.state, projectId, loading, compiling])

  // Global keyboard shortcut: Ctrl/Cmd + S -> Compile
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
        e.preventDefault()
        void handleCompile()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const updateAssistPanelPosition = useCallback(() => {
    const btn = assistButtonRef.current
    if (!btn || !chatOpen) return
    const rect = btn.getBoundingClientRect()
    setAssistPanelPosition({
      top: rect.bottom + 8,
      right: window.innerWidth - rect.right,
    })
  }, [chatOpen])

  useEffect(() => {
    if (!chatOpen) {
      setAssistPanelPosition(null)
      return
    }
    updateAssistPanelPosition()
    window.addEventListener('resize', updateAssistPanelPosition)
    window.addEventListener('scroll', updateAssistPanelPosition, true)
    return () => {
      window.removeEventListener('resize', updateAssistPanelPosition)
      window.removeEventListener('scroll', updateAssistPanelPosition, true)
    }
  }, [chatOpen, updateAssistPanelPosition])

  useEffect(() => {
    if (chatOpen && focusChatInputOnOpenRef.current) {
      focusChatInputOnOpenRef.current = false
      const t = setTimeout(() => floatingChatInputRef.current?.focus(), 50)
      return () => clearTimeout(t)
    }
  }, [chatOpen])

  // Auto-resize floating chat textarea: one line when empty, grow with content
  useEffect(() => {
    const ta = floatingChatInputRef.current
    if (!ta) return
    ta.style.height = 'auto'
    const h = Math.min(Math.max(ta.scrollHeight, 40), 192)
    ta.style.height = `${h}px`
  }, [floatingChatInput])

  // Ctrl+Enter = Accept, Escape = Reject when Quick Edit panel is showing result
  useEffect(() => {
    if (!ctrlKPanelOpen || ctrlKPanelStatus !== 'result') return
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        handleCtrlKAccept()
      } else if (e.key === 'Escape') {
        e.preventDefault()
        handleCtrlKReject()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handleCtrlKAccept/Reject are stable
  }, [ctrlKPanelOpen, ctrlKPanelStatus])

  const applyInlineFormat = (command: 'textbf' | 'textit') => {
    const ed = editorRef.current
    if (!ed) return
    const model = ed.getModel()
    if (!model) return

    const sel = ed.getSelection()
    if (!sel) return

    let selectedText = model.getValueInRange(sel)
    let range = sel

    // Toggle: if selection (or enclosing command) is already this format, unwrap
    if (command === 'textbf') {
      const boldMatch = selectedText.match(/^\\textbf\*?\{([\s\S]*)\}$/)
      if (boldMatch) {
        ed.executeEdits('latex-format-inline', [{ range, text: boldMatch[1], forceMoveMarkers: true }])
        ed.focus()
        return
      }
    } else {
      const italicMatch = selectedText.match(/^\\(textit|emph)\*?\{([\s\S]*)\}$/)
      if (italicMatch) {
        ed.executeEdits('latex-format-inline', [{ range, text: italicMatch[2], forceMoveMarkers: true }])
        ed.focus()
        return
      }
    }

    // Apply wrap
    let insertText: string
    if (selectedText && selectedText.length > 0) {
      insertText = `\\${command}{${selectedText}}`
    } else {
      insertText = `\\${command}{}`
    }

    ed.executeEdits('latex-format-inline', [
      { range, text: insertText, forceMoveMarkers: true },
    ])

    if (!selectedText || selectedText.length === 0) {
      const start = sel.getStartPosition()
      const cursorColumn = start.column + command.length + 3
      ed.setPosition({ lineNumber: start.lineNumber, column: cursorColumn })
    }

    ed.focus()
  }

  const insertSnippetAtCursor = (snippet: string) => {
    const ed = editorRef.current
    if (!ed) return
    const model = ed.getModel()
    if (!model) return
    const sel = ed.getSelection()
    if (!sel) return

    ed.executeEdits('latex-format-snippet', [
      {
        range: sel,
        text: snippet,
        forceMoveMarkers: true,
      },
    ])
    ed.focus()
  }

  const adjustIndentation = (direction: 'in' | 'out') => {
    const ed = editorRef.current
    if (!ed) return
    const model = ed.getModel()
    if (!model) return
    const sel = ed.getSelection()
    if (!sel) return

    const startLine = sel.startLineNumber
    const endLine = sel.endLineNumber
    const edits: monaco.editor.IIdentifiedSingleEditOperation[] = []

    for (let line = startLine; line <= endLine; line++) {
      const lineContent = model.getLineContent(line)
      if (direction === 'in') {
        edits.push({
          range: new monaco.Range(line, 1, line, 1),
          text: '  ',
          forceMoveMarkers: true,
        })
      } else {
        if (lineContent.startsWith('  ')) {
          edits.push({
            range: new monaco.Range(line, 1, line, 3),
            text: '',
            forceMoveMarkers: true,
          })
        } else if (lineContent.startsWith('\t')) {
          edits.push({
            range: new monaco.Range(line, 1, line, 2),
            text: '',
            forceMoveMarkers: true,
          })
        }
      }
    }

    if (edits.length > 0) {
      ed.executeEdits('latex-format-indent', edits)
      ed.focus()
    }
  }

  const applyHeading = (level: 'normal' | 'section' | 'subsection' | 'subsubsection' | 'paragraph' | 'subparagraph') => {
    const ed = editorRef.current
    if (!ed) return
    const model = ed.getModel()
    if (!model) return
    const sel = ed.getSelection()
    if (!sel) return

    const headingCommands: Record<string, string | null> = {
      normal: null,
      section: '\\section',
      subsection: '\\subsection',
      subsubsection: '\\subsubsection',
      paragraph: '\\paragraph',
      subparagraph: '\\subparagraph',
    }

    const cmd = headingCommands[level]
    if (!cmd) {
      // Normal: no special LaTeX wrapper, do nothing for now
      return
    }

    const selectedText = model.getValueInRange(sel)
    const text = selectedText && selectedText.length > 0 ? selectedText : 'Title'
    const insertText = `${cmd}{${text}}\n\n`

    ed.executeEdits('latex-format-heading', [
      {
        range: sel,
        text: insertText,
        forceMoveMarkers: true,
      },
    ])
    ed.focus()
  }

  const loadProject = async (retryCount = 0) => {
    const maxRetries = 3
    const retryDelay = 2000 // 2 seconds
    
    try {
      const headers = await getAuthHeaders()
      // Load project info first
      const projectResponse = await apiFetch(`/api/projects/${projectId}`, { headers })
      if (!projectResponse.ok) {
        if (projectResponse.status === 429) {
          if (retryCount < maxRetries) {
            toast({
              title: "Rate limit exceeded",
              description: `Waiting ${retryDelay / 1000} seconds before retry...`,
              variant: "default"
            })
            await new Promise(resolve => setTimeout(resolve, retryDelay))
            return loadProject(retryCount + 1)
          }
          toast({
            title: "Rate limit exceeded",
            description: "Too many requests. Please wait a few moments and refresh the page.",
            variant: "destructive"
          })
          return
        }
        if (projectResponse.status === 404) {
          toast({
            title: "Project not found",
            description: "This project does not exist or has been deleted",
            variant: "destructive"
          })
          navigate('/paper-studios')
          return
        }
        throw new Error(`Failed to load project: ${projectResponse.status}`)
      }
      
      const projectData = await projectResponse.json()
      if (projectData.project?.title) {
        setProjectTitle(projectData.project.title)
      }
      
      // Load main.tex content with retry logic
      const loadMainTex = async (retry = 0): Promise<void> => {
        const response = await apiFetch(`/api/projects/${projectId}/files/main.tex`, { headers })
        if (!response.ok) {
          if (response.status === 429) {
            if (retry < maxRetries) {
              await new Promise(resolve => setTimeout(resolve, retryDelay))
              return loadMainTex(retry + 1)
            }
            toast({
              title: "Rate limit exceeded",
              description: "Too many requests. Please wait a few moments.",
              variant: "destructive"
            })
            return
          }
          if (response.status === 404) {
            // main.tex doesn't exist yet - create empty file
            const defaultContent = String.raw`\documentclass{article}
\usepackage[utf8]{inputenc}
\usepackage{graphicx}

\title{${projectData.project?.title || 'Untitled Document'}}
\author{Your Name}
\date{\today}

\begin{document}

\maketitle

\section{Introduction}

Your content here.

\end{document}`
            setContent(defaultContent)
            setCurrentFileName('main.tex')
            lastSavedContentRef.current = defaultContent
            
            // Try to create the file
            try {
              const createResponse = await apiFetch(`/api/projects/${projectId}/files/main.tex`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', ...headers },
                body: JSON.stringify({ content: defaultContent }),
              })
              if (!createResponse.ok) {
                console.warn('Failed to create main.tex file')
              }
            } catch (createError) {
              console.warn('Error creating main.tex:', createError)
            }
            return
          }
          const errorText = await response.text()
          console.error('Failed to load main.tex:', response.status, errorText)
          throw new Error(`Failed to load file: ${response.status}`)
        }
        const data = await response.json()
        const loadedContent = data.content || ''
        setContent(loadedContent)
        setCurrentFileName('main.tex')
        lastSavedContentRef.current = loadedContent // Initialize last saved content
      }
      
      await loadMainTex()
    } catch (error: any) {
      console.error('Error loading project:', error)
      toast({
        title: "Error",
        description: error.message || "Could not load project",
        variant: "destructive"
      })
      // Navigate back to projects if it's a critical error
      if (error.message?.includes('not found') || error.message?.includes('404')) {
        setTimeout(() => navigate('/paper-studios'), 2000)
      }
    } finally {
      setLoading(false)
    }
  }

  const loadFiles = async (retryCount = 0) => {
    if (!projectId) return
    const maxRetries = 3
    const retryDelay = 2000
    
    setFilesLoading(true)
    try {
      const headers = await getAuthHeaders()
      const response = await apiFetch(`/api/projects/${projectId}`, { headers })
      if (!response.ok) {
        if (response.status === 429 && retryCount < maxRetries) {
          await new Promise(resolve => setTimeout(resolve, retryDelay))
          return loadFiles(retryCount + 1)
        }
        if (response.status === 429) {
          console.warn('Rate limit exceeded when loading files, will retry later')
          return
        }
        throw new Error('Failed to load files')
      }
      const data = await response.json()
      const fileList = data.files || []
      
      // Load URLs for image files and organize into folders
      const filesWithUrls = await Promise.all(
        fileList.map(async (fileName: string) => {
          const isImage = /\.(jpg|jpeg|png|gif|svg)$/i.test(fileName)
          let url = undefined
          if (isImage) {
            try {
              const urlResponse = await apiFetch(`/api/projects/${projectId}/files/${fileName}/url`, { headers })
              if (urlResponse.ok) {
                const urlData = await urlResponse.json()
                url = urlData.url
              } else if (urlResponse.status === 429) {
                // Skip URL loading if rate limited, file will still show
                console.warn(`Rate limited when loading URL for ${fileName}`)
              }
            } catch (e) {
              // Silent fail for URL loading
            }
          }
          return {
            name: fileName,
            type: isImage ? 'image' as const : 'file' as const,
            url,
          }
        })
      )
      setFiles(filesWithUrls)
    } catch (error: any) {
      console.error('Failed to load files:', error)
      if (error.message?.includes('429')) {
        toast({
          title: "Rate limit exceeded",
          description: "Please wait a moment and refresh",
          variant: "destructive"
        })
      }
    } finally {
      setFilesLoading(false)
    }
  }

  const extractOutline = () => {
    if (!content) {
      setOutline([])
      return
    }

    const lines = content.split('\n')
    const flatItems: OutlineItem[] = []
    
    lines.forEach((line, index) => {
      // Match section commands - handle whitespace and optional star
      // Matches: \section{Title}, \section*{Title}, \subsection{Title}, etc.
      // Also handles commands with optional arguments like \section[Short]{Long}
      const sectionRegex = /^\s*\\(section|subsection|subsubsection|paragraph|subparagraph)\*?\s*(?:\[[^\]]*\])?\s*\{(.+?)\}/
      const sectionMatch = sectionRegex.exec(line.trim())
      
      if (sectionMatch) {
        const [, command, title] = sectionMatch
        let level = 1
        if (command === 'subsection') {
          level = 2
        } else if (command === 'subsubsection') {
          level = 3
        } else if (command === 'paragraph') {
          level = 4
        } else if (command === 'subparagraph') {
          level = 5
        }
        
        // Clean up title - remove extra whitespace and LaTeX commands
        let cleanTitle = title.trim()
        // Remove common LaTeX formatting commands from title
        cleanTitle = cleanTitle.replace(/\\textbf\{([^}]+)\}/g, '$1')
        cleanTitle = cleanTitle.replace(/\\textit\{([^}]+)\}/g, '$1')
        cleanTitle = cleanTitle.replace(/\\emph\{([^}]+)\}/g, '$1')
        cleanTitle = cleanTitle.replace(/\\text\{([^}]+)\}/g, '$1')
        
        flatItems.push({
          level,
          title: cleanTitle,
          line: index + 1,
          expanded: level === 1, // Top-level sections expanded by default
        })
      }
    })
    
    // Build hierarchical structure
    const hierarchicalItems: OutlineItem[] = []
    const stack: OutlineItem[] = []
    
    flatItems.forEach((item) => {
      // Pop items from stack that are at same or higher level
      while (stack.length > 0 && (stack.at(-1)?.level ?? 0) >= item.level) {
        stack.pop()
      }
      
      if (stack.length === 0) {
        // Top-level item
        hierarchicalItems.push(item)
        stack.push(item)
      } else {
        // Child item
        const parent = stack.at(-1)
        if (parent) {
          parent.children ??= []
          parent.children.push(item)
          stack.push(item)
        }
      }
    })
    
    setOutline(hierarchicalItems)
  }

  const toggleOutlineItem = (item: OutlineItem) => {
    setOutline(prev => {
      const updateItem = (items: OutlineItem[]): OutlineItem[] => {
        return items.map(i => {
          if (i.line === item.line && i.title === item.title) {
            return { ...i, expanded: !i.expanded }
          }
          if (i.children) {
            return { ...i, children: updateItem(i.children) }
          }
          return i
        })
      }
      return updateItem(prev)
    })
  }

  const renderOutlineItem = (item: OutlineItem, depth: number = 0): React.ReactNode => {
    const hasChildren = item.children && item.children.length > 0
    const isExpanded = item.expanded !== false
    const indent = depth * 16

    return (
      <div key={`${item.line}-${item.title}`}>
        <button
          type="button"
          className="w-full flex items-center gap-1 px-2 py-1 hover:bg-muted/30 cursor-pointer text-sm text-foreground group text-left"
          style={{ paddingLeft: `${indent + 4}px` }}
          onClick={(e) => {
            e.stopPropagation()
            if (hasChildren) {
              toggleOutlineItem(item)
            } else {
              navigateToLine(item.line)
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              if (hasChildren) {
                toggleOutlineItem(item)
              } else {
                navigateToLine(item.line)
              }
            }
          }}
          title={item.title}
        >
          {hasChildren ? (
            <ChevronDown
              className={`h-3 w-3 text-muted-foreground flex-shrink-0 transition-transform ${
                isExpanded ? '' : '-rotate-90'
              }`}
            />
          ) : (
            <div className="h-3 w-3 flex-shrink-0" />
          )}
          <span className="truncate flex-1 text-sm" style={{ maxWidth: '180px' }}>
            {item.title.length > 25 ? `${item.title.substring(0, 25)}...` : item.title}
          </span>
        </button>
        {hasChildren && isExpanded && (
          <div>
            {item.children!.map((child) => renderOutlineItem(child, depth + 1))}
          </div>
        )}
      </div>
    )
  }

  const handleAutoSave = async (options?: { reason?: 'compile' | 'manual' | 'auto' }) => {
    if (!projectId || !content || !currentFileName) return
    
    // Skip if content hasn't changed
    if (content === lastSavedContentRef.current) {
      setIsSaving(false)
      return
    }
    
    setIsSaving(true)
    const contentToSave = content // Capture current content
    const fileNameToSave = currentFileName // Capture current file name
    
    try {
      const headers = await getAuthHeaders()
      const response = await apiFetch(`/api/projects/${projectId}/files/${fileNameToSave}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ content: contentToSave }),
      })

      if (response.status === 429) {
        // Rate limit exceeded - retry after delay
        console.warn('Rate limit exceeded, will retry in 2 seconds')
        setTimeout(() => {
          if (contentToSave === content) {
            handleAutoSave()
          }
        }, 2000)
        setIsSaving(false)
        return
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        if (errorData.error?.includes('rate limit') || errorData.error?.includes('Rate limit')) {
          console.warn('Rate limit exceeded, will retry in 2 seconds')
          setTimeout(() => {
            if (contentToSave === content) {
              handleAutoSave()
            }
          }, 2000)
          setIsSaving(false)
          return
        }
        throw new Error(errorData.error || 'Save failed')
      }

      // Success - update last saved content
      lastSavedContentRef.current = contentToSave
      // For a short window, ignore realtime update events that likely originate
      // from this same save call to avoid redundant reloads.
      ignoreRealtimeUntilRef.current = Date.now() + 2000
      setIsSaving(false)
    } catch (error: any) {
      setIsSaving(false)

      // For compile-triggered saves, fail fast so compile can stop and show an error.
      if (options?.reason === 'compile') {
        throw error
      }

      // Background/keyboard auto-saves: retry on transient errors.
      if (error.message?.includes('rate limit') || error.message?.includes('429')) {
        console.warn('Auto-save rate limited, will retry in 2 seconds')
        setTimeout(() => {
          if (contentToSave === content) {
            handleAutoSave({ reason: 'auto' })
          }
        }, 2000)
      } else if (error.message?.includes('Failed to fetch') || error.message?.includes('network')) {
        // Network error - retry after 1 second
        setTimeout(() => {
          if (contentToSave === content) {
            handleAutoSave({ reason: 'auto' })
          }
        }, 1000)
      }
    }
  }

  const validateFile = (file: File): string | null => {
    const isImage = /\.(jpg|jpeg|png|gif|svg)$/i.test(file.name)
    const isLaTeXFile = /\.(tex|cls|sty|bib)$/i.test(file.name)
    
    if (!isImage && !isLaTeXFile) {
      return "Only images (JPG, PNG, GIF, SVG) and LaTeX files (TEX, CLS, STY, BIB) are allowed"
    }
    
    if (file.size > 10 * 1024 * 1024) {
      return "Maximum file size is 10MB"
    }
    
    return null
  }

  const uploadFile = async (file: File) => {
    if (!projectId) return

    const error = validateFile(file)
    if (error) {
      toast({
        title: "Invalid file",
        description: error,
        variant: "destructive"
      })
      return
    }

    setUploading(true)
    setUploadProgress(prev => ({ ...prev, [file.name]: 0 }))

    try {
      const headers = await getAuthHeaders()
      const formData = new FormData()
      formData.append('file', file)

      const response = await apiFetch(`/api/projects/${projectId}/upload-file`, {
        method: 'POST',
        headers,
        body: formData,
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Upload failed')
      }

      setUploadProgress(prev => ({ ...prev, [file.name]: 100 }))
      
      toast({
        title: "Upload successful",
        description: `${file.name} uploaded successfully`
      })

      await loadFiles()
    } catch (error: any) {
      toast({
        title: "Upload failed",
        description: error.message || "Could not upload file",
        variant: "destructive"
      })
    } finally {
      setUploading(false)
      setTimeout(() => {
        setUploadProgress(prev => {
          const newProgress = { ...prev }
          delete newProgress[file.name]
          return newProgress
        })
      }, 1000)
    }
  }

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || [])
    for (const file of files) {
      await uploadFile(file)
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragOver(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragOver(false)
  }

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragOver(false)

    const droppedFiles = Array.from(e.dataTransfer.files)
    for (const file of droppedFiles) {
      await uploadFile(file)
    }
  }

  const handleDeleteFile = async (fileName: string) => {
    if (!projectId) return
    if (!confirm(`Are you sure you want to delete ${fileName}?`)) return

    try {
      const headers = await getAuthHeaders()
      const response = await apiFetch(`/api/projects/${projectId}/files/${fileName}`, {
        method: 'DELETE',
        headers,
      })

      if (!response.ok) throw new Error('Delete failed')

      toast({
        title: "File deleted",
        description: `${fileName} deleted successfully`
      })

      await loadFiles()
    } catch (error: any) {
      toast({
        title: "Delete failed",
        description: error.message || "Could not delete file",
        variant: "destructive"
      })
    }
  }

  const handleRenameFile = async () => {
    if (!projectId || !renameFileName.trim()) return
    
    const newFileName = renameFileName.endsWith('.tex') ? renameFileName : `${renameFileName}.tex`
    
    if (newFileName === 'main.tex') {
      toast({
        title: "Cannot rename",
        description: "main.tex cannot be renamed",
        variant: "destructive"
      })
      return
    }

    try {
      const headers = await getAuthHeaders()
      // Get current file content
      const getResponse = await apiFetch(`/api/projects/${projectId}/files/main.tex`, { headers })
      if (!getResponse.ok) throw new Error('Failed to get file content')
      const { content } = await getResponse.json()

      // Create new file with new name
      const createResponse = await apiFetch(`/api/projects/${projectId}/files/${newFileName}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ content }),
      })

      if (!createResponse.ok) throw new Error('Failed to create renamed file')

      // Delete old file
      await handleDeleteFile('main.tex')

      toast({
        title: "File renamed",
        description: `main.tex renamed to ${newFileName}`
      })

      setShowRenameDialog(false)
      setRenameFileName('')
      await loadFiles()
    } catch (error: any) {
      toast({
        title: "Rename failed",
        description: error.message || "Could not rename file",
        variant: "destructive"
      })
    }
  }

  const handleRenameProject = async () => {
    if (!projectId || !renameProjectTitleInput.trim()) return
    try {
      const headers = await getAuthHeaders()
      const response = await apiFetch(`/api/projects/${projectId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ title: renameProjectTitleInput.trim() }),
      })
      if (!response.ok) throw new Error('Failed to rename project')
      setProjectTitle(renameProjectTitleInput.trim())
      setShowRenameProjectDialog(false)
      setRenameProjectTitleInput('')
      toast({ title: 'Renamed', description: 'Project name updated.' })
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Could not rename project',
        variant: 'destructive',
      })
    }
  }

  const handleDownloadFile = async () => {
    if (!projectId) return

    try {
      const headers = await getAuthHeaders()
      const response = await apiFetch(`/api/projects/${projectId}/files/main.tex`, { headers })
      if (!response.ok) {
        if (response.status === 429) {
          toast({
            title: "Rate limit exceeded",
            description: "Please wait a moment and try again",
            variant: "destructive"
          })
          return
        }
        throw new Error('Failed to download file')
      }
      
      const { content } = await response.json()
      
      // Create blob and download
      const blob = new Blob([content], { type: 'text/plain' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'main.tex'
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)

      toast({
        title: "Downloaded",
        description: "main.tex downloaded successfully"
      })
    } catch (error: any) {
      toast({
        title: "Download failed",
        description: error.message || "Could not download file",
        variant: "destructive"
      })
    }
  }

  const handleShare = () => {
    setShowShareDialog(true)
  }

  const _copyProjectLink = async () => {
    const url = window.location.href
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(url)
        toast({ title: "Link copied", description: "Project link copied to clipboard" })
      } else {
        toast({ title: "Copy failed", description: "Could not copy link", variant: "destructive" })
      }
    } catch {
      toast({ title: "Copy failed", description: "Could not copy link", variant: "destructive" })
    }
  }

  const handleShareInvite = async () => {
    const emails = shareInviteEmail.split(/[\s,]+/).map((e) => e.trim()).filter(Boolean)
    if (emails.length === 0) {
      toast({ title: "Enter email", description: "Add at least one email address", variant: "destructive" })
      return
    }
    if (!projectId) return
    setShareInviteLoading(true)
    try {
      const headers = await getAuthHeaders()
      const roleValue = shareInviteRole.toLowerCase()
      for (const email of emails) {
        const res = await apiFetch(`/api/projects/${projectId}/invite`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({ email, role: roleValue }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          const desc = [data.message, data.error].filter(Boolean).join(' ') || 'Could not send invitation'
          toast({ title: 'Invite failed', description: desc, variant: 'destructive' })
          break
        }

        if (data.userAlreadyExists === false) {
          // User doesn't exist yet: focus the message on account creation,
          // and don't also show the generic "invitation created/sent" to avoid confusion.
          toast({
            title: 'User does not have an account',
            description: `We sent ${email} an invitation to create a PaperStudio account and join this project.`,
          })
        } else {
          if (data.emailSent) {
            toast({
              title: 'Invitation sent',
              description: `An email was sent to ${email}. They can accept from the link or from Invitations on the Projects page.`,
            })
          } else if (data.invitationCreated) {
            toast({
              title: 'Invitation created',
              description:
                data.message ||
                `Invitation created for ${email}. Share the link if email failed.`,
            })
          }
        }
      }
      if (emails.length > 0) setShareInviteEmail('')
    } catch (e) {
      toast({ title: 'Error', description: 'Could not send invitation', variant: 'destructive' })
    } finally {
      setShareInviteLoading(false)
    }
  }

  const handleDownloadPdf = async () => {
    if (!projectId) return
    if (!pdfUrl) {
      toast({ title: "No PDF yet", description: "Compile your document to download PDF", variant: "destructive" })
      return
    }
    try {
      const headers = await getAuthHeaders()
      const response = await apiFetch(`/api/projects/${projectId}/pdf`, { headers })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        throw new Error(data.message || data.error || 'Failed to download PDF')
      }
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'document.pdf'
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      toast({ title: "Download started", description: "PDF is downloading" })
    } catch (error: any) {
      toast({
        title: "Download failed",
        description: error.message || "Could not download PDF",
        variant: "destructive",
      })
    }
  }

  const _handleDownloadWord = async () => {
    if (!projectId) return
    try {
      const headers = await getAuthHeaders()
      const response = await apiFetch(`/api/projects/${projectId}/export/docx`, { headers })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        throw new Error(data.message || data.error || 'Failed to export Word')
      }
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'document.docx'
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      toast({ title: "Download started", description: "Word document is downloading" })
    } catch (error: any) {
      toast({
        title: "Word export failed",
        description: error.message || "Could not export as Word. Ensure Pandoc is installed on the server.",
        variant: "destructive",
      })
    }
  }

  const insertImageCode = (fileName: string) => {
    // LaTeX snippet for this image
    const imageCode = String.raw`\includegraphics[width=0.8\textwidth]{${fileName}}`

    // Only copy the snippet to the clipboard (do not modify editor content)
    if (navigator && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      void navigator.clipboard.writeText(imageCode).catch(() => {
        // Clipboard failures are non‑fatal; ignore silently
      })
    }

    toast({
      title: "Image syntax copied",
      description: "LaTeX \\includegraphics code copied to clipboard"
    })
  }

  const handleCreateNewFile = async () => {
    if (!projectId || !newFileName.trim()) return
    
    const fileName = newFileName.endsWith('.tex') ? newFileName : `${newFileName}.tex`
    // Default content for new LaTeX files
    const defaultContent = String.raw`\documentclass[12pt]{article}
\usepackage[utf8]{inputenc}
\usepackage{graphicx}

\title{${fileName.replace('.tex', '')}}
\author{}
\date{\today}

\begin{document}

\maketitle

% Add your content here

\end{document}`

    try {
      const headers = await getAuthHeaders()
      // Create the file with default content
      const response = await apiFetch(`/api/projects/${projectId}/files/${fileName}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ content: defaultContent }),
      })

      if (!response.ok) throw new Error('Failed to create file')

      // Load the file content into the editor
      const getResponse = await apiFetch(`/api/projects/${projectId}/files/${fileName}`, { headers })
      if (getResponse.ok) {
        const fileData = await getResponse.json()
        setContent(fileData.content || defaultContent)
        setCurrentFileName(fileName) // Set the current file name
        
        // Switch to editor view if currently in PDF-only view
        if (layoutMode === 'pdf') {
          setLayoutMode('split')
        }
      }

      toast({
        title: "File created",
        description: `${fileName} created and opened in editor`
      })

      setShowNewFileDialog(false)
      setNewFileName('')
      await loadFiles()
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Could not create file",
        variant: "destructive"
      })
    }
  }

  const handleCreateNewFolder = async () => {
    if (!projectId || !newFolderName.trim()) return
    
    // For now, folders are just a naming convention (e.g., "folder/file.tex")
    // We'll create a placeholder file to represent the folder
    const folderPath = `${newFolderName}/.gitkeep`
    
    try {
      const headers = await getAuthHeaders()
      const response = await apiFetch(`/api/projects/${projectId}/files/${folderPath}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ content: '' }),
      })

      if (!response.ok) throw new Error('Failed to create folder')

      toast({
        title: "Folder created",
        description: `${newFolderName} created successfully`
      })

      setShowNewFolderDialog(false)
      setNewFolderName('')
      await loadFiles()
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Could not create folder",
        variant: "destructive"
      })
    }
  }

  const handleLoadFile = async (fileName: string) => {
    if (!projectId) return
    
    try {
      const headers = await getAuthHeaders()
      const response = await apiFetch(`/api/projects/${projectId}/files/${fileName}`, { headers })
      if (!response.ok) {
        if (response.status === 404) {
          toast({
            title: "File not found",
            description: `${fileName} does not exist`,
            variant: "destructive"
          })
        } else {
          throw new Error('Failed to load file')
        }
        return
      }
      
      const fileData = await response.json()
      setContent(fileData.content || '')
      setCurrentFileName(fileName)
      lastSavedContentRef.current = fileData.content || ''
      
      toast({
        title: "File loaded",
        description: `${fileName} opened in editor`
      })
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Could not load file",
        variant: "destructive"
      })
    }
  }

  const handleCompile = async () => {
    // Ensure latest editor content is saved before compiling.
    // Compile always performs an automatic save first, regardless of save mode.
    try {
      toast({
        title: 'Saving before compile…',
        description: 'Saving your latest changes before compiling.',
      })
      await handleAutoSave({ reason: 'compile' })
    } catch (error: any) {
      const message = error?.message || 'Could not save before compile.'
      toast({
        title: 'Save failed',
        description: message,
        variant: 'destructive',
      })
      setCompileError((prev) => prev || message)
      return
    }

    setCompiling(true)
    setCompileError(null)
    try {
      const headers = await getAuthHeaders()
      // Include the current file name as query parameter if it's not main.tex
      const compileUrl = currentFileName && currentFileName !== 'main.tex'
        ? `/api/projects/${projectId}/compile?entryFile=${encodeURIComponent(currentFileName)}`
        : `/api/projects/${projectId}/compile`
      const response = await apiFetch(compileUrl, {
        method: 'POST',
        headers,
      })
      
      const responseText = await response.text()
      
      if (!response.ok) {
        let errorData: any = {}
        try {
          errorData = JSON.parse(responseText)
        } catch (parseError) {
          errorData = { message: responseText || `Server error: ${response.status}` }
        }
        const logText = errorData.log || errorData.message || `Compilation failed: ${response.status}`
        setCompileError(logText)
        throw new Error(errorData.message || errorData.log || `Compilation failed: ${response.status}`)
      }
      
      let data: any
      try {
        data = JSON.parse(responseText)
      } catch (parseError) {
        setCompileError(`Invalid response format: ${responseText.substring(0, 200)}`)
        throw new Error(`Invalid response format: ${responseText.substring(0, 100)}`)
      }
      
      if (data.success && data.pdfUrl) {
        setPdfUrl(data.pdfUrl)
        setCompileError(null)
        // If user is in editor-only mode, switch to split so the PDF is visible
        setLayoutMode((prev) => (prev === 'editor' ? 'split' : prev))

        toast({
          title: "Compilation successful",
          description: "PDF generated successfully"
        })
      } else {
        const errorMessage = data.log || data.message || 'Compilation failed'
        setCompileError(errorMessage)
        throw new Error(errorMessage)
      }
    } catch (error: any) {
      console.error('Compilation error:', error)
      setCompileError((prev) => prev || error.message || 'Could not compile LaTeX. Make sure pdflatex is installed.')
      toast({
        title: "Compilation failed",
        description: error.message || "Could not compile LaTeX. Make sure pdflatex is installed.",
        variant: "destructive"
      })
    } finally {
      setCompiling(false)
    }
  }

  /** Find the line number in the editor that contains the given text (e.g. from PDF selection). */
  const findLineForText = (selectedText: string): number | null => {
    const editor = editorRef.current
    const model = editor?.getModel()
    if (!model) return null
    const full = model.getValue()
    const trimmed = selectedText.trim()
    if (!trimmed) return null
    // Try exact match first
    let idx = full.indexOf(trimmed)
    if (idx !== -1) {
      return full.substring(0, idx).split('\n').length
    }
    // Try matching with any whitespace (PDF may split differently)
    const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$0').replace(/\s+/g, '\\s+')
    const regex = new RegExp(escaped)
    const match = full.match(regex)
    if (match?.index != null) {
      return full.substring(0, match.index).split('\n').length
    }
    return null
  }

  const handlePdfSelectText = (selectedText: string) => {
    const line = findLineForText(selectedText)
    if (line != null) {
      navigateToLine(line)
    } else {
      toast({
        title: 'Text not found',
        description: 'Selected text could not be found in the source.',
        variant: 'destructive',
      })
    }
  }

  const sendFloatingChatMessage = async () => {
    const trimmed = floatingChatInput.trim()
    if (!trimmed || floatingChatTyping) return
    const userMessage = { role: 'user' as const, content: trimmed }
    const updatedMessages = [...floatingChatMessages, userMessage]
    setFloatingChatMessages(updatedMessages)
    setFloatingChatInput('')
    setFloatingChatTyping(true)
    try {
      const userGeminiApiKey = getActiveGeminiApiKey()
      if (!userGeminiApiKey) {
        toast({
          title: 'Add your Gemini API key',
          description: 'Go to Settings → API settings and save a Gemini API key before using the assistant.',
          variant: 'destructive',
        })
        setFloatingChatTyping(false)
        return
      }

      const headers = await getAuthHeaders()
      const conversationHistory = updatedMessages.map((m) => ({ role: m.role, content: m.content }))
      const response = await apiFetch('/api/chatbot/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          message: trimmed,
          conversationHistory,
          apiPreference: 'user_only',
          userGeminiApiKey,
        }),
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.message || data.error || 'Failed to get response')
      }
      if (data.success && data.response != null) {
        setFloatingChatMessages((prev) => [...prev, { role: 'assistant', content: data.response }])
      } else {
        throw new Error('Invalid response')
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Something went wrong'
      setFloatingChatMessages((prev) => [
        ...prev,
        { role: 'assistant', content: `Sorry, I couldn't respond: ${message}` },
      ])
      toast({ title: 'Assistant error', description: message, variant: 'destructive' })
    } finally {
      setFloatingChatTyping(false)
    }
  }

  const _sendFloatingChatWithMessage = async (message: string) => {
    const trimmed = message.trim()
    if (!trimmed || floatingChatTyping) return
    const userMessage = { role: 'user' as const, content: trimmed }
    const updatedMessages = [...floatingChatMessages, userMessage]
    setFloatingChatMessages(updatedMessages)
    setFloatingChatTyping(true)
    try {
      const userGeminiApiKey = getActiveGeminiApiKey()
      if (!userGeminiApiKey) {
        toast({
          title: 'Add your Gemini API key',
          description: 'Go to Settings → API settings and save a Gemini API key before using the assistant.',
          variant: 'destructive',
        })
        setFloatingChatTyping(false)
        return
      }

      const headers = await getAuthHeaders()
      const conversationHistory = updatedMessages.map((m) => ({ role: m.role, content: m.content }))
      const response = await apiFetch('/api/chatbot/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          message: trimmed,
          conversationHistory,
          apiPreference: 'user_only',
          userGeminiApiKey,
        }),
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.message || data.error || 'Failed to get response')
      }
      if (data.success && data.response != null) {
        setFloatingChatMessages((prev) => [...prev, { role: 'assistant', content: data.response }])
      } else {
        throw new Error('Invalid response')
      }
    } catch (err: unknown) {
      const errMessage = err instanceof Error ? err.message : 'Something went wrong'
      setFloatingChatMessages((prev) => [
        ...prev,
        { role: 'assistant', content: `Sorry, I couldn't respond: ${errMessage}` },
      ])
      toast({ title: 'Assistant error', description: errMessage, variant: 'destructive' })
    } finally {
      setFloatingChatTyping(false)
    }
  }

  // Reference unused handlers so TS noUnusedLocals is satisfied (reserved for future UI)
  void [_copyProjectLink, _handleDownloadWord, _sendFloatingChatWithMessage]

  /** Extract LaTeX code from AI response (```latex ... ``` or ``` ... ```) */
  const extractLatexFromResponse = (response: string): string => {
    const s = response.trim()
    const latexBlock = s.match(/```(?:latex)?\s*([\s\S]*?)```/i)
    if (latexBlock) return latexBlock[1].trim()
    return s
  }

  const handleCtrlKPanelSubmit = async () => {
    const ed = editorRef.current
    const model = ed?.getModel()
    const selection = ed?.getSelection()
    const selectedText = selection && model ? model.getValueInRange(selection) : ''
    const instruction = ctrlKPanelInstruction.trim() || 'improve or fix'
    const codeFence = '```'
    const prompt = selectedText
      ? `Quick edit. Request: ${instruction}. Return only the revised LaTeX code, no explanation. Use ${codeFence}latex ... ${codeFence} if needed.\n\nSelected code:\n${codeFence}latex\n${selectedText}\n${codeFence}`
      : `Quick edit. Request: ${instruction}. Return only the LaTeX code, no explanation. Use ${codeFence}latex ... ${codeFence} if needed.`
    if (selection) {
      setCtrlKPanelSelection({
        startLineNumber: selection.startLineNumber,
        startColumn: selection.startColumn,
        endLineNumber: selection.endLineNumber,
        endColumn: selection.endColumn,
      })
    } else {
      const pos = ed?.getPosition()
      if (pos) {
        setCtrlKPanelSelection({
          startLineNumber: pos.lineNumber,
          startColumn: pos.column,
          endLineNumber: pos.lineNumber,
          endColumn: pos.column,
        })
      } else setCtrlKPanelSelection(null)
    }
    setCtrlKPanelError(null)
    setCtrlKPanelOriginalText(selectedText)
    setCtrlKPanelStatus('loading')
    try {
      const userGeminiApiKey = getActiveGeminiApiKey()
      if (!userGeminiApiKey) {
        toast({
          title: 'Add your Gemini API key',
          description: 'Go to Settings → API settings and save a Gemini API key before using the assistant.',
          variant: 'destructive',
        })
        setCtrlKPanelStatus('input')
        return
      }

      const headers = await getAuthHeaders()
      const response = await apiFetch('/api/chatbot/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          message: prompt,
          conversationHistory: [],
          apiPreference: 'user_only',
          userGeminiApiKey,
        }),
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.message || data.error || 'Failed to get response')
      }
      if (data.success && data.response != null) {
        setCtrlKPanelResult(data.response)
        setCtrlKPanelStatus('result')
      } else {
        throw new Error('Invalid response')
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Something went wrong'
      setCtrlKPanelError(message)
      setCtrlKPanelStatus('input')
      toast({ title: 'Assistant error', description: message, variant: 'destructive' })
    }
  }

  const handleCtrlKAccept = () => {
    const ed = editorRef.current
    if (!ed || !ctrlKPanelSelection) return
    const text = extractLatexFromResponse(ctrlKPanelResult)
    const range = new monaco.Range(
      ctrlKPanelSelection.startLineNumber,
      ctrlKPanelSelection.startColumn,
      ctrlKPanelSelection.endLineNumber,
      ctrlKPanelSelection.endColumn
    )
    ed.executeEdits('ctrl-k-accept', [{ range, text }])
    setCtrlKPanelOpen(false)
    setCtrlKPanelStatus('input')
    setCtrlKPanelResult('')
    setCtrlKPanelOriginalText('')
    setCtrlKPanelSelection(null)
    setCtrlKPanelInstruction('')
    toast({ title: 'Applied', description: 'Suggested code applied to editor.' })
  }

  const handleCtrlKReject = () => {
    setCtrlKPanelOpen(false)
    setCtrlKPanelStatus('input')
    setCtrlKPanelResult('')
    setCtrlKPanelOriginalText('')
    setCtrlKPanelSelection(null)
    setCtrlKPanelInstruction('')
  }

  /** Extract body (and optional preamble) for Formatted View */
  const getDocumentParts = (latex: string): { preamble: string; body: string } => {
    const docStart = latex.indexOf('\\begin{document}')
    if (docStart === -1) return { preamble: '', body: latex }
    return {
      preamble: latex.slice(0, docStart).trim(),
      body: latex.slice(docStart).trim(),
    }
  }

  /** Convert LaTeX to simple HTML for Formatted View (enhanced) */
  const latexToFormattedHtml = (latex: string, includePreamble = false): string => {
    if (!latex) return ''
    const { preamble, body } = getDocumentParts(latex)
    let s = includePreamble ? preamble + '\n\n' + body : body

    // Remove line comments (rest of line after %)
    s = s.replace(/(?<!\\)%.*$/gm, '')

    // ---- Block environments (before stripping \begin/\end) ----
    s = s.replace(/\\begin\s*\{\s*abstract\s*\}([\s\S]*?)\\end\s*\{\s*abstract\s*\}/gi, '<div class="abstract-block my-4 p-4 rounded-lg bg-muted/30 border-l-4 border-primary/50"><p class="text-sm font-medium text-muted-foreground uppercase tracking-wide mb-2">Abstract</p><div class="italic text-foreground">$1</div></div>')
    s = s.replace(/\\begin\s*\{\s*figure\s*\*?\}([\s\S]*?)\\end\s*\{\s*figure\s*\*?\}/gi, '<figure class="my-4 p-4 rounded-lg bg-muted/20 border border-border">$1</figure>')
    s = s.replace(/\\begin\s*\{\s*table\s*\*?\}([\s\S]*?)\\end\s*\{\s*table\s*\*?\}/gi, '<figure class="my-4 overflow-x-auto rounded-lg bg-muted/20 border border-border">$1</figure>')
    s = s.replace(/\\caption\s*\{([^}]*)\}/g, '<figcaption class="mt-2 text-sm text-muted-foreground">$1</figcaption>')
    s = s.replace(/\\begin\s*\{\s*equation\s*\*?\}([\s\S]*?)\\end\s*\{\s*equation\s*\*?\}/gi, '<div class="equation-block my-4 py-3 px-4 rounded bg-muted/40 font-mono text-sm overflow-x-auto">\\[$1\\]</div>')
    s = s.replace(/\\begin\s*\{\s*align\s*\*?\}([\s\S]*?)\\end\s*\{\s*align\s*\*?\}/gi, '<div class="equation-block my-4 py-3 px-4 rounded bg-muted/40 font-mono text-sm overflow-x-auto">$1</div>')
    s = s.replace(/\\\[([\s\S]*?)\\\]/g, '<div class="equation-block my-3 py-2 px-3 rounded bg-muted/30 font-mono text-sm">$1</div>')
    s = s.replace(/\\\(([\s\S]*?)\\\)/g, '<span class="inline-math font-mono text-sm bg-muted/30 px-1 rounded">$1</span>')

    // ---- Headings ----
    s = s.replace(/\\section\*?\{([^}]*)\}/g, '<h2 class="formatted-h2">$1</h2>')
    s = s.replace(/\\subsection\*?\{([^}]*)\}/g, '<h3 class="formatted-h3">$1</h3>')
    s = s.replace(/\\subsubsection\*?\{([^}]*)\}/g, '<h4 class="formatted-h4">$1</h4>')
    s = s.replace(/\\paragraph\*?\{([^}]*)\}/g, '<p class="formatted-paragraph font-semibold mt-3 mb-1">$1</p>')
    s = s.replace(/\\subparagraph\*?\{([^}]*)\}/g, '<p class="formatted-subparagraph font-medium mt-2 mb-1 text-sm">$1</p>')

    // ---- Title / author (IEEE-style and plain) ----
    s = s.replace(/\\title\*?\{([^}]*)\}/g, '<h1 class="formatted-title">$1</h1>')
    s = s.replace(/\\author\*?\{([^}]*)\}/g, '<div class="formatted-author text-muted-foreground">$1</div>')
    s = s.replace(/\\date\*?\{([^}]*)\}/g, '<p class="formatted-date text-sm text-muted-foreground">$1</p>')
    s = s.replace(/\\maketitle\s*/g, '')
    // IEEE author blocks: treat as author line
    s = s.replace(/\\IEEEauthorblockN\s*\{([^}]*)\}/g, '<span class="font-medium">$1</span>')
    s = s.replace(/\\IEEEauthorblockA\s*\{([^}]*)\}/g, '<span class="text-muted-foreground text-sm">$1</span>')
    s = s.replace(/\\and\s*/g, '<span class="mx-2">|</span>')
    s = s.replace(/\\shortstack\s*\{([^}]*)\}/g, (_, inner) => inner.replace(/\s*\\\\\s*/g, '<br/>'))

    // ---- Inline formatting ----
    s = s.replace(/\\textbf\*?\{([^}]*)\}/g, '<strong>$1</strong>')
    s = s.replace(/\\textit\*?\{([^}]*)\}/g, '<em>$1</em>')
    s = s.replace(/\\emph\*?\{([^}]*)\}/g, '<em>$1</em>')
    s = s.replace(/\\texttt\*?\{([^}]*)\}/g, '<code class="formatted-code">$1</code>')
    s = s.replace(/\\url\s*\{([^}]*)\}/g, '<a href="$1" class="text-primary underline break-all" target="_blank" rel="noopener">$1</a>')
    s = s.replace(/\\href\s*\{([^}]*)\}\s*\{([^}]*)\}/g, '<a href="$1" class="text-primary underline" target="_blank" rel="noopener">$2</a>')

    // ---- Citations and refs ----
    s = s.replace(/\\cite\s*\{([^}]*)\}/g, '<sup class="formatted-cite">[$1]</sup>')
    s = s.replace(/\\ref\s*\{([^}]*)\}/g, '<span class="formatted-ref text-muted-foreground">??</span>')
    s = s.replace(/\\label\s*\{([^}]*)\}/g, '')

    // ---- Lists ----
    s = s.replace(/\\begin\s*\{\s*itemize\s*\}/gi, '<ul class="formatted-ul">')
    s = s.replace(/\\end\s*\{\s*itemize\s*\}/gi, '</ul>')
    s = s.replace(/\\begin\s*\{\s*enumerate\s*\}/gi, '<ol class="formatted-ol">')
    s = s.replace(/\\end\s*\{\s*enumerate\s*\}/gi, '</ol>')
    s = s.replace(/\\begin\s*\{\s*description\s*\}/gi, '<dl class="formatted-dl">')
    s = s.replace(/\\end\s*\{\s*description\s*\}/gi, '</dl>')
    s = s.replace(/\\item\s*\[([^\]]*)\]\s*\{([^}]*)\}/g, '<dt class="font-medium">$1</dt><dd class="ml-4 mb-2">$2</dd>')
    s = s.replace(/\\item\s+/g, '<li class="formatted-li">')

    // ---- Index terms / keywords ----
    s = s.replace(/\\begin\s*\{\s*keywords\s*\}([\s\S]*?)\\end\s*\{\s*keywords\s*\}/gi, '<div class="keywords-block mt-3 text-sm text-muted-foreground"><span class="font-medium">Index Terms—</span>$1</div>')
    s = s.replace(/\\begin\s*\{\s*IEEEkeywords\s*\}([\s\S]*?)\\end\s*\{\s*IEEEkeywords\s*\}/gi, '<div class="keywords-block mt-3 text-sm text-muted-foreground"><span class="font-medium">Index Terms—</span>$1</div>')

    // ---- Remove remaining \begin...\end and common commands ----
    s = s.replace(/\\begin\s*\{[^}]*\}/g, '')
    s = s.replace(/\\end\s*\{[^}]*\}/g, '')
    s = s.replace(/\\includegraphics\s*(\[[^\]]*\])?\{[^}]*\}/g, '<span class="inline-block px-3 py-2 rounded bg-muted/40 text-muted-foreground text-xs">[Image]</span>')
    s = s.replace(/\\hline/g, '')
    s = s.replace(/\\newline\s*/g, '<br/>')
    s = s.replace(/\\\\/g, '<br/>')
    s = s.replace(/\\quad/g, ' ')
    s = s.replace(/\\qquad/g, '  ')
    s = s.replace(/~/g, ' ')
    s = s.replace(/\\noindent\s*/g, '')

    // ---- Paragraphs: double newline -> </p><p> ----
    s = s.trim()
    const paras = s.split(/\n\s*\n/)
    s = paras.map((p) => {
      const t = p.trim()
      if (!t) return ''
      if (/^<(h[1-6]|div|ul|ol|figure|table|dl)/i.test(t) || t.startsWith('<span class="formatted-cite">')) return t
      return `<p class="formatted-p">${t}</p>`
    }).filter(Boolean).join('\n')

    return s
  }

  const navigateToLine = (lineNumber: number) => {
    if (!editorRef.current) {
      toast({
        title: "Editor not ready",
        description: "Please wait for the editor to load",
        variant: "destructive"
      })
      return
    }

    try {
      const editor = editorRef.current
      const model = editor.getModel()
      
      if (!model) {
        toast({
          title: "Error",
          description: "Editor model not available",
          variant: "destructive"
        })
        return
      }

      // Validate line number
      const lineCount = model.getLineCount()
      if (lineNumber < 1 || lineNumber > lineCount) {
        toast({
          title: "Invalid line",
          description: `Line ${lineNumber} is out of range (1-${lineCount})`,
          variant: "destructive"
        })
        return
      }

      // Navigate to the line
      editor.setPosition({ lineNumber, column: 1 })
      editor.revealLineInCenter(lineNumber)
      editor.focus()

      // Highlight the line briefly
      const monaco = (window as any).monaco
      if (monaco) {
        const decorations = editor.deltaDecorations(
          [],
          [
            {
              range: new monaco.Range(lineNumber, 1, lineNumber, model.getLineMaxColumn(lineNumber)),
              options: {
                isWholeLine: true,
                className: 'bg-yellow-200 dark:bg-yellow-900/30',
                stickiness: monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
              },
            },
          ]
        )

        // Remove highlight after 2 seconds
        setTimeout(() => {
          if (editorRef.current) {
            editorRef.current.deltaDecorations(decorations, [])
          }
        }, 2000)
      }
    } catch (error: any) {
      console.error('Navigation error:', error)
      toast({
        title: "Navigation failed",
        description: error.message || "Could not navigate to line",
        variant: "destructive"
      })
    }
  }

  // Register LaTeX language for syntax highlighting
  useEffect(() => {
    // Register LaTeX language if not already registered
    if (!monaco.languages.getLanguages().some(lang => lang.id === 'latex')) {
      monaco.languages.register({ id: 'latex' })
      
      // Define LaTeX language configuration
      monaco.languages.setMonarchTokensProvider('latex', {
        tokenizer: {
          root: [
            // Comments - lines starting with %
            [/%.*$/, 'comment'],
            
            // LaTeX commands - \command or \command{arg}
            [/\\[a-zA-Z@]+/, {
              cases: {
                '@default': 'keyword',
                // Sectioning commands
                '\\part|\\chapter|\\section|\\subsection|\\subsubsection|\\paragraph|\\subparagraph': 'type',
                // Document structure
                '\\documentclass|\\begin|\\end|\\usepackage|\\input|\\include': 'keyword',
                // Text formatting
                '\\textbf|\\textit|\\emph|\\text|\\texttt|\\textsc|\\textsf': 'string',
                // Math mode
                '\\frac|\\sqrt|\\sum|\\int|\\prod|\\lim': 'number',
                // References
                '\\ref|\\label|\\cite|\\pageref': 'type',
                // Special commands
                '\\LaTeX|\\TeX': 'string',
              }
            }],
            
            // Math mode delimiters
            [/\$\$/, 'number'],
            [/\$/, 'number'],
            [/\\\[/, 'number'],
            [/\\\]/, 'number'],
            [/\\\(/, 'number'],
            [/\\\)/, 'number'],
            
            // Braces
            [/[{}]/, 'delimiter.bracket'],
            
            // Brackets - match [ or ]
            [/\[/, 'delimiter.array'],
            [/\]/, 'delimiter.array'],
            
            // Numbers
            [/\d+/, 'number'],
            
            // Strings in braces (arguments)
            [/[{}]/, 'delimiter.bracket'],
          ]
        }
      })
      
      // Define LaTeX language configuration
      monaco.languages.setLanguageConfiguration('latex', {
        comments: {
          lineComment: '%'
        },
        brackets: [
          ['{', '}'],
          ['[', ']'],
          ['(', ')']
        ],
        autoClosingPairs: [
          { open: '{', close: '}' },
          { open: '[', close: ']' },
          { open: '(', close: ')' },
          { open: '"', close: '"' },
          { open: "'", close: "'" }
        ],
        surroundingPairs: [
          { open: '{', close: '}' },
          { open: '[', close: ']' },
          { open: '(', close: ')' },
          { open: '"', close: '"' },
          { open: "'", close: "'" }
        ]
      })

      // Register LaTeX snippet completion provider
      monaco.languages.registerCompletionItemProvider('latex', {
        triggerCharacters: ['\\', '{', '['],
        provideCompletionItems: (model, position) => {
          const word = model.getWordUntilPosition(position)
          const range = {
            startLineNumber: position.lineNumber,
            endLineNumber: position.lineNumber,
            startColumn: word.startColumn,
            endColumn: word.endColumn
          }
          
          // Helper function to create snippet suggestions with range
          const createSnippet = (label: string, insertText: string, documentation: string) => ({
            label,
            kind: monaco.languages.CompletionItemKind.Snippet,
            insertText,
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            documentation,
            range,
            detail: 'LaTeX snippet'
          })
          
          return {
            suggestions: [
              // Document structure
              createSnippet('\\section', '\\section{${1:Title}}\n${0}', 'Section heading'),
              createSnippet('\\subsection', '\\subsection{${1:Title}}\n${0}', 'Subsection heading'),
              createSnippet('\\subsubsection', '\\subsubsection{${1:Title}}\n${0}', 'Subsubsection heading'),
              createSnippet('\\begin...\\end', '\\begin{${1:env}}\n\t${0}\n\\end{${1:env}}', 'Generic begin/end environment'),
              // Figures
              createSnippet('\\begin{figure}', '\\begin{figure}[${1|h,tbp,htbp|}]\n\t\\centering\n\t\\includegraphics[width=${2|0.5,0.8,1.0|}\\textwidth]{${3:figure.png}}\n\t\\caption{${4:Caption}}\n\t\\label{fig:${5:label}}\n\\end{figure}', 'Figure environment with image'),
              // Tables
              createSnippet('\\begin{table}', '\\begin{table}[${1|h,tbp,htbp|}]\n\t\\centering\n\t\\begin{tabular}{${2:|c|c|}}\n\t\t\\hline\n\t\t${3:Header 1} & ${4:Header 2} \\\\\n\t\t\\hline\n\t\t${5:Value 1} & ${6:Value 2} \\\\\n\t\t\\hline\n\t\\end{tabular}\n\t\\caption{${7:Caption}}\n\t\\label{tab:${8:label}}\n\\end{table}', 'Table environment'),
              // Math
              createSnippet('\\begin{equation}', '\\begin{equation}\n\t${1:E = mc^2}\n\\end{equation}', 'Numbered equation'),
              createSnippet('\\begin{align}', '\\begin{align}\n\t${1:a + b} &= ${2:c} \\\\\n\t${3:d + e} &= ${4:f}\n\\end{align}', 'Aligned equations'),
              createSnippet('\\begin{cases}', '\\begin{cases}\n\t${1:a}, & \\text{if ${2:condition 1}} \\\\\n\t${3:b}, & \\text{if ${4:condition 2}}\n\\end{cases}', 'Cases environment'),
              // Lists
              createSnippet('\\begin{itemize}', '\\begin{itemize}\n\t\\item ${1:First item}\n\t\\item ${2:Second item}\n\t\\item ${0:Third item}\n\\end{itemize}', 'Bullet list'),
              createSnippet('\\begin{enumerate}', '\\begin{enumerate}\n\t\\item ${1:First item}\n\t\\item ${2:Second item}\n\t\\item ${0:Third item}\n\\end{enumerate}', 'Numbered list'),
              // Theorems
              createSnippet('\\begin{theorem}', '\\begin{theorem}\n\t${0:Your theorem statement here.}\n\\end{theorem}', 'Theorem environment'),
              createSnippet('\\begin{proof}', '\\begin{proof}\n\t${0:Your proof here.}\n\\end{proof}', 'Proof environment'),
              // Inline formatting
              createSnippet('\\textbf', '\\textbf{${1:text}}', 'Bold text'),
              createSnippet('\\textit', '\\textit{${1:text}}', 'Italic text'),
              createSnippet('\\emph', '\\emph{${1:text}}', 'Emphasized text'),
              // Math inline
              createSnippet('$...$', '$${1:a^2 + b^2 = c^2}$', 'Inline math'),
              createSnippet('\\[...\\]', '\\[\n\t${1:a^2 + b^2 = c^2}\n\\]', 'Display math'),
              // Document metadata
              createSnippet('\\title', '\\title{${1:Paper title}}\n\\author{${2:First Author} \\and ${3:Second Author}}\n\\date{$\\today$}\n\n\\maketitle', 'Title, author, and date'),
              createSnippet('\\begin{abstract}', '\\begin{abstract}\n\t${0:Your abstract goes here. Summarise your problem, method, and results.}\n\\end{abstract}', 'Abstract environment'),
              // References
              createSnippet('\\ref', '\\ref{${1:label}}', 'Reference to label'),
              createSnippet('\\label', '\\label{${1|fig:,tab:,eq:,sec:|}${2:label}}', 'Label for referencing'),
              createSnippet('\\cite', '\\cite{${1:key}}', 'Citation')
            ]
          }
        }
      })
    }
  }, [])

  const handleEditorDidMount = (editor: editor.IStandaloneCodeEditor) => {
    editorRef.current = editor
    
    // Update cursor position and line count for status bar
    const updateStatusBar = () => {
      const pos = editor.getPosition()
      const model = editor.getModel()
      if (pos) {
        setCursorPosition({ line: pos.lineNumber, column: pos.column })
      }
      if (model) {
        setLineCount(model.getLineCount())
      }
    }
    
    // Listen to cursor position changes
    editor.onDidChangeCursorPosition(() => {
      updateStatusBar()
    })
    
    // Listen to content changes for line count
    editor.onDidChangeModelContent(() => {
      updateStatusBar()
    })
    
    // Initial update
    updateStatusBar()
    
    // VS Code-like keyboard shortcuts
    // Ctrl+S / Cmd+S is already handled globally for compilation
    
    // Add VS Code-like command palette shortcut (Ctrl+Shift+P / Cmd+Shift+P)
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyP, () => {
      // Could open a command palette in the future
      toast({
        title: "Command Palette",
        description: "Command palette coming soon!",
      })
    })
    
    // Add VS Code-like find shortcut (Ctrl+F / Cmd+F)
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyF, () => {
      editor.getAction('actions.find')?.run()
    })
    
    // Add VS Code-like replace shortcut (Ctrl+H / Cmd+H)
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyH, () => {
      editor.getAction('editor.action.startFindReplaceAction')?.run()
    })
    
    // Add VS Code-like go to line shortcut (Ctrl+G / Cmd+G)
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyG, () => {
      editor.getAction('editor.action.gotoLine')?.run()
    })
    
    // Add VS Code-like format document shortcut (Shift+Alt+F / Shift+Option+F)
    editor.addCommand(monaco.KeyMod.Shift | monaco.KeyMod.Alt | monaco.KeyCode.KeyF, () => {
      editor.getAction('editor.action.formatDocument')?.run()
    })
    
    // Add VS Code-like toggle comment shortcut (Ctrl+/ / Cmd+/)
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Slash, () => {
      editor.getAction('editor.action.commentLine')?.run()
    })
    
    // Add VS Code-like duplicate line shortcut (Shift+Alt+Down / Shift+Option+Down)
    editor.addCommand(monaco.KeyMod.Shift | monaco.KeyMod.Alt | monaco.KeyCode.DownArrow, () => {
      editor.getAction('editor.action.copyLinesDownAction')?.run()
    })
    
    // Add VS Code-like move line up shortcut (Alt+Up / Option+Up)
    editor.addCommand(monaco.KeyMod.Alt | monaco.KeyCode.UpArrow, () => {
      editor.getAction('editor.action.moveLinesUpAction')?.run()
    })
    
    // Add VS Code-like move line down shortcut (Alt+Down / Option+Down)
    editor.addCommand(monaco.KeyMod.Alt | monaco.KeyCode.DownArrow, () => {
      editor.getAction('editor.action.moveLinesDownAction')?.run()
    })
    
    // Add VS Code-like delete line shortcut (Ctrl+Shift+K / Cmd+Shift+K)
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyK, () => {
      editor.getAction('editor.action.deleteLines')?.run()
    })
    
    // Add VS Code-like select all occurrences shortcut (Ctrl+Shift+L / Cmd+Shift+L)
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyL, () => {
      editor.getAction('editor.action.selectHighlights')?.run()
    })
    
    // Add VS Code-like add cursor above shortcut (Ctrl+Alt+Up / Cmd+Option+Up)
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Alt | monaco.KeyCode.UpArrow, () => {
      editor.getAction('editor.action.insertCursorAbove')?.run()
    })
    
    // Add VS Code-like add cursor below shortcut (Ctrl+Alt+Down / Cmd+Option+Down)
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Alt | monaco.KeyCode.DownArrow, () => {
      editor.getAction('editor.action.insertCursorBelow')?.run()
    })

    // ---- App-specific shortcuts ----
    
    // Save (Ctrl+Shift+S / Cmd+Shift+S) - trigger auto-save (Ctrl+S is Section)
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyS, () => {
      handleAutoSave({ reason: 'manual' })
      toast({
        title: "Saving...",
        description: "Document is being saved",
      })
    })

    // Compile (Ctrl+Enter / Cmd+Enter)
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      if (!compiling) {
        handleCompile()
      }
    })

    // ---- LaTeX formatting shortcuts (toggle: apply once, apply again to undo) ----
    // Helper: find range of \textbf{...} or \textit{...} or \emph{...} that contains the given position (for unwrap when cursor inside)
    const findEnclosingInlineCommand = (
      mod: editor.ITextModel,
      pos: { lineNumber: number; column: number },
      commandRegex: RegExp
    ): monaco.Range | null => {
      const lineNum = pos.lineNumber
      const col = pos.column
      const lineContent = mod.getLineContent(lineNum)
      const beforeCursor = lineContent.substring(0, col - 1)
      const re = new RegExp(commandRegex.source + '\\s*\\{', 'g')
      const lastMatch = [...beforeCursor.matchAll(re)].pop()
      if (!lastMatch) return null
      const startCol = lastMatch.index! + 1
      const openBraceCol = startCol + lastMatch[0].length
      const startOffset = mod.getOffsetAt({ lineNumber: lineNum, column: openBraceCol })
      const maxLines = Math.min(lineNum + 20, mod.getLineCount())
      let text = ''
      for (let L = lineNum; L <= maxLines; L++) {
        const start = L === lineNum ? openBraceCol : 1
        const end = mod.getLineMaxColumn(L)
        text += mod.getValueInRange({ startLineNumber: L, startColumn: start, endLineNumber: L, endColumn: end })
        if (L < maxLines) text += '\n'
      }
      let depth = 1
      let endOffset = -1
      for (let i = 0; i < text.length; i++) {
        if (text[i] === '{') depth++
        else if (text[i] === '}') {
          depth--
          if (depth === 0) {
            endOffset = i
            break
          }
        }
      }
      if (endOffset < 0) return null
      const endPos = mod.getPositionAt(startOffset + endOffset + 1)
      const cursorOffset = mod.getOffsetAt(pos)
      if (cursorOffset < startOffset || cursorOffset > startOffset + endOffset) return null
      return new monaco.Range(lineNum, startCol, endPos.lineNumber, endPos.column)
    }

    // Bold: \textbf{...} (Ctrl+B / Cmd+B) — toggle: if already \textbf{...}, unwrap
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyB, () => {
      const selection = editor.getSelection()
      const model = editor.getModel()
      if (!selection || !model) return
      let range: monaco.IRange = selection
      let selectedText = model.getValueInRange(selection)
      // If selection doesn't match full \textbf{...}, try expanding to enclosing \textbf{...} when cursor is inside
      let boldMatch = selectedText.match(/^\\textbf\*?\{([\s\S]*)\}$/)
      if (!boldMatch && (selectedText === '' || !selectedText.trim())) {
        const enclosing = findEnclosingInlineCommand(model, selection.getStartPosition(), /\\textbf/)
        if (enclosing) {
          range = enclosing
          selectedText = model.getValueInRange(enclosing)
          boldMatch = selectedText.match(/^\\textbf\*?\{([\s\S]*)\}$/)
        }
      }
      if (boldMatch) {
        editor.executeEdits('latex-bold-undo', [{ range, text: boldMatch[1] }])
      } else if (selectedText) {
        editor.executeEdits('latex-bold', [{ range: selection, text: `\\textbf{${selectedText}}` }])
      } else {
        editor.executeEdits('latex-bold', [{ range: selection, text: '\\textbf{}' }])
        editor.setPosition({ lineNumber: selection.startLineNumber, column: selection.startColumn + 9 })
      }
      editor.focus()
    })

    // Italic: \textit{...} (Ctrl+I / Cmd+I) — toggle: if already \textit{...} or \emph{...}, unwrap
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyI, () => {
      const selection = editor.getSelection()
      const model = editor.getModel()
      if (!selection || !model) return
      let range: monaco.IRange = selection
      let selectedText = model.getValueInRange(selection)
      const italicRegex = /\\(?:textit|emph)/
      let italicMatch = selectedText.match(/^\\(textit|emph)\*?\{([\s\S]*)\}$/)
      if (!italicMatch && (selectedText === '' || !selectedText.trim())) {
        const enclosing = findEnclosingInlineCommand(model, selection.getStartPosition(), italicRegex)
        if (enclosing) {
          range = enclosing
          selectedText = model.getValueInRange(enclosing)
          italicMatch = selectedText.match(/^\\(textit|emph)\*?\{([\s\S]*)\}$/)
        }
      }
      if (italicMatch) {
        editor.executeEdits('latex-italic-undo', [{ range, text: italicMatch[2] }])
      } else if (selectedText) {
        editor.executeEdits('latex-italic', [{ range: selection, text: `\\textit{${selectedText}}` }])
      } else {
        editor.executeEdits('latex-italic', [{ range: selection, text: '\\textit{}' }])
        editor.setPosition({ lineNumber: selection.startLineNumber, column: selection.startColumn + 9 })
      }
      editor.focus()
    })

    // Section: \section{...} (Ctrl+S / Cmd+S) — toggle: if already \section{...}, unwrap to title
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      const selection = editor.getSelection()
      const model = editor.getModel()
      if (!selection || !model) return
      const selectedText = model.getValueInRange(selection).trim()
      const sectionMatch = selectedText.match(/^\\section\*?\{([\s\S]*)\}\s*$/)
      if (sectionMatch) {
        editor.executeEdits('latex-section-undo', [{ range: selection, text: sectionMatch[1] }])
      } else {
        const text = selectedText || 'Section Title'
        editor.executeEdits('latex-section', [{ range: selection, text: `\\section{${text}}\n\n` }])
      }
      editor.focus()
    })

    // Equation: \[...\] (Ctrl+E / Cmd+E) — toggle: if already \[...\], unwrap
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyE, () => {
      const selection = editor.getSelection()
      const model = editor.getModel()
      if (!selection || !model) return
      const selectedText = model.getValueInRange(selection)
      const eqMatch = selectedText.match(/^\\\[\s*([\s\S]*?)\s*\\\]\s*$/)
      if (eqMatch) {
        editor.executeEdits('latex-equation-undo', [{ range: selection, text: eqMatch[1].trim() ? eqMatch[1].trim() : '' }])
      } else if (selectedText) {
        editor.executeEdits('latex-equation', [{ range: selection, text: `\\[\n${selectedText}\n\\]` }])
      } else {
        editor.executeEdits('latex-equation', [{ range: selection, text: '\\[\n\n\\]' }])
        const pos = editor.getPosition()
        if (pos) editor.setPosition({ lineNumber: pos.lineNumber - 1, column: 1 })
      }
      editor.focus()
    })

    // Itemize (Ctrl+U / Cmd+U) — toggle: if current line is \begin{itemize} and next lines are \item + \end{itemize}, remove block
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyU, () => {
      const selection = editor.getSelection()
      const model = editor.getModel()
      if (!selection || !model) return
      const line = selection.startLineNumber
      const lineCount = model.getLineCount()
      const line1 = model.getLineContent(line).replace(/\s+$/, '')
      const reItem = /^(\s*)\\begin\{itemize\}\s*$/
      const match1 = line1.match(reItem)
      if (match1 && line + 2 <= lineCount) {
        const line2 = model.getLineContent(line + 1)
        const line3 = model.getLineContent(line + 2).replace(/\s+$/, '')
        const itemMatch = line2.match(/^(\s*)\\item\s*(.*)$/)
        if (itemMatch && /^\s*\\end\{itemize\}\s*$/.test(line3)) {
          const indent = match1[1]
          const itemContent = (itemMatch[2] || '').trimEnd()
          const range = new monaco.Range(line, 1, line + 2, model.getLineMaxColumn(line + 2))
          editor.executeEdits('latex-itemize-undo', [{ range, text: itemContent ? `${indent}${itemContent}` : indent }])
          editor.focus()
          return
        }
      }
      const lineText = model.getLineContent(line)
      const indent = lineText.match(/^\s*/)?.[0] || ''
      editor.executeEdits('latex-itemize', [{
        range: new monaco.Range(line, 1, line, lineText.length + 1),
        text: `${indent}\\begin{itemize}\n${indent}  \\item \n${indent}\\end{itemize}`,
      }])
      editor.setPosition({ lineNumber: line + 1, column: indent.length + 6 })
      editor.focus()
    })

    // Toggle comment (Ctrl+/ already exists, but ensure it works)
    // Already added above, but adding a note that it's available

    // Go to beginning/end of line (Home/End) - Monaco handles this by default
    // Ctrl+L / Cmd+L — open assistant chat; pass selected text as input when there is selection
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyL, () => {
      const sel = editor.getSelection()
      const model = editor.getModel()
      const selectedText = sel && model ? model.getValueInRange(sel) : ''
      if (selectedText) {
        setFloatingChatInput(selectedText)
        focusChatInputOnOpenRef.current = true
      }
      setChatOpen(true)
    })
    // Ctrl+K / Cmd+K — open Quick Edit panel; show selected text as context above input
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyK, () => {
      const sel = editor.getSelection()
      const model = editor.getModel()
      const selectedText = sel && model ? model.getValueInRange(sel) : ''
      setCtrlKPanelOriginalText(selectedText)
      setCtrlKPanelInstruction('')
      setCtrlKPanelError(null)
      setCtrlKPanelResult('')
      setCtrlKPanelStatus('input')
      setCtrlKPanelOpen(true)
    })
    // Alt+L / Option+L — select current line
    editor.addCommand(monaco.KeyMod.Alt | monaco.KeyCode.KeyL, () => {
      const selection = editor.getSelection()
      if (!selection) return
      const model = editor.getModel()
      if (!model) return
      const line = selection.startLineNumber
      const lineText = model.getLineContent(line)
      editor.setSelection(new monaco.Range(line, 1, line, lineText.length + 1))
    })

    // Context menu: Quick Edit (Ctrl+K) and Add to Chat (Ctrl+L)
    editor.addAction({
      id: 'paperstudio.quickEdit',
      label: 'Quick Edit (Ctrl+K)',
      contextMenuGroupId: '1_modification',
      run: () => {
        const sel = editor.getSelection()
        const model = editor.getModel()
        const selectedText = sel && model ? model.getValueInRange(sel) : ''
        setCtrlKPanelInstruction(selectedText)
        setCtrlKPanelOpen(true)
      },
    })
    editor.addAction({
      id: 'paperstudio.addToChat',
      label: 'Add to Chat (Ctrl+L)',
      contextMenuGroupId: '1_modification',
      run: () => {
        const sel = editor.getSelection()
        const model = editor.getModel()
        const selectedText = sel && model ? model.getValueInRange(sel) : ''
        if (selectedText) {
          setFloatingChatInput(selectedText)
          focusChatInputOnOpenRef.current = true
        }
        setChatOpen(true)
      },
    })

    // Undo/Redo (Ctrl+Z / Ctrl+Y) - Monaco handles these by default
    // But we can add explicit handlers if needed

    // Select all (Ctrl+A) - Monaco handles this by default
  }

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-gradient-to-br from-background to-muted/20">
        <div className="text-center space-y-4">
          <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto" />
          <p className="text-muted-foreground">Loading project...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-screen flex-col bg-background">
        {/* Top Bar - background colour with glass */}
        <div className="flex h-14 items-center border-b border-border bg-background/95 dark:bg-background/95 backdrop-blur-sm px-4 shadow-sm">
          {/* Left Section: Logo + LaTeX formats menu */}
          <div className="flex flex-1 min-w-0 items-center gap-3">
            <Link
              to="/paper-studios"
              className="flex items-center gap-2 px-2 py-1 rounded-md hover:bg-muted/50 transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30"
              aria-label="Go to projects"
            >
              <img
                src={theme === 'dark' ? Logo2 : Logo}
                alt="PaperStudio"
                className="h-8 w-auto object-contain transition-transform hover:scale-105"
              />
            </Link>
            <div className="hidden sm:flex items-center gap-2">
              {/* LaTeX formats (inline, lists, headings) */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-9 px-3 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-all duration-200 rounded-md gap-1.5"
                    title="LaTeX formats"
                  >
                    LaTeX formats
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" />
                </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-56">
                  <div className="px-2 py-1 text-xs font-semibold text-muted-foreground">
                    Inline formatting
                  </div>
                  <DropdownMenuItem onClick={() => applyInlineFormat('textbf')}>
                    <span className="flex-1">Bold</span>
                    <span className="text-[10px] text-muted-foreground ml-2">Ctrl+B</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => applyInlineFormat('textit')}>
                    <span className="flex-1">Italics</span>
                    <span className="text-[10px] text-muted-foreground ml-2">Ctrl+I</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <div className="px-2 py-1 text-xs font-semibold text-muted-foreground">
                    Lists
                  </div>
                  <DropdownMenuItem
                    onClick={() =>
                      insertSnippetAtCursor(
                        String.raw`\begin{itemize}
  \item 
\end{itemize}
`,
                      )
                    }
                  >
                    <span className="flex-1">Bullet list</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() =>
                      insertSnippetAtCursor(
                        String.raw`\begin{enumerate}
  \item 
\end{enumerate}
`,
                      )
                    }
                  >
                    <span className="flex-1">Numbered list</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <div className="px-2 py-1 text-xs font-semibold text-muted-foreground">
                    Indentation
                  </div>
                  <DropdownMenuItem onClick={() => adjustIndentation('in')}>
                    <span className="flex-1">Increase indentation</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => adjustIndentation('out')}>
                    <span className="flex-1">Decrease indentation</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <div className="px-2 py-1 text-xs font-semibold text-muted-foreground">
                    Paragraph styles
                  </div>
                  <DropdownMenuItem onClick={() => applyHeading('normal')}>
                    <span className="flex-1">Normal</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => applyHeading('section')}>
                    <span className="flex-1">Section</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => applyHeading('subsection')}>
                    <span className="flex-1">Subsection</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => applyHeading('subsubsection')}>
                    <span className="flex-1">Subsubsection</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => applyHeading('paragraph')}>
                    <span className="flex-1">Paragraph</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => applyHeading('subparagraph')}>
                    <span className="flex-1">Subparagraph</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              {/* LaTeX snippets (common environments & templates) */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-9 px-3 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-all duration-200 rounded-md gap-1.5"
                    title="LaTeX snippets"
                  >
                    LaTeX snippets
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" />
                </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-72 max-h-80 overflow-y-auto">
                  <div className="px-2 py-1 text-xs font-semibold text-muted-foreground">
                    Figures & tables
                  </div>
                  <DropdownMenuItem
                    onClick={() =>
                      insertSnippetAtCursor(
                        String.raw`\begin{figure}[htbp]
  \centering
  \includegraphics[width=0.8\textwidth]{figure.png}
  \caption{Caption}
  \label{fig:label}
\end{figure}
`,
                      )
                    }
                  >
                    <div className="flex flex-col">
                      <span className="flex-1">Figure environment</span>
                      <span className="mt-0.5 text-[10px] font-mono text-muted-foreground">
                        {'\\begin{figure}[htbp] ... \\end{figure}'}
                      </span>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() =>
                      insertSnippetAtCursor(
                        String.raw`\begin{table}[htbp]
  \centering
  \begin{tabular}{|c|c|}
    \hline
    Header 1 & Header 2 \\
    \hline
    Value 1 & Value 2 \\
    \hline
  \end{tabular}
  \caption{Caption}
  \label{tab:label}
\end{table}
`,
                      )
                    }
                  >
                    <div className="flex flex-col">
                      <span className="flex-1">Table environment</span>
                      <span className="mt-0.5 text-[10px] font-mono text-muted-foreground">
                        {'\\begin{table}[htbp] ... \\end{table}'}
                      </span>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() =>
                      insertSnippetAtCursor(
                        String.raw`\begin{figure*}[htbp]
  \centering
  \includegraphics[width=0.45\textwidth]{left.png}
  \hfill
  \includegraphics[width=0.45\textwidth]{right.png}
  \caption{Side-by-side figures}
  \label{fig:side-by-side}
\end{figure*}
`,
                      )
                    }
                  >
                    <div className="flex flex-col">
                      <span className="flex-1">Side‑by‑side figures</span>
                      <span className="mt-0.5 text-[10px] font-mono text-muted-foreground">
                        {'\\begin{figure*}[htbp] ... \\end{figure*}'}
                      </span>
                    </div>
                  </DropdownMenuItem>

                  <DropdownMenuSeparator />
                  <div className="px-2 py-1 text-xs font-semibold text-muted-foreground">
                    Math
                  </div>
                  <DropdownMenuItem
                    onClick={() =>
                      insertSnippetAtCursor(
                        String.raw`$ a^2 + b^2 = c^2 $`,
                      )
                    }
                  >
                    <div className="flex flex-col">
                      <span className="flex-1">Inline math</span>
                      <span className="mt-0.5 text-[10px] font-mono text-muted-foreground">
                        {'$ a^2 + b^2 = c^2 $'}
                      </span>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() =>
                      insertSnippetAtCursor(
                        String.raw`\[
  a^2 + b^2 = c^2
\]
`,
                      )
                    }
                  >
                    <div className="flex flex-col">
                      <span className="flex-1">Display math</span>
                      <span className="mt-0.5 text-[10px] font-mono text-muted-foreground">
                        {'\\[ a^2 + b^2 = c^2 \\]'}
                      </span>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() =>
                      insertSnippetAtCursor(
                        String.raw`\begin{equation}
  E = mc^2
\end{equation}
`,
                      )
                    }
                  >
                    <div className="flex flex-col">
                      <span className="flex-1">Equation</span>
                      <span className="mt-0.5 text-[10px] font-mono text-muted-foreground">
                        {'\\begin{equation} E = mc^2 \\end{equation}'}
                      </span>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() =>
                      insertSnippetAtCursor(
                        String.raw`\begin{align}
  a + b &= c \\
  d + e &= f
\end{align}
`,
                      )
                    }
                  >
                    <div className="flex flex-col">
                      <span className="flex-1">Align block</span>
                      <span className="mt-0.5 text-[10px] font-mono text-muted-foreground">
                        {'\\begin{align} ... \\end{align}'}
                      </span>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() =>
                      insertSnippetAtCursor(
                        String.raw`\begin{cases}
  a, & \text{if condition 1} \\
  b, & \text{if condition 2}
\end{cases}
`,
                      )
                    }
                  >
                    <div className="flex flex-col">
                      <span className="flex-1">Cases</span>
                      <span className="mt-0.5 text-[10px] font-mono text-muted-foreground">
                        {'\\begin{cases} ... \\end{cases}'}
                      </span>
                    </div>
                  </DropdownMenuItem>

                  <DropdownMenuSeparator />
                  <div className="px-2 py-1 text-xs font-semibold text-muted-foreground">
                    Theorems & proofs
                  </div>
                  <DropdownMenuItem
                    onClick={() =>
                      insertSnippetAtCursor(
                        String.raw`\begin{theorem}
  Your theorem statement here.
\end{theorem}
`,
                      )
                    }
                  >
                    <div className="flex flex-col">
                      <span className="flex-1">Theorem</span>
                      <span className="mt-0.5 text-[10px] font-mono text-muted-foreground">
                        {'\\begin{theorem} ... \\end{theorem}'}
                      </span>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() =>
                      insertSnippetAtCursor(
                        String.raw`\begin{proof}
  Your proof here.
\end{proof}
`,
                      )
                    }
                  >
                    <div className="flex flex-col">
                      <span className="flex-1">Proof</span>
                      <span className="mt-0.5 text-[10px] font-mono text-muted-foreground">
                        {'\\begin{proof} ... \\end{proof}'}
                      </span>
                    </div>
                  </DropdownMenuItem>

                  <DropdownMenuSeparator />
                  <div className="px-2 py-1 text-xs font-semibold text-muted-foreground">
                    Document structure
                  </div>
                  <DropdownMenuItem
                    onClick={() =>
                      insertSnippetAtCursor(
                        String.raw`\section{Introduction}
Your introduction text here.
`,
                      )
                    }
                  >
                    <div className="flex flex-col">
                      <span className="flex-1">Section + text</span>
                      <span className="mt-0.5 text-[10px] font-mono text-muted-foreground">
                        {'\\section{Introduction}'}
                      </span>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() =>
                      insertSnippetAtCursor(
                        String.raw`\subsection{Related Work}
Your related work text here.
`,
                      )
                    }
                  >
                    <div className="flex flex-col">
                      <span className="flex-1">Subsection + text</span>
                      <span className="mt-0.5 text-[10px] font-mono text-muted-foreground">
                        {'\\subsection{Related Work}'}
                      </span>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() =>
                      insertSnippetAtCursor(
                        String.raw`\title{Paper title}
\author{First Author \and Second Author}
\date{\today}

\maketitle
`,
                      )
                    }
                  >
                    <div className="flex flex-col">
                      <span className="flex-1">Title + authors</span>
                      <span className="mt-0.5 text-[10px] font-mono text-muted-foreground">
                        {'\\title{Paper title} ... \\maketitle'}
                      </span>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() =>
                      insertSnippetAtCursor(
                        String.raw`\begin{abstract}
Your abstract goes here. Summarise your problem, method, and results.
\end{abstract}
`,
                      )
                    }
                  >
                    <div className="flex flex-col">
                      <span className="flex-1">Abstract</span>
                      <span className="mt-0.5 text-[10px] font-mono text-muted-foreground">
                        {'\\begin{abstract} ... \\end{abstract}'}
                      </span>
                    </div>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {/* Center: Project Title — double-click to rename */}
          <div className="flex flex-1 min-w-0 items-center justify-center gap-3">
            <div
              className="flex items-center gap-2 px-4 py-1.5 rounded-lg bg-muted/50 border border-border cursor-text select-text"
              onDoubleClick={(e) => {
                e.preventDefault()
                setRenameProjectTitleInput(projectTitle)
                setShowRenameProjectDialog(true)
              }}
              title="Double-click to rename project"
            >
              <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
              <h1 className="text-sm font-semibold text-center truncate max-w-md text-foreground">{projectTitle}</h1>
            </div>
            {isSaving && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600 dark:text-blue-400" />
                <span className="text-xs font-medium text-blue-700 dark:text-blue-300">Saving...</span>
              </div>
            )}
          </div>

          {/* Right Section: Assist + Share + Download */}
          <div className="flex flex-1 min-w-0 items-center justify-end gap-2">
            <div className="relative">
            <Tooltip>
              <TooltipTrigger asChild>
                  <button
                    ref={assistButtonRef}
                    type="button"
                    onClick={() => setChatOpen((prev) => !prev)}
                    className="flex items-center justify-center rounded-md p-1 hover:bg-muted/60 transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30"
                    aria-label="Open assistant"
                  >
                    <img
                      src={AssistImg}
                      alt="Assist"
                      className="h-10 w-auto object-contain cursor-pointer"
                    />
                  </button>
              </TooltipTrigger>
                <TooltipContent side="bottom">Assistant</TooltipContent>
            </Tooltip>
            </div>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button 
                  variant="ghost" 
                  size="icon"
                  className="h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
                  onClick={handleShare}
                  aria-label="Share project link"
                >
                  <Share2 className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Share project link</TooltipContent>
            </Tooltip>
            <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                <Button 
                  variant="ghost" 
                      size="icon"
                      className="h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
                      aria-label="Download"
                    >
                      <Download className="h-4 w-4" />
                </Button>
                  </DropdownMenuTrigger>
              </TooltipTrigger>
                <TooltipContent side="bottom">Download</TooltipContent>
            </Tooltip>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={handleDownloadPdf}>
                  <FileText className="h-4 w-4 mr-2" />
                  PDF
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleDownloadFile}>
                  <FileText className="h-4 w-4 mr-2" />
                  .tex
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Editor + PDF Preview */}
        <div className="flex flex-1 overflow-hidden">
          {/* Left Sidebar: File Browser + Outline */}
          <div className="flex border-r bg-card/50 backdrop-blur">
            {fileBrowserOpen && (
              <div 
                ref={dropZoneRef}
                className={`w-64 flex flex-col transition-colors ${
                  dragOver ? 'bg-primary/10 border-primary' : ''
                }`}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                aria-label="File browser with drag and drop"
              >
                {/* Drag and Drop Zone */}
                {dragOver && (
                  <div className="absolute inset-0 bg-primary/5 border-2 border-dashed border-primary z-50 flex items-center justify-center">
                    <div className="text-center">
                      <Upload className="h-8 w-8 mx-auto mb-2 text-primary" />
                      <p className="text-sm font-medium">Drop files here to upload</p>
                    </div>
                  </div>
                )}

                {/* Top Half: Files */}
                <div className="h-1/2 flex flex-col border-b">
                  {/* Files Header */}
                  <div className="h-11 border-b bg-gradient-to-r from-muted/80 to-muted/40 backdrop-blur-sm flex items-center justify-between px-3 flex-shrink-0">
                    <span className="text-sm font-semibold flex items-center gap-2">
                      <FileText className="h-4 w-4 text-primary" />
                      Files
                    </span>
                    <div className="flex items-center gap-1">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 w-6 p-0"
                            disabled={uploading}
                            title="New file or folder"
                          >
                            <Plus className="h-3 w-3" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => setShowNewFileDialog(true)}>
                            <FilePlus className="mr-2 h-4 w-4" />
                            New File
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setShowNewFolderDialog(true)}>
                            <FolderPlus className="mr-2 h-4 w-4" />
                            New Folder
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploading}
                        title="Upload files"
                      >
                        <Upload className="h-3 w-3 mr-1" />
                        Upload
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 w-6 p-0"
                        onClick={() => setFileBrowserOpen(false)}
                      >
                        <ChevronRight className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>

                  {/* Files Content - Scrollable */}
                  <div className="flex-1 overflow-auto p-2 relative">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*,.tex,.cls,.sty,.bib"
                      onChange={handleFileUpload}
                      multiple
                      className="hidden"
                    />

                    {/* Upload Button (when no files) */}
                    {files.length === 0 && !filesLoading && (
                      <div className="mt-4 p-6 border-2 border-dashed border-primary/30 rounded-xl text-center bg-gradient-to-br from-muted/30 to-transparent hover:border-primary/50 transition-all duration-300">
                        <div className="flex flex-col items-center gap-3">
                          <div className="p-3 rounded-full bg-primary/10">
                            <Upload className="h-6 w-6 text-primary" />
                          </div>
                          <div>
                            <p className="text-sm font-medium mb-1">No files uploaded</p>
                            <p className="text-xs text-muted-foreground mb-3">Get started by uploading your files</p>
                          </div>
                        <Button
                          variant="outline"
                          size="sm"
                            className="text-xs font-medium hover:bg-primary hover:text-primary-foreground transition-all duration-200"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={uploading}
                        >
                            <Plus className="h-3 w-3 mr-1.5" />
                          Upload Files
                        </Button>
                          <p className="text-xs text-muted-foreground mt-2">or drag and drop files here</p>
                        </div>
                      </div>
                    )}

                    {filesLoading ? (
                      <div className="flex items-center justify-center py-4">
                        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                      </div>
                    ) : files.length > 0 ? (
                      <div className="space-y-1">
                        {/* Images Section */}
                        {files.some(f => f.type === 'image') && (
                          <div className="mb-2">
                            <div className="flex items-center gap-2 px-2 py-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                              <ImageIcon className="h-3.5 w-3.5 text-primary" />
                              Images
                            </div>
                            {files
                              .filter(f => f.type === 'image')
                              .map((file) => (
                                <div
                                  key={file.name}
                                  className="group flex items-center justify-between px-3 py-2 rounded-lg hover:bg-muted/70 transition-all duration-200 cursor-pointer border border-transparent hover:border-border/50"
                                >
                                  <div className="flex items-center gap-3 flex-1 min-w-0">
                                    {file.url ? (
                                      <div className="relative flex-shrink-0">
                                      <img
                                        src={file.url}
                                        alt={file.name}
                                          className="h-12 w-12 object-cover rounded-lg border-2 border-border shadow-sm group-hover:shadow-md transition-all duration-200"
                                        onError={(e) => {
                                          e.currentTarget.style.display = 'none'
                                        }}
                                      />
                                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/5 rounded-lg transition-colors" />
                                      </div>
                                    ) : (
                                      <div className="h-12 w-12 flex items-center justify-center bg-gradient-to-br from-muted to-muted/50 rounded-lg border-2 border-border flex-shrink-0 group-hover:from-primary/10 group-hover:to-primary/5 transition-all duration-200">
                                        <ImageIcon className="h-6 w-6 text-muted-foreground group-hover:text-primary transition-colors" />
                                      </div>
                                    )}
                                    <div className="flex flex-col flex-1 min-w-0">
                                    <button
                                      type="button"
                                        className="text-sm font-medium truncate cursor-pointer text-left hover:text-primary transition-colors bg-transparent border-0 p-0"
                                      onClick={() => insertImageCode(file.name)}
                                        title={`Click to copy \includegraphics{${file.name}} syntax`}
                                      tabIndex={0}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                          e.preventDefault()
                                          insertImageCode(file.name)
                                        }
                                      }}
                                    >
                                      {file.name}
                                    </button>
                                      <span className="text-xs text-muted-foreground truncate">Click to copy syntax</span>
                                  </div>
                                  </div>
                                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all duration-200">
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                          className="h-8 w-8 p-0 rounded-md hover:bg-primary/10 hover:text-primary transition-all"
                                          onClick={() => insertImageCode(file.name)}
                                        >
                                          <Plus className="h-4 w-4" />
                                        </Button>
                                      </TooltipTrigger>
                                      <TooltipContent>Copy LaTeX syntax</TooltipContent>
                                    </Tooltip>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="h-8 w-8 p-0 rounded-md hover:bg-destructive/10 hover:text-destructive transition-all"
                                    onClick={() => handleDeleteFile(file.name)}
                                  >
                                      <X className="h-4 w-4" />
                                  </Button>
                                  </div>
                                </div>
                              ))}
                          </div>
                        )}

                        {/* Other Files Section */}
                        {files.some(f => f.type !== 'image') && (
                          <div>
                            <div className="flex items-center gap-2 px-2 py-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                              <File className="h-3.5 w-3.5 text-primary" />
                              Files
                            </div>
                            {files
                              .filter(f => f.type !== 'image')
                              .map((file) => (
                                <div
                                  key={file.name}
                                  onClick={() => handleLoadFile(file.name)}
                                  className={`group flex items-center justify-between px-3 py-2 rounded-lg transition-all duration-200 cursor-pointer ${
                                    currentFileName === file.name
                                      ? 'bg-primary/10 border-2 border-primary/50 hover:bg-primary/15'
                                      : 'hover:bg-muted/70 border border-transparent hover:border-border/50'
                                  }`}
                                >
                                  <div className="flex items-center gap-3 flex-1 min-w-0">
                                    <div className={`p-1.5 rounded-md transition-colors ${
                                      currentFileName === file.name
                                        ? 'bg-primary/20'
                                        : 'bg-muted group-hover:bg-primary/10'
                                    }`}>
                                      <FileText className={`h-4 w-4 transition-colors flex-shrink-0 ${
                                        currentFileName === file.name
                                          ? 'text-primary'
                                          : 'text-muted-foreground group-hover:text-primary'
                                      }`} />
                                    </div>
                                    <span className={`text-sm font-medium truncate transition-colors ${
                                      currentFileName === file.name
                                        ? 'text-primary font-semibold'
                                        : 'group-hover:text-primary'
                                    }`} title={file.name}>
                                      {file.name}
                                    </span>
                                    {currentFileName === file.name && (
                                      <span className="text-xs px-1.5 py-0.5 rounded bg-primary/20 text-primary font-medium">
                                        Active
                                      </span>
                                    )}
                                  </div>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-8 w-8 p-0 rounded-md opacity-0 group-hover:opacity-100 hover:bg-destructive/10 hover:text-destructive transition-all duration-200"
                                    onClick={() => handleDeleteFile(file.name)}
                                  >
                                    <X className="h-4 w-4" />
                                  </Button>
                                </div>
                              ))}
                          </div>
                        )}
                      </div>
                    ) : null}

                    {/* Upload Progress */}
                    {Object.keys(uploadProgress).length > 0 && (
                      <div className="mt-3 p-3 space-y-2 border-t bg-muted/30 rounded-b-lg">
                        {Object.entries(uploadProgress).map(([fileName, progress]) => (
                          <div key={fileName} className="text-xs">
                            <div className="flex items-center justify-between mb-1.5">
                              <span className="truncate flex-1 font-medium">{fileName}</span>
                              <span className="text-primary font-semibold ml-2">{progress}%</span>
                            </div>
                            <div className="h-2 bg-muted rounded-full overflow-hidden shadow-inner">
                              <div
                                className="h-full bg-gradient-to-r from-primary to-primary/80 transition-all duration-300 rounded-full shadow-sm"
                                style={{ width: `${progress}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Bottom Half: File Outline */}
                <div className="h-1/2 flex flex-col">
                  {/* Outline Header */}
                  <div className="h-11 border-b bg-gradient-to-r from-muted/80 to-muted/40 backdrop-blur-sm flex items-center justify-between px-3 flex-shrink-0">
                    <span className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-2">
                      <LayoutGrid className="h-3.5 w-3.5" />
                      File outline
                    </span>
                  </div>

                  {/* Outline Content - Scrollable */}
                  <div className="flex-1 overflow-auto p-2">
                    {outline.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-8 text-center">
                        <div className="p-3 rounded-full bg-muted mb-3">
                          <FileText className="h-5 w-5 text-muted-foreground" />
                        </div>
                        <p className="text-xs font-medium text-muted-foreground mb-1">No sections found</p>
                        <p className="text-xs text-muted-foreground/70">Add sections to see them here</p>
                      </div>
                    ) : (
                      <div className="space-y-0.5">
                        {outline.map((item) => renderOutlineItem(item, 0))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {!fileBrowserOpen && (
              <Button
                variant="ghost"
                size="sm"
                className="absolute left-0 top-20 z-10 rounded-r-none"
                onClick={() => setFileBrowserOpen(true)}
              >
                <ChevronDown className="h-4 w-4 rotate-[-90deg]" />
              </Button>
            )}
          </div>

          {/* Resizable split: Editor | Resizer | PDF */}
          {layoutMode === 'split' && (
            <div
              ref={splitContainerRef}
              className="flex flex-1 min-w-0"
            >
              <div
                className={`relative shrink-0 flex flex-col ${theme === 'dark' ? 'bg-[#1e1e1e]' : 'bg-[#ffffff]'}`}
                style={{ width: `${editorSplitPercent}%`, minWidth: 200 }}
              >
                {/* Paper Editor / Formatted View tabs */}
                <div className="flex border-b bg-muted/30 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditorViewMode('code')}
                    className={`flex-1 py-2.5 px-4 text-sm font-medium transition-colors rounded-t-lg ${
                      editorViewMode === 'code'
                        ? 'bg-[#E07A5F] text-white'
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                    }`}
                  >
                    Paper Editor
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorViewMode('visual')}
                    className={`flex-1 py-2.5 px-4 text-sm font-medium transition-colors rounded-t-lg ${
                      editorViewMode === 'visual'
                        ? 'bg-[#E07A5F] text-white'
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                    }`}
                  >
                    Formatted View
                  </button>
                </div>
          {/* Monaco Editor or Formatted View (split) */}
              <div className="flex-1 relative min-h-0 flex flex-col">
              {/* Ctrl+K "Edit selected code" floating panel (Cursor-style) */}
              {editorViewMode === 'code' && ctrlKPanelOpen && (
                <div
                  className={`absolute top-3 left-3 right-3 z-20 rounded-lg border shadow-xl flex flex-col max-h-[70vh] ${
                    theme === 'dark'
                      ? 'bg-[#252526] border-[#3c3c3c] text-[#cccccc]'
                      : 'bg-[#f3f3f3] border-[#e0e0e0] text-[#333]'
                  }`}
                >
                  <div className="flex items-center justify-between px-3 py-2 border-b border-border/50 shrink-0">
                    <span className="text-sm font-medium">
                      {ctrlKPanelStatus === 'result' ? 'Suggested edit' : 'Quick edit'}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 shrink-0"
                      onClick={handleCtrlKReject}
                      aria-label="Close"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                  {ctrlKPanelStatus === 'input' && (
                    <div className="flex items-center gap-2 px-3 py-2 shrink-0">
                      <Input
                        placeholder="Describe edit or leave empty to improve selection..."
                        value={ctrlKPanelInstruction}
                        onChange={(e) => setCtrlKPanelInstruction(e.target.value)}
                        className="flex-1 h-8 text-xs"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleCtrlKPanelSubmit()
                          if (e.key === 'Escape') handleCtrlKReject()
                        }}
                      />
                      <Button
                        size="icon"
                        className="h-8 w-8 shrink-0 bg-primary hover:bg-primary/90"
                        onClick={() => handleCtrlKPanelSubmit()}
                        aria-label="Submit"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                  {ctrlKPanelStatus === 'loading' && (
                    <div className="flex items-center gap-2 px-3 py-4">
                      <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                      <span className="text-sm">Generating...</span>
                    </div>
                  )}
                  {ctrlKPanelStatus === 'result' && (
                    <>
                      <div className="flex-1 overflow-auto min-h-0 p-3 space-y-2">
                        {ctrlKPanelOriginalText && (
                          <div className="rounded overflow-hidden border border-red-500/40 bg-red-500/10">
                            <div className="px-2 py-1 text-[10px] font-medium text-red-600 dark:text-red-400 uppercase tracking-wide">Current</div>
                            <pre className="text-xs font-mono whitespace-pre-wrap break-words p-3 max-h-32 overflow-auto text-red-700 dark:text-red-300">
                              {ctrlKPanelOriginalText}
                            </pre>
                          </div>
                        )}
                        <div className="rounded overflow-hidden border border-green-600/40 bg-green-500/10">
                          <div className="px-2 py-1 text-[10px] font-medium text-green-700 dark:text-green-400 uppercase tracking-wide">Suggested</div>
                          <pre className="text-xs font-mono whitespace-pre-wrap break-words p-3 max-h-32 overflow-auto text-green-800 dark:text-green-200">
                            {extractLatexFromResponse(ctrlKPanelResult)}
                          </pre>
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-2 px-3 py-2 border-t border-border/50 shrink-0">
                        <Button variant="outline" size="sm" onClick={handleCtrlKReject}>
                          Reject
                        </Button>
                        <Button size="sm" className="bg-primary hover:bg-primary/90" onClick={handleCtrlKAccept}>
                          Accept Ctrl+↵
                        </Button>
                      </div>
                    </>
                  )}
                  {ctrlKPanelError && ctrlKPanelStatus === 'input' && (
                    <p className="px-3 py-1 text-xs text-destructive">{ctrlKPanelError}</p>
                  )}
                </div>
              )}
              {editorViewMode === 'code' ? (
              <Editor
                height="calc(100% - 24px)"
                defaultLanguage="latex"
                value={content}
                onChange={(value) => setContent(value || '')}
                theme={editorTheme}
                onMount={handleEditorDidMount}
                options={{
                  // Minimap disabled (code preview removed)
                  minimap: { 
                    enabled: false
                  },
                  
                  // VS Code default font settings
                  fontSize: 14,
                  fontFamily: 'Menlo, Monaco, "Courier New", monospace',
                  fontLigatures: true,
                  fontWeight: '400',
                  letterSpacing: 0.5,
                  
                  // VS Code line numbers
                  lineNumbers: 'on',
                  lineNumbersMinChars: 3,
                  lineDecorationsWidth: 10,
                  lineHeight: 22,
                  
                  // VS Code word wrap
                  wordWrap: 'on',
                  wordWrapColumn: 80,
                  wrappingIndent: 'indent',
                  
                  // VS Code rulers
                  rulers: [80, 120],
                  
                  // VS Code indentation
                  tabSize: 2,
                  insertSpaces: true,
                  detectIndentation: false,
                  trimAutoWhitespace: true,
                  
                  // VS Code formatting
                  formatOnPaste: true,
                  formatOnType: true,
                  
                  // VS Code suggestions
                  snippetSuggestions: 'top',
                  suggest: {
                    showSnippets: true,
                    showKeywords: true,
                    showClasses: true,
                    showFunctions: true,
                    showVariables: true,
                    showFields: true,
                    showMethods: true,
                    showProperties: true,
                    showEvents: true,
                    showOperators: true,
                    showUnits: true,
                    showValues: true,
                    showColors: true,
                    showFiles: true,
                    showReferences: true,
                    showFolders: true,
                    showTypeParameters: true,
                    showIssues: true,
                    showUsers: true,
                    showWords: true,
                    filterGraceful: true,
                    localityBonus: true,
                    shareSuggestSelections: false,
                    showIcons: true,
                  },
                  suggestSelection: 'first',
                  suggestOnTriggerCharacters: true,
                  acceptSuggestionOnCommitCharacter: true,
                  acceptSuggestionOnEnter: 'on',
                  tabCompletion: 'on',
                  
                  // VS Code cursor settings
                  cursorBlinking: 'blink',
                  cursorSmoothCaretAnimation: 'on',
                  cursorStyle: 'line',
                  cursorWidth: 2,
                  smoothScrolling: true,
                  
                  // VS Code selection
                  selectOnLineNumbers: true,
                  roundedSelection: false,
                  readOnly: false,
                  
                  // VS Code rendering
                  renderWhitespace: 'selection',
                  renderControlCharacters: false,
                  renderLineHighlight: 'all',
                  renderFinalNewline: 'on',
                  renderValidationDecorations: 'on',
                  
                  // VS Code scrollbar
                  scrollbar: {
                    vertical: 'auto',
                    horizontal: 'auto',
                    verticalScrollbarSize: 14,
                    horizontalScrollbarSize: 14,
                    useShadows: true,
                    verticalHasArrows: false,
                    horizontalHasArrows: false,
                    alwaysConsumeMouseWheel: true,
                  },
                  
                  // VS Code overview ruler
                  overviewRulerLanes: 3,
                  overviewRulerBorder: true,
                  
                  // VS Code bracket matching
                  matchBrackets: 'always',
                  autoClosingBrackets: 'always',
                  autoClosingQuotes: 'always',
                  autoSurround: 'languageDefined',
                  
                  // VS Code folding
                  folding: true,
                  foldingStrategy: 'auto',
                  showFoldingControls: 'mouseover',
                  unfoldOnClickAfterEndOfLine: false,
                  
                  // VS Code other settings
                  automaticLayout: true,
                  colorDecorators: true,
                  codeLens: false,
                  contextmenu: true,
                  dragAndDrop: true,
                  links: true,
                  mouseWheelZoom: false,
                  multiCursorModifier: 'ctrlCmd',
                  occurrencesHighlight: 'singleFile',
                  quickSuggestionsDelay: 10,
                  scrollBeyondLastLine: true,
                  scrollBeyondLastColumn: 5,
                  selectionHighlight: true,
                  showUnused: true,
                  stickyScroll: {
                    enabled: false
                  },
                  wordBasedSuggestions: 'matchingDocuments',
                  wordSeparators: '`~!@#$%^&*()-=+[{]}\\|;:\'",.<>/?',
                  wrappingStrategy: 'advanced',
                  
                  // VS Code accessibility
                  accessibilitySupport: 'auto',
                  ariaLabel: 'LaTeX Editor',
                  
                  // VS Code bracket pair colorization
                  bracketPairColorization: {
                    enabled: true
                  },
                  
                  // VS Code guides
                  guides: {
                    bracketPairs: true,
                    bracketPairsHorizontal: true,
                    highlightActiveIndentation: true,
                    indentation: true
                  },
                }}
                loading={
                  <div className={`flex items-center justify-center h-full ${theme === 'dark' ? 'bg-[#1e1e1e]' : 'bg-[#ffffff]'}`}>
                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                  </div>
                }
              />
              ) : (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex items-center gap-2 px-3 py-2 border-b bg-muted/20 shrink-0">
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formattedViewShowPreamble}
                      onChange={(e) => setFormattedViewShowPreamble(e.target.checked)}
                      className="rounded border-input"
                    />
                    Show document preamble
                  </label>
                </div>
                <div
                  className="flex-1 overflow-auto p-6 text-sm formatted-view max-w-none"
                  dangerouslySetInnerHTML={{ __html: latexToFormattedHtml(content, formattedViewShowPreamble) }}
                />
              </div>
              )}
              {/* Cursor-style hint bar: Ctrl+L to chat, Ctrl+K to generate */}
              {editorViewMode === 'code' && (
                <div
                  className={`absolute left-0 right-0 bottom-6 h-6 flex items-center px-3 text-xs font-mono z-10 ${
                    theme === 'dark'
                      ? 'bg-[#2d2d2d] text-[#9d9d9d] border-t border-[#3c3c3c]'
                      : 'bg-[#e8e8e8] text-[#6e6e6e] border-t border-[#d4d4d4]'
                  }`}
                >
                  <span>Ctrl+L to chat, Ctrl+K to generate</span>
                </div>
              )}
              {/* VS Code-like Status Bar */}
              <div className={`absolute bottom-0 left-0 right-0 h-6 border-t flex items-center justify-between px-4 text-xs font-mono z-10 shadow-lg ${
                theme === 'dark' 
                  ? 'bg-[#007acc] border-blue-600 text-white/90' 
                  : 'bg-[#0078d4] border-blue-500 text-white/95'
              }`}>
                <div className="flex items-center gap-4">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse"></span>
                    <span className="font-medium">LaTeX</span>
                  </span>
                  <span className="text-white/80">
                    {cursorPosition.line}:{cursorPosition.column}
                  </span>
                  <span className="text-white/70">
                    {lineCount} {lineCount === 1 ? 'line' : 'lines'}
                  </span>
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-white/70">Spaces: 2</span>
                  <span className="text-white/70">UTF-8</span>
                  <span className="text-white/70">LF</span>
                </div>
              </div>
            </div>
              </div>
              {/* Draggable resizer between editor and PDF */}
              <div
                role="separator"
                aria-label="Resize editor and PDF"
                onMouseDown={() => {
                  isDraggingSplitRef.current = true
                  document.body.style.cursor = 'col-resize'
                  document.body.style.userSelect = 'none'
                }}
                className="w-1.5 shrink-0 bg-border hover:bg-primary/20 cursor-col-resize flex items-center justify-center transition-colors group"
              >
                <div className="w-0.5 h-16 rounded-full bg-muted-foreground/40 group-hover:bg-primary/60 transition-colors" />
              </div>
              {/* PDF panel in split */}
              <div className="flex-1 min-w-[200px] border-l bg-muted/30 flex flex-col">
            <div className="h-14 border-b bg-gradient-to-r from-card/80 via-card/60 to-card/40 backdrop-blur-sm flex items-center justify-between px-4 shadow-sm">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-medium">PDF Preview</span>
              </div>
              <div className="flex items-center gap-2">
                {pdfUrl && (
                  <Badge variant="secondary" className="gap-1">
                    <CheckCircle2 className="h-3 w-3" />
                    Compiled
                  </Badge>
                )}
                <Button
                  size="sm"
                  onClick={handleCompile}
                  disabled={compiling}
                  className="h-8 px-3 bg-[#E07A5F] hover:bg-[#c96a4f] text-white gap-1.5 text-xs font-medium rounded-md"
                  title="Compile (automatically saves your work)"
                >
                  {compiling ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Compiling...
                    </>
                  ) : (
                    <>
                      <RefreshCw className="h-3.5 w-3.5" />
                      Recompile
                    </>
                  )}
                </Button>
              </div>
            </div>
            <div className="flex-1 overflow-auto relative">
              {compiling && (
                <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/80 backdrop-blur-sm">
                  <div className="flex flex-col items-center gap-2">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    <span className="text-sm font-medium">Compiling...</span>
                  </div>
                </div>
              )}
              {compileError ? (
                <div className="h-full flex flex-col p-4">
                  <div className="rounded-lg border-2 border-destructive/50 bg-destructive/5 p-4 flex flex-col gap-3">
                    <div className="flex items-center gap-2 text-destructive font-semibold">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      Compilation error
                    </div>
                    <pre className="text-xs font-mono text-foreground whitespace-pre-wrap break-words overflow-auto max-h-[50vh] p-3 rounded-md bg-muted/50 border border-border">
                      {compileError}
                    </pre>
                    <Button
                      size="sm"
                      onClick={handleCompile}
                      disabled={compiling}
                      variant="outline"
                      className="w-fit border-destructive/50 text-destructive hover:bg-destructive/10"
                    >
                      {compiling ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                      {compiling ? 'Compiling...' : 'Try again'}
                    </Button>
                  </div>
                </div>
              ) : pdfUrl ? (
                <PdfViewerWithSync
                  pdfUrl={pdfUrl}
                  onSelectText={handlePdfSelectText}
                  className="h-full w-full"
                />
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-center p-8 bg-gradient-to-br from-muted/30 via-background to-muted/20">
                  <div className="rounded-full bg-gradient-to-br from-primary/10 to-primary/5 p-8 mb-6 border border-primary/20">
                    <FileText className="h-16 w-16 text-primary/60" />
                  </div>
                  <h3 className="text-xl font-bold mb-2 bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
                    No PDF Preview
                  </h3>
                  <p className="text-sm text-muted-foreground mb-6 max-w-sm">
                    Compile your LaTeX document to generate a PDF preview
                  </p>
                  <Button 
                    onClick={handleCompile} 
                    disabled={compiling}
                    className="bg-[#E07A5F] hover:bg-[#c96a4f] text-white shadow-lg hover:shadow-xl transition-all duration-200"
                    title="Compile (automatically saves your work)"
                  >
                    {compiling ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Compiling...
                      </>
                    ) : (
                      <>
                        <Play className="mr-2 h-4 w-4" />
                        Compile Now
                      </>
                    )}
                  </Button>
                </div>
              )}
            </div>
          </div>
            </div>
          )}

          {/* PDF Preview - full width when layoutMode is pdf only */}
          {layoutMode === 'pdf' && (
            <div className="w-full border-l bg-muted/30 flex flex-col">
            <div className="h-14 border-b bg-gradient-to-r from-card/80 via-card/60 to-card/40 backdrop-blur-sm flex items-center justify-between px-4 shadow-sm">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-medium">PDF Preview</span>
              </div>
              <div className="flex items-center gap-2">
              {pdfUrl && (
                <Badge variant="secondary" className="gap-1">
                  <CheckCircle2 className="h-3 w-3" />
                  Compiled
                </Badge>
              )}
                <Button
                  size="sm"
                  onClick={handleCompile}
                  disabled={compiling}
                  className="h-8 px-3 bg-[#E07A5F] hover:bg-[#c96a4f] text-white gap-1.5 text-xs font-medium rounded-md"
                  title="Compile (automatically saves your work)"
                >
                  {compiling ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Compiling...
                    </>
                  ) : (
                    <>
                      <RefreshCw className="h-3.5 w-3.5" />
                      Recompile
                    </>
                  )}
                </Button>
            </div>
            </div>
            <div className="flex-1 overflow-auto relative">
              {compiling && (
                <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/80 backdrop-blur-sm">
                  <div className="flex flex-col items-center gap-2">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    <span className="text-sm font-medium">Compiling...</span>
                  </div>
                </div>
              )}
              {compileError ? (
                <div className="h-full flex flex-col p-4">
                  <div className="rounded-lg border-2 border-destructive/50 bg-destructive/5 p-4 flex flex-col gap-3">
                    <div className="flex items-center gap-2 text-destructive font-semibold">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      Compilation error
                    </div>
                    <pre className="text-xs font-mono text-foreground whitespace-pre-wrap break-words overflow-auto max-h-[50vh] p-3 rounded-md bg-muted/50 border border-border">
                      {compileError}
                    </pre>
                    <Button
                      size="sm"
                      onClick={handleCompile}
                      disabled={compiling}
                      variant="outline"
                      className="w-fit border-destructive/50 text-destructive hover:bg-destructive/10"
                    >
                      {compiling ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                      {compiling ? 'Compiling...' : 'Try again'}
                    </Button>
                  </div>
                </div>
              ) : pdfUrl ? (
                <PdfViewerWithSync
                  pdfUrl={pdfUrl}
                  onSelectText={handlePdfSelectText}
                  className="h-full w-full"
                />
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-center p-8 bg-gradient-to-br from-muted/30 via-background to-muted/20">
                  <div className="rounded-full bg-gradient-to-br from-primary/10 to-primary/5 p-8 mb-6 border border-primary/20">
                    <FileText className="h-16 w-16 text-primary/60" />
                  </div>
                  <h3 className="text-xl font-bold mb-2 bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
                    No PDF Preview
                  </h3>
                  <p className="text-sm text-muted-foreground mb-6 max-w-sm">
                    Compile your LaTeX document to generate a PDF preview
                  </p>
                  <Button 
                    onClick={handleCompile} 
                    disabled={compiling}
                    className="bg-[#E07A5F] hover:bg-[#c96a4f] text-white shadow-lg hover:shadow-xl transition-all duration-200"
                  >
                    {compiling ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Compiling...
                      </>
                    ) : (
                      <>
                        <Play className="mr-2 h-4 w-4" />
                        Compile Now
                      </>
                    )}
                  </Button>
                </div>
              )}
            </div>
          </div>
          )}

          {/* Editor only - full width when layoutMode is editor only */}
          {layoutMode === 'editor' && (
            <div className={theme === 'dark' ? 'w-full relative bg-[#1e1e1e]' : 'w-full relative bg-[#ffffff]'}>
            {/* Paper Editor / Formatted View tabs */}
            <div className="flex border-b bg-muted/30 shrink-0">
              <button
                type="button"
                onClick={() => setEditorViewMode('code')}
                className={`flex-1 py-2.5 px-4 text-sm font-medium transition-colors rounded-t-lg ${
                  editorViewMode === 'code'
                    ? 'bg-[#E07A5F] text-white'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                }`}
              >
                Paper Editor
              </button>
              <button
                type="button"
                onClick={() => setEditorViewMode('visual')}
                className={`flex-1 py-2.5 px-4 text-sm font-medium transition-colors rounded-t-lg ${
                  editorViewMode === 'visual'
                    ? 'bg-[#E07A5F] text-white'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                }`}
              >
                Formatted View
              </button>
            </div>
            <div className="flex-1 relative min-h-0 flex flex-col">
              {editorViewMode === 'code' && ctrlKPanelOpen && (
                <div
                  className={`absolute top-3 left-3 right-3 z-20 rounded-lg border shadow-xl flex flex-col max-h-[70vh] ${
                    theme === 'dark'
                      ? 'bg-[#252526] border-[#3c3c3c] text-[#cccccc]'
                      : 'bg-[#f3f3f3] border-[#e0e0e0] text-[#333]'
                  }`}
                >
                  <div className="flex items-center justify-between px-3 py-2 border-b border-border/50 shrink-0">
                    <span className="text-sm font-medium">
                      {ctrlKPanelStatus === 'result' ? 'Suggested edit' : 'Quick edit'}
                    </span>
                    <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={handleCtrlKReject} aria-label="Close">
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                  {ctrlKPanelStatus === 'input' && (
                    <>
                      {ctrlKPanelOriginalText && (
                        <div className="px-3 pt-2">
                          <div className="rounded-md border border-border/60 bg-muted/40 max-h-32 overflow-auto">
                            <div className="px-2 py-1 text-[10px] font-medium text-muted-foreground uppercase tracking-wide">
                              Selected code (context only)
                            </div>
                            <pre className="text-xs font-mono whitespace-pre-wrap break-words px-2 pb-2">
                              {ctrlKPanelOriginalText}
                            </pre>
                          </div>
                        </div>
                      )}
                      <div className="flex items-center gap-2 px-3 py-2 shrink-0">
                        <Input
                          placeholder="Describe edit or leave empty to improve selection..."
                          value={ctrlKPanelInstruction}
                          onChange={(e) => setCtrlKPanelInstruction(e.target.value)}
                          className="flex-1 h-8 text-xs"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleCtrlKPanelSubmit()
                            if (e.key === 'Escape') handleCtrlKReject()
                          }}
                        />
                        <Button
                          size="icon"
                          className="h-8 w-8 shrink-0 bg-primary hover:bg-primary/90"
                          onClick={() => handleCtrlKPanelSubmit()}
                          aria-label="Submit"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </Button>
                      </div>
                    </>
                  )}
                  {ctrlKPanelStatus === 'loading' && (
                    <div className="flex items-center gap-2 px-3 py-4">
                      <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                      <span className="text-sm">Generating...</span>
                    </div>
                  )}
                  {ctrlKPanelStatus === 'result' && (
                    <>
                      <div className="flex-1 overflow-auto min-h-0 p-3 space-y-2">
                        {ctrlKPanelOriginalText && (
                          <div className="rounded overflow-hidden border border-red-500/40 bg-red-500/10">
                            <div className="px-2 py-1 text-[10px] font-medium text-red-600 dark:text-red-400 uppercase tracking-wide">Current</div>
                            <pre className="text-xs font-mono whitespace-pre-wrap break-words p-3 max-h-32 overflow-auto text-red-700 dark:text-red-300">
                              {ctrlKPanelOriginalText}
                            </pre>
                          </div>
                        )}
                        <div className="rounded overflow-hidden border border-green-600/40 bg-green-500/10">
                          <div className="px-2 py-1 text-[10px] font-medium text-green-700 dark:text-green-400 uppercase tracking-wide">Suggested</div>
                          <pre className="text-xs font-mono whitespace-pre-wrap break-words p-3 max-h-32 overflow-auto text-green-800 dark:text-green-200">
                            {extractLatexFromResponse(ctrlKPanelResult)}
                          </pre>
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-2 px-3 py-2 border-t border-border/50 shrink-0">
                        <Button variant="outline" size="sm" onClick={handleCtrlKReject}>Reject</Button>
                        <Button size="sm" className="bg-primary hover:bg-primary/90" onClick={handleCtrlKAccept}>Accept Ctrl+↵</Button>
                      </div>
                    </>
                  )}
                  {ctrlKPanelError && ctrlKPanelStatus === 'input' && (
                    <p className="px-3 py-1 text-xs text-destructive">{ctrlKPanelError}</p>
                  )}
                </div>
              )}
              {editorViewMode === 'code' ? (
              <Editor
                height="calc(100% - 24px)"
                defaultLanguage="latex"
                value={content}
                onChange={(value) => setContent(value || '')}
                theme={editorTheme}
                onMount={handleEditorDidMount}
                options={{
                  minimap: { enabled: false },
                  fontSize: 14,
                  fontFamily: 'Menlo, Monaco, "Courier New", monospace',
                  lineNumbers: 'on',
                  wordWrap: 'on',
                  tabSize: 2,
                  insertSpaces: true,
                  automaticLayout: true,
                }}
                loading={
                  <div className={`flex items-center justify-center h-full ${theme === 'dark' ? 'bg-[#1e1e1e]' : 'bg-[#ffffff]'}`}>
                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                  </div>
                }
              />
              ) : (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex items-center gap-2 px-3 py-2 border-b bg-muted/20 shrink-0">
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formattedViewShowPreamble}
                      onChange={(e) => setFormattedViewShowPreamble(e.target.checked)}
                      className="rounded border-input"
                    />
                    Show document preamble
                  </label>
                </div>
                <div
                  className="flex-1 overflow-auto p-6 text-sm formatted-view max-w-none"
                  dangerouslySetInnerHTML={{ __html: latexToFormattedHtml(content, formattedViewShowPreamble) }}
                />
              </div>
              )}
              {editorViewMode === 'code' && (
                <div
                  className={`absolute left-0 right-0 bottom-6 h-6 flex items-center px-3 text-xs font-mono z-10 ${
                    theme === 'dark'
                      ? 'bg-[#2d2d2d] text-[#9d9d9d] border-t border-[#3c3c3c]'
                      : 'bg-[#e8e8e8] text-[#6e6e6e] border-t border-[#d4d4d4]'
                  }`}
                >
                  <span>Ctrl+L to chat, Ctrl+K to generate</span>
                </div>
              )}
              <div className={`absolute bottom-0 left-0 right-0 h-6 border-t flex items-center justify-between px-4 text-xs font-mono z-10 ${
                theme === 'dark' ? 'bg-[#007acc] border-blue-600 text-white/90' : 'bg-[#0078d4] border-blue-500 text-white/95'
              }`}>
                <span>{cursorPosition.line}:{cursorPosition.column}</span>
                <span>{lineCount} lines</span>
              </div>
            </div>
          </div>
          )}
        </div>

        {/* Floating Assistant Chat - portal so it stays below icon and isn't clipped */}
        {chatOpen &&
          createPortal(
            <div
              className="fixed z-[100] flex flex-col w-[380px] max-h-[520px] rounded-2xl border border-border/80 shadow-lg shadow-black/5 dark:shadow-black/20 overflow-hidden bg-card/95 dark:bg-card/95 backdrop-blur-sm"
              style={{
                top: (assistPanelPosition?.top ?? 56) + 'px',
                right: (assistPanelPosition?.right ?? 24) + 'px',
              }}
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-border/80 bg-muted/30 shrink-0">
                <div className="flex items-center gap-2">
                  <div className="shrink-0">
                    <img src={AssistImg} alt="" className="h-8 w-8 object-contain" />
                  </div>
                  <div>
                    <span className="font-semibold text-sm text-foreground">Assistant</span>
                    <p className="text-xs text-muted-foreground mt-0.5">Ask about your paper or LaTeX</p>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 shrink-0 rounded-xl"
                  onClick={() => setChatOpen(false)}
                  aria-label="Close assistant"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex-1 overflow-y-auto min-h-[200px] max-h-[360px] p-3 space-y-3">
                {floatingChatMessages.length === 0 && (
                  <div className="rounded-xl bg-muted/30 dark:bg-muted/20 border border-border/50 p-4">
                    <p className="font-medium text-foreground mb-2 text-sm">I can help you with:</p>
                    <ul className="list-disc list-inside space-y-1.5 text-sm text-muted-foreground">
                      <li>Answering research questions</li>
                      <li>Finding relevant academic papers</li>
                      <li>Summarizing research content</li>
                      <li>Paraphrasing academic text</li>
                      <li>Explaining complex concepts</li>
                      <li>Paper structure and formatting</li>
                      <li>Improving research writing</li>
                    </ul>
                    <p className="mt-3 text-muted-foreground">Ask me anything about your paper or LaTeX.</p>
                  </div>
                )}
                {floatingChatMessages.map((msg, i) => (
                  <div
                    key={i}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <p className="max-w-[85%] text-sm whitespace-pre-wrap break-words text-foreground">
                      {msg.content}
                    </p>
                  </div>
                ))}
                {floatingChatTyping && (
                  <div className="flex justify-start gap-2 items-center text-muted-foreground">
                    <span className="inline-flex gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-current animate-bounce" style={{ animationDelay: '0ms' }} />
                      <span className="w-2 h-2 rounded-full bg-current animate-bounce" style={{ animationDelay: '150ms' }} />
                      <span className="w-2 h-2 rounded-full bg-current animate-bounce" style={{ animationDelay: '300ms' }} />
                    </span>
                  </div>
                )}
              </div>
              <div className="p-2 rounded-b-2xl bg-muted/90 dark:bg-muted shrink-0">
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    sendFloatingChatMessage()
                  }}
                  className="flex gap-1 items-end"
                >
                  <Textarea
                    ref={floatingChatInputRef}
                    value={floatingChatInput}
                    onChange={(e) => setFloatingChatInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        if (floatingChatInput.trim() && !floatingChatTyping) sendFloatingChatMessage()
                      }
                    }}
                    placeholder=""
                    className="flex-1 min-h-[2.5rem] max-h-[12rem] resize-none border-0 bg-transparent shadow-none focus-visible:ring-0 rounded-lg py-2.5 overflow-y-auto"
                    disabled={floatingChatTyping}
                    autoFocus
                    rows={1}
                  />
                  <button
                    type="button"
                    className="h-9 w-9 rounded-full flex items-center justify-center text-foreground hover:text-primary hover:bg-muted-foreground/10 transition-colors shrink-0"
                    title="Voice input (coming soon)"
                    aria-label="Voice input"
                  >
                    <Mic className="h-5 w-5" />
                  </button>
                  <button
                    type="submit"
                    disabled={floatingChatTyping || !floatingChatInput.trim()}
                    className="h-9 w-9 rounded-full flex items-center justify-center bg-primary text-primary-foreground hover:bg-primary/90 transition-all hover:scale-105 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
                  >
                    {floatingChatTyping ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ArrowRight className="h-4 w-4" />
                    )}
                  </button>
                </form>
              </div>
            </div>,
            document.body
          )}

        {/* New File Dialog */}
        <Dialog open={showNewFileDialog} onOpenChange={setShowNewFileDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create New File</DialogTitle>
              <DialogDescription>
                Enter the name for your new LaTeX file
              </DialogDescription>
            </DialogHeader>
            <div className="py-4">
              <Input
                placeholder="filename.tex"
                value={newFileName}
                onChange={(e) => setNewFileName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleCreateNewFile()
                  }
                }}
                autoFocus
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowNewFileDialog(false)}>
                Cancel
              </Button>
              <Button onClick={handleCreateNewFile} disabled={!newFileName.trim()}>
                Create
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* New Folder Dialog */}
        <Dialog open={showNewFolderDialog} onOpenChange={setShowNewFolderDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create New Folder</DialogTitle>
              <DialogDescription>
                Enter the name for your new folder
              </DialogDescription>
            </DialogHeader>
            <div className="py-4">
              <Input
                placeholder="folder-name"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleCreateNewFolder()
                  }
                }}
                autoFocus
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowNewFolderDialog(false)}>
                Cancel
              </Button>
              <Button onClick={handleCreateNewFolder} disabled={!newFolderName.trim()}>
                Create
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Rename File Dialog */}
        <Dialog open={showRenameDialog} onOpenChange={setShowRenameDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Rename File</DialogTitle>
              <DialogDescription>
                Enter the new name for main.tex
              </DialogDescription>
            </DialogHeader>
            <div className="py-4">
              <Input
                placeholder="filename.tex"
                value={renameFileName}
                onChange={(e) => setRenameFileName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleRenameFile()
                  }
                }}
                autoFocus
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowRenameDialog(false)}>
                Cancel
              </Button>
              <Button onClick={handleRenameFile} disabled={!renameFileName.trim()}>
                Rename
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Share Project dialog — opened by Share button */}
        <Dialog
          open={showShareDialog}
          onOpenChange={(open) => {
            if (!open) {
              setShowShareDialog(false)
              setShareInviteEmail('')
            }
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Share Project</DialogTitle>
            </DialogHeader>
            <div className="space-y-5 py-2">
              {/* Invite by email */}
              <div className="space-y-2">
                <Label htmlFor="share-email">Add email address</Label>
                <div className="flex gap-2">
                  <Input
                    id="share-email"
                    type="email"
                    placeholder="email@example.com"
                    value={shareInviteEmail}
                    onChange={(e) => setShareInviteEmail(e.target.value)}
                    className="flex-1"
                  />
                  <Select value={shareInviteRole} onValueChange={(v: 'Editor' | 'Reviewer' | 'Viewer') => setShareInviteRole(v)}>
                    <SelectTrigger className="w-[120px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Editor">Editor</SelectItem>
                      <SelectItem value="Reviewer">Reviewer</SelectItem>
                      <SelectItem value="Viewer">Viewer</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button onClick={handleShareInvite} disabled={shareInviteLoading} className="bg-green-600 hover:bg-green-700 text-white">
                    {shareInviteLoading ? 'Sending…' : 'Invite'}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Separate multiple email addresses using the comma (,) character.
                </p>
              </div>

              {/* Link sharing (disabled – email invites only) */}
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm">Link sharing is off.</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Share access by inviting people via email above. Public link sharing is disabled for this project.
                </p>
              </div>

              {/* People with access */}
              <div className="space-y-2">
                <p className="text-sm font-medium">People with access</p>
                <div className="flex items-center gap-2 rounded-lg border bg-muted/20 px-3 py-2">
                  <User className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span className="text-sm truncate">{shareDialogUserEmail || 'You'}</span>
                  <span className="ml-auto text-xs text-muted-foreground shrink-0">Owner</span>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowShareDialog(false)}>
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Rename project dialog — opened by double-click on project title */}
        <Dialog
          open={showRenameProjectDialog}
          onOpenChange={(open) => {
            if (!open) {
              setShowRenameProjectDialog(false)
              setRenameProjectTitleInput('')
            }
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Rename project</DialogTitle>
              <DialogDescription>Enter a new name for this project.</DialogDescription>
            </DialogHeader>
            <div className="py-4">
              <Input
                placeholder="Project name"
                value={renameProjectTitleInput}
                onChange={(e) => setRenameProjectTitleInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleRenameProject()
                  if (e.key === 'Escape') {
                    setShowRenameProjectDialog(false)
                    setRenameProjectTitleInput('')
                  }
                }}
                autoFocus
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => { setShowRenameProjectDialog(false); setRenameProjectTitleInput('') }}>
                Cancel
              </Button>
              <Button onClick={handleRenameProject} disabled={!renameProjectTitleInput.trim()}>
                Rename
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
  )
}
