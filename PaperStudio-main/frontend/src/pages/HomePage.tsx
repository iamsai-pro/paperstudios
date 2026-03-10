import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import TopNav from '@/components/TopNav'
import AssistImg from '@/components/assist.png'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useToast } from '@/components/ui/use-toast'
import {
  FileText,
  Wand2,
  CheckCircle,
  ScanSearch,
  MessageSquare,
  BookOpen,
  ArrowRight,
  Loader2,
  FileCheck,
  PenLine,
  Search,
  Paperclip,
  X,
} from 'lucide-react'

interface FeatureItem {
  name: string
  description: string
  icon: React.ComponentType<{ className?: string }>
  badge?: string
  comingSoon?: boolean
  action: () => void
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
}

const MAX_ATTACHMENTS = 5
const ACCEPT_FILES = 'image/*,.pdf,.doc,.docx,.txt'

const TYPING_PHRASES = [
  'Research papers, powered by AI',
  'Write smarter, not harder',
  'Find relevant papers with ease',
  'Check for AI content',
]
const TYPING_SPEED_MS = 80
const TYPING_PAUSE_MS = 2500

export default function HomePage() {
  const [chatInput, setChatInput] = useState('')
  const [draftMode, setDraftMode] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [isTyping, setIsTyping] = useState(false)
  const [attachedFiles, setAttachedFiles] = useState<File[]>([])
  const [typingIndex, setTypingIndex] = useState(0)
  const [typingLength, setTypingLength] = useState(0)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const { toast } = useToast()
  const navigate = useNavigate()

  // Typewriter: add one character at a time
  useEffect(() => {
    const phrase = TYPING_PHRASES[typingIndex]
    if (typingLength < phrase.length) {
      const id = setTimeout(() => setTypingLength((n) => n + 1), TYPING_SPEED_MS)
      return () => clearTimeout(id)
    }
  }, [typingIndex, typingLength])

  // When phrase is full, pause then switch to next
  useEffect(() => {
    const phrase = TYPING_PHRASES[typingIndex]
    if (phrase.length > 0 && typingLength === phrase.length) {
      const id = setTimeout(() => {
        setTypingIndex((i) => (i + 1) % TYPING_PHRASES.length)
        setTypingLength(0)
      }, TYPING_PAUSE_MS)
      return () => clearTimeout(id)
    }
  }, [typingIndex, typingLength])

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const chosen = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (chosen.length === 0) return
    setAttachedFiles((prev) => {
      const next = [...prev, ...chosen].slice(0, MAX_ATTACHMENTS)
      if (next.length > MAX_ATTACHMENTS) {
        toast({ title: 'Limit reached', description: `You can attach up to ${MAX_ATTACHMENTS} files.`, variant: 'destructive' })
      }
      return next.slice(0, MAX_ATTACHMENTS)
    })
  }

  const removeFile = (index: number) => {
    setAttachedFiles((prev) => prev.filter((_, i) => i !== index))
  }

  const handleQuickChat = (inputOverride?: string) => {
    const rawInput = typeof inputOverride === 'string' ? inputOverride : chatInput
    const trimmedInput = rawInput.trim()
    if (!trimmedInput) {
      toast({
        title: 'Empty input',
        description: 'Please enter some text to get started.',
        variant: 'destructive',
      })
      return
    }

    if (!inputOverride) {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now().toString(),
          role: 'user',
          content: trimmedInput,
          timestamp: new Date(),
        },
      ])
      setIsTyping(true)
      setChatInput('')
    }

    navigate('/chat', {
      state: {
        initialMessage: trimmedInput,
        draftMode: !!draftMode,
        topic: trimmedInput,
        attachedFileNames: attachedFiles.map((f) => f.name),
      },
    })
    setDraftMode(false)
    setAttachedFiles([])
  }

  const features: FeatureItem[] = [
    {
      name: 'Research formats',
      description: 'IEEE, ACM, Springer',
      icon: FileText,
      badge: 'Popular',
      action: () => navigate('/paper-studios'),
    },
    {
      name: 'Chat',
      description: 'Research assistance',
      icon: MessageSquare,
      action: () => navigate('/chat'),
    },
    {
      name: 'Find papers',
      description: 'Discover related work',
      icon: BookOpen,
      badge: 'RAG',
      action: () => navigate('/find-papers'),
    },
    {
      name: 'AI detector',
      description: 'AI-generated content check',
      icon: ScanSearch,
      comingSoon: true,
      action: () => toast({ title: 'Coming soon', description: 'AI detector is under development.' }),
    },
    {
      name: 'Plagiarism',
      description: 'Plagiarism risk check',
      icon: FileCheck,
      comingSoon: true,
      action: () => toast({ title: 'Coming soon', description: 'Plagiarism check is under development.' }),
    },
    {
      name: 'Paraphrasing',
      description: 'Academic rewrite',
      icon: Wand2,
      comingSoon: true,
      action: () => toast({ title: 'Coming soon', description: 'Paraphrasing is under development.' }),
    },
    {
      name: 'Grammar',
      description: 'Fix errors & clarity',
      icon: CheckCircle,
      comingSoon: true,
      action: () => toast({ title: 'Coming soon', description: 'Grammar checker is under development.' }),
    },
  ]

  return (
    <div className="min-h-screen home-page-bg">
      <TopNav />
      <main className="pt-14 min-h-screen flex flex-col">
        <div className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-4 lg:py-6 flex flex-col min-h-[calc(100vh-3.5rem)]">
          {/* Two columns: left = hero + chat (centered), right = tools */}
          <div className="grid lg:grid-cols-[1fr_380px] gap-6 lg:gap-8 items-start min-h-[calc(100vh-3.5rem-3rem)]">
            {/* Left: Hero + Chat — vertically centered */}
            <div className="flex flex-col gap-4 lg:gap-5 w-full justify-center min-h-[calc(100vh-3.5rem-3rem)]">
              {/* Hero — left-aligned, bar removed */}
              <header className="text-left animate-in fade-in slide-in-from-bottom-4 duration-500">
                <h1 className="min-h-[1.2em] text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-foreground">
                  <span className="text-primary">
                    {TYPING_PHRASES[typingIndex].slice(0, typingLength)}
                    <span className="animate-pulse" aria-hidden>|</span>
                  </span>
                </h1>
                <p className="mt-2 text-muted-foreground text-sm sm:text-base max-w-md leading-relaxed">
                  Generate, edit, and collaborate. Built for students and researchers.
                </p>
              </header>

              {/* Chat card — previous size, centered */}
              <div className="flex justify-center w-full">
                <Card className="w-full max-w-xl rounded-2xl border border-border/80 bg-card/95 dark:bg-card/95 backdrop-blur-sm shadow-lg shadow-black/5 dark:shadow-black/20 overflow-hidden transition-shadow hover:shadow-xl hover:shadow-black/5 dark:hover:shadow-black/25 animate-in fade-in slide-in-from-bottom-4 duration-500 delay-100">
              <CardContent className="p-5 sm:p-6">
                <div className="flex items-center gap-4 mb-5">
                  <div className="h-10 w-10 flex items-center justify-center transition-transform duration-200 hover:scale-105">
                    <img src={AssistImg} alt="Assist" className="h-20 w-20 object-contain" />
                  </div>
                  <div>
                    <h2 className="font-semibold text-foreground text-lg">Start a conversation</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">Ask a question or begin a draft</p>
                  </div>
                </div>

                {/* Messages — only when there are messages or typing */}
                {(messages.length > 0 || isTyping) && (
                  <div className="rounded-xl bg-muted/30 dark:bg-muted/20 border border-border/50 max-h-[200px] overflow-y-auto p-3 mb-4 transition-colors">
                    {messages.map((m) => (
                      <div
                        key={m.id}
                        className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'} mb-2 last:mb-0 animate-in fade-in duration-200`}
                      >
                        <div
                          className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                            m.role === 'user'
                              ? 'bg-primary text-primary-foreground rounded-br-md'
                              : 'bg-muted/80 dark:bg-muted text-foreground rounded-bl-md border border-border/50'
                          }`}
                        >
                          {m.content}
                        </div>
                      </div>
                    ))}
                    {isTyping && (
                      <div className="flex gap-2 items-center text-muted-foreground text-sm py-1">
                        <span className="inline-flex gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-current animate-bounce" style={{ animationDelay: '0ms' }} />
                          <span className="w-2 h-2 rounded-full bg-current animate-bounce" style={{ animationDelay: '150ms' }} />
                          <span className="w-2 h-2 rounded-full bg-current animate-bounce" style={{ animationDelay: '300ms' }} />
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Input + upload */}
                <div className="space-y-3">
                  {attachedFiles.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {attachedFiles.map((file, i) => (
                        <span
                          key={`${file.name}-${i}`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-muted/80 px-2.5 py-1.5 text-xs text-foreground"
                        >
                          <FileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                          <span className="max-w-[120px] truncate">{file.name}</span>
                          <button
                            type="button"
                            onClick={() => removeFile(i)}
                            className="rounded p-0.5 hover:bg-muted-foreground/20 transition-colors"
                            aria-label="Remove file"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept={ACCEPT_FILES}
                      onChange={handleFileSelect}
                      className="sr-only"
                      tabIndex={-1}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-12 w-12 rounded-xl shrink-0"
                      onClick={() => fileInputRef.current?.click()}
                      aria-label="Upload images or files"
                    >
                      <Paperclip className="h-4 w-4" />
                    </Button>
                    <Input
                      placeholder="Ask a research question..."
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && chatInput.trim() && handleQuickChat()}
                      className="flex-1 h-12 rounded-xl border-2 border-input bg-background/80 focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:border-primary transition-all placeholder:text-muted-foreground"
                    />
                    <Button
                      size="icon"
                      className="h-12 w-12 rounded-xl shrink-0 shadow-md hover:shadow-lg hover:scale-105 active:scale-100 transition-all"
                      onClick={() => handleQuickChat()}
                      disabled={!chatInput.trim() || isTyping}
                    >
                      {isTyping ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                    </Button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setDraftMode((p) => !p)}
                      className={`h-9 rounded-xl text-xs font-medium transition-all ${
                        draftMode ? 'border-2 border-primary bg-primary/10 text-primary' : 'hover:bg-muted/80'
                      }`}
                    >
                      <PenLine className="h-3.5 w-3.5 mr-2" />
                      Draft paper
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => navigate('/find-papers')}
                      className="h-9 rounded-xl text-xs font-medium border-dashed hover:border-primary/50 hover:bg-primary/5 transition-all"
                    >
                      <Search className="h-3.5 w-3.5 mr-2" />
                      Find papers
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
              </div>
            </div>

            {/* Tools panel — right side, larger width & height */}
            <div className="lg:sticky lg:top-20 animate-in fade-in slide-in-from-bottom-4 duration-500 delay-150 self-stretch min-h-[320px] lg:min-h-0">
              <Card className="rounded-2xl border border-border/80 bg-card/80 dark:bg-card/80 backdrop-blur-sm overflow-hidden h-full min-h-[320px] lg:min-h-full">
                <CardContent className="p-4 sm:p-5 flex flex-col h-full">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3 px-1">
                    Tools
                  </h3>
                  <ul className="space-y-1 flex-1">
                    {features.map((f) => (
                      <li key={f.name}>
                        <button
                          type="button"
                          onClick={f.action}
                          disabled={f.comingSoon}
                          className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all duration-200 hover:bg-muted/80 active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 group"
                        >
                          <div className="h-9 w-9 rounded-lg bg-muted/80 dark:bg-muted flex items-center justify-center shrink-0 transition-colors group-hover:bg-primary/10 group-hover:text-primary [&_svg]:transition-colors">
                            <f.icon className="h-4 w-4 text-muted-foreground group-hover:text-primary" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <span className="text-sm font-medium text-foreground block truncate">{f.name}</span>
                            <span className="text-xs text-muted-foreground block truncate">{f.description}</span>
                          </div>
                          {f.badge && (
                            <span className="text-[10px] font-semibold uppercase tracking-wide text-primary shrink-0 px-1.5 py-0.5 rounded bg-primary/10">
                              {f.badge}
                            </span>
                          )}
                          {f.comingSoon && (
                            <span className="text-[10px] text-muted-foreground shrink-0">Soon</span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
