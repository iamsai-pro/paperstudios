/**
 * PROPRIETARY SOFTWARE - Copyright (c) 2024 PaperStudio. All Rights Reserved.
 * 
 * This file contains proprietary UI implementation for paper content display.
 * UNAUTHORIZED USE, COPYING, OR DISTRIBUTION IS STRICTLY PROHIBITED.
 */

import React, { useState, useEffect, useRef } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/use-toast'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { useTheme } from '@/components/ThemeProvider'
import Logo from '@/components/Logo.png'
import Logo2 from '@/components/Logo2.png'
import { supabase } from '@/lib/supabase'
import { apiFetch } from '@/lib/api'
import { getActiveGeminiApiKey } from '@/lib/geminiKey'
import type { User as SupabaseUser, AuthChangeEvent, Session } from '@supabase/supabase-js'
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  ChevronDown,
  Plus,
  Copy,
  Check,
  Loader2,
  Calendar,
  FileText,
  Users,
  Quote,
  Send,
  X,
  Sun,
  Moon,
  User,
  Settings,
  LogOut,
  Download,
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'

interface Paper {
  id: string
  title: string
  authors: string[]
  journal: string
  year: number
  citations: number
  doi?: string
  abstract: string
  summary: string
  relevance: 'relevant' | 'not-relevant'
  fullTextAvailable?: boolean
  pdfLink?: string
  fullText?: string
  isPartial?: boolean
}

function getDisplayName(user: SupabaseUser | null): string {
  if (!user) return 'User'
  const fullName = user.user_metadata?.full_name as string | undefined
  if (fullName?.trim()) return fullName.trim()
  const email = user.email
  if (email) return email.split('@')[0] || 'User'
  return 'User'
}

function getInitials(displayName: string): string {
  const parts = displayName.trim().split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    const last = parts[parts.length - 1]
    return (parts[0][0] + (last?.[0] ?? '')).toUpperCase().slice(0, 2)
  }
  return displayName.slice(0, 2).toUpperCase() || 'U'
}

export default function PaperDetailsPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { toast } = useToast()
  const { theme, toggleTheme } = useTheme()
  const paper = location.state?.paper as Paper | undefined
  const [user, setUser] = useState<SupabaseUser | null>(null)

  // Watchlists state
  const [watchlists, setWatchlists] = useState<Record<string, Set<string>>>(() => {
    const saved = localStorage.getItem('watchlists')
    if (saved) {
      try {
        const parsed = JSON.parse(saved)
        // Convert arrays back to Sets
        const converted: Record<string, Set<string>> = {}
        Object.keys(parsed).forEach(key => {
          converted[key] = new Set(parsed[key])
        })
        return converted
      } catch {
        return { 'My Watchlist': new Set<string>() }
      }
    }
    return { 'My Watchlist': new Set<string>() }
  })
  const [watchlistNames, setWatchlistNames] = useState<string[]>(() => {
    const saved = localStorage.getItem('watchlistNames')
    if (saved) {
      try {
        return JSON.parse(saved)
      } catch {
        return ['My Watchlist']
      }
    }
    return ['My Watchlist']
  })
  const [showCreateWatchlistDialog, setShowCreateWatchlistDialog] = useState(false)
  const [newWatchlistName, setNewWatchlistName] = useState('')
  const [showAbstractDialog, setShowAbstractDialog] = useState(false)
  const [viewMode, setViewMode] = useState<'plain' | 'pdf'>(() => {
    if (paper?.fullText) return 'plain'
    if (paper?.pdfLink) return 'pdf'
    return 'plain'
  })

  // Reset view mode when paper changes so the correct viewer is shown (plain vs PDF)
  useEffect(() => {
    if (!paper) return
    if (paper.fullText) setViewMode('plain')
    else if (paper.pdfLink) setViewMode('pdf')
    else setViewMode('plain')
  }, [paper?.id, paper?.pdfLink, paper?.fullText])
  const [doiCopied, setDoiCopied] = useState(false)
  const [scrapedContent, setScrapedContent] = useState<string | null>(null)
  const [scrapedFullText, setScrapedFullText] = useState<string | null>(null)
  const [scrapedAbstract, setScrapedAbstract] = useState<string | null>(null)
  const [isLoadingContent, setIsLoadingContent] = useState(false)
  const [contentSource, setContentSource] = useState<string>('')
  const [isPaywalled, setIsPaywalled] = useState(false)
  const [pdfAvailable, setPdfAvailable] = useState<boolean | null>(null)
  const [pdfCheckLoading, setPdfCheckLoading] = useState(false)

  // Paper-only chatbot: answers about this paper only
  const [chatMessages, setChatMessages] = useState<{ id: string; role: 'user' | 'assistant'; content: string }[]>([])
  const [chatInput, setChatInput] = useState('')
  const [isChatLoading, setIsChatLoading] = useState(false)
  const [isChatOpen, setIsChatOpen] = useState(false)
  const chatEndRef = useRef<HTMLDivElement>(null)

  // Save to localStorage whenever watchlists change
  useEffect(() => {
    const toSave: Record<string, string[]> = {}
    Object.keys(watchlists).forEach(key => {
      toSave[key] = Array.from(watchlists[key])
    })
    localStorage.setItem('watchlists', JSON.stringify(toSave))
    localStorage.setItem('watchlistNames', JSON.stringify(watchlistNames))
  }, [watchlists, watchlistNames])

  // Track which paper we've fetched for so we don't re-run when scraped state updates
  const lastFetchedPaperIdRef = useRef<string | null>(null)

  // Retrieve content from DOI when PDF is not available
  // Uses Elicit-style methodology: APIs first, then conditional open-access scraping
  useEffect(() => {
    if (!paper) return
    const paperChanged = paper.id !== lastFetchedPaperIdRef.current
    if (paperChanged) {
      lastFetchedPaperIdRef.current = paper.id
      setScrapedContent(null)
      setScrapedFullText(null)
      setScrapedAbstract(null)
    }

    const fetchDoiContent = async () => {
      if (!paper) return
      // Only fetch if no PDF and has DOI
      if (paper.pdfLink || !paper.doi) return
      // Skip only if we didn't just switch papers and already have content (avoids double-fetch, not in deps)
      if (!paperChanged && (scrapedContent || scrapedFullText || scrapedAbstract)) return

      setIsLoadingContent(true)
      
      // Create abort controller for timeout
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 30000) // 30 second timeout
      
      try {
        let response: Response
        try {
          response = await apiFetch(`/api/papers/scrape-doi?doi=${encodeURIComponent(paper.doi)}`, {
            signal: controller.signal,
            headers: {
              'Content-Type': 'application/json',
            },
          })
          
          clearTimeout(timeoutId)
        } catch (fetchError: any) {
          clearTimeout(timeoutId)
          // Re-throw fetch errors (network errors, abort errors, etc.)
          throw fetchError
        }
        
        if (response.ok) {
          const data = await response.json()
          if (data.success) {
            // Store full text and abstract separately when available
            if (data.fullText) {
              setScrapedFullText(data.fullText)
              setScrapedContent(data.fullText) // Keep for backward compatibility
            }
            if (data.abstract) {
              setScrapedAbstract(data.abstract)
              // Only set scrapedContent to abstract if we don't have fullText
              if (!data.fullText) {
                setScrapedContent(data.abstract)
              }
            }
            setContentSource(data.source || '')
            setIsPaywalled(data.isPaywalled || false)
          }
        } else {
          // Handle HTTP errors
          console.error('Failed to fetch DOI content:', response.status, response.statusText)
        }
      } catch (error: any) {
        // Handle timeout and network errors
        if (error.name === 'AbortError') {
          console.error('Request timed out while fetching DOI content')
        } else {
          console.error('Error fetching DOI content:', error)
        }
      } finally {
        setIsLoadingContent(false)
      }
    }

    fetchDoiContent()
    // Only re-run when paper identity changes; omit scraped* to avoid effect re-running after we set state
  }, [paper?.id, paper?.doi, paper?.pdfLink])

  // Check if PDF URL is reachable (avoid showing 429 / paywall error pages in iframe)
  useEffect(() => {
    const pdfLink = paper?.pdfLink
    if (viewMode !== 'pdf' || !pdfLink) {
      setPdfAvailable(null)
      setPdfCheckLoading(false)
      return
    }
    let cancelled = false
    setPdfCheckLoading(true)
    setPdfAvailable(null)
    const url = `/api/papers/check-pdf?url=${encodeURIComponent(pdfLink)}`
    apiFetch(url)
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data && typeof data.ok === 'boolean') {
          setPdfAvailable(data.ok)
        }
      })
      .catch(() => {
        if (!cancelled) setPdfAvailable(false)
      })
      .finally(() => {
        if (!cancelled) setPdfCheckLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [viewMode, paper?.id, paper?.pdfLink])

  // Scroll chat to bottom when messages change
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chatMessages])

  // User session management
  useEffect(() => {
    const client = supabase
    if (!client) return
    const setSession = async () => {
      const { data: { session } } = await client.auth.getSession()
      setUser(session?.user ?? null)
    }
    setSession()
    const { data: { subscription } } = client.auth.onAuthStateChange((_event: AuthChangeEvent, session: Session | null) => {
      setUser(session?.user ?? null)
    })
    return () => subscription.unsubscribe()
  }, [])

  const handleLogout = async () => {
    if (supabase) await supabase.auth.signOut()
    navigate('/login')
  }

  const displayName = getDisplayName(user)
  const initials = getInitials(displayName)
  const isDark = theme === 'dark'

  // Send chat message about this paper (calls backend that answers using paper context only)
  const sendPaperChatMessage = async () => {
    const text = chatInput.trim()
    if (!text || !currentPaper || isChatLoading) return

    const userMessage = { id: `user-${Date.now()}`, role: 'user' as const, content: text }
    setChatMessages((prev: { id: string; role: 'user' | 'assistant'; content: string }[]) => [...prev, userMessage])
    setChatInput('')
    setIsChatLoading(true)

    const userGeminiApiKey = getActiveGeminiApiKey()
    if (!userGeminiApiKey) {
      toast({
        title: 'Add your Gemini API key',
        description: 'Go to Settings → API settings and save a Gemini API key before chatting about papers.',
        variant: 'destructive',
      })
      setIsChatLoading(false)
      return
    }

    let timeoutId: ReturnType<typeof setTimeout> | undefined
    try {
      const controller = new AbortController()
      timeoutId = setTimeout(() => controller.abort(), 60000)
      const response = await apiFetch('/api/papers/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          papers: [currentPaper],
          query: text,
          message: text,
          userGeminiApiKey,
        }),
        signal: controller.signal,
      })

      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        throw new Error(data.error || 'Failed to get answer')
      }

      const data = await response.json()
      if (data.success && data.answer) {
        setChatMessages((prev: { id: string; role: 'user' | 'assistant'; content: string }[]) => [...prev, { id: `assistant-${Date.now()}`, role: 'assistant', content: data.answer }])
      } else {
        throw new Error(data.error || 'No answer returned')
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Something went wrong. Please try again.'
      setChatMessages((prev: { id: string; role: 'user' | 'assistant'; content: string }[]) => [...prev, { id: `assistant-${Date.now()}`, role: 'assistant', content: `Sorry — ${message}` }])
      toast({
        title: 'Chat error',
        description: message,
        variant: 'destructive',
      })
    } finally {
      if (timeoutId !== undefined) clearTimeout(timeoutId)
      setIsChatLoading(false)
    }
  }

  // Handle DOI copy/click
  const handleDoiClick = async () => {
    if (!currentPaper?.doi) return

    const doiUrl = `https://doi.org/${currentPaper.doi}`
    
    try {
      // Try to copy DOI URL to clipboard
      await navigator.clipboard.writeText(doiUrl)
      setDoiCopied(true)
      toast({
        title: 'DOI copied',
        description: 'DOI URL has been copied to clipboard.',
      })
      setTimeout(() => setDoiCopied(false), 2000)
    } catch (error) {
      // Fallback: open DOI URL if clipboard fails
      console.warn('Failed to copy DOI to clipboard:', error)
      window.open(doiUrl, '_blank')
    }
  }

  // Check if paper is in any watchlist
  const isPaperInWatchlist = (paperId: string, watchlistName: string) => {
    return watchlists[watchlistName]?.has(paperId) || false
  }

  // Toggle watchlist
  const toggleWatchlist = (paperId: string, watchlistName: string) => {
    const newWatchlists = { ...watchlists }
    const watchlist = newWatchlists[watchlistName] || new Set<string>()
    const newWatchlist = new Set(watchlist)
    
    if (newWatchlist.has(paperId)) {
      newWatchlist.delete(paperId)
      toast({
        title: 'Removed from watchlist',
        description: `Removed from ${watchlistName}`,
      })
    } else {
      newWatchlist.add(paperId)
      toast({
        title: 'Added to watchlist',
        description: `Added to ${watchlistName}`,
      })
    }
    
    newWatchlists[watchlistName] = newWatchlist
    setWatchlists(newWatchlists)
  }

  // Toggle default watchlist (My Watchlist)
  const toggleDefaultWatchlist = () => {
    if (paper) {
      toggleWatchlist(paper.id, 'My Watchlist')
    }
  }

  // Create new watchlist
  const createWatchlist = () => {
    if (newWatchlistName.trim() && !watchlistNames.includes(newWatchlistName.trim())) {
      const name = newWatchlistName.trim()
      setWatchlistNames([...watchlistNames, name])
      setWatchlists({ ...watchlists, [name]: new Set<string>() })
      setNewWatchlistName('')
      setShowCreateWatchlistDialog(false)
      toast({
        title: 'Watchlist created',
        description: `Created "${name}"`,
      })
    }
  }

  const currentPaper = paper
  const isInDefaultWatchlist = currentPaper ? isPaperInWatchlist(currentPaper.id, 'My Watchlist') : false

  if (!currentPaper) {
    return (
      <div className="min-h-screen paper-details-bg flex items-center justify-center">
        <Card className="border-border/50 shadow-lg max-w-md mx-4">
          <CardContent className="p-8 text-center space-y-4">
            <div className="flex justify-center">
              <div className="rounded-full bg-muted p-4">
                <FileText className="h-8 w-8 text-muted-foreground" />
              </div>
            </div>
            <p className="text-lg font-semibold text-foreground">Paper not found</p>
            <p className="text-sm text-muted-foreground">The paper you're looking for doesn't exist or has been removed.</p>
            <Button onClick={() => navigate(-1)} className="mt-2">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Go Back
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen paper-details-bg print:bg-white">
      {/* Header */}
      <div className="border-b bg-card/95 backdrop-blur-sm print:hidden sticky top-0 z-10 shadow-sm">
        <div className="px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between">
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => navigate('/find-papers')}
              className="focus:outline-none flex-shrink-0 rounded-md hover:opacity-80 transition-opacity"
              aria-label="Go to Find relevant papers"
            >
              <img
                src={theme === 'dark' ? Logo2 : Logo}
                alt="PaperStudio"
                className="h-7 sm:h-8 w-auto object-contain"
              />
            </button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate(-1)}
              className="hover:bg-accent transition-colors"
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back
            </Button>
          </div>
          {/* Right side: Theme toggle + User menu */}
          <div className="flex items-center gap-2 flex-shrink-0">
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              className="h-9 w-9"
              aria-label="Toggle theme"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="hidden sm:flex items-center gap-2 min-w-0 rounded-lg px-2 py-1.5 hover:bg-muted/50 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label="User menu"
                >
                  <span className="text-sm font-medium text-foreground truncate max-w-[140px]" title={displayName}>
                    {displayName}
                  </span>
                  <Avatar className="h-8 w-8 shrink-0 rounded-lg border border-border/50">
                    <AvatarFallback className="rounded-lg bg-primary/10 text-primary text-xs font-medium">
                      {displayName === 'User' ? <User className="h-4 w-4" /> : initials}
                    </AvatarFallback>
                  </Avatar>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48 rounded-lg">
                <DropdownMenuItem asChild>
                  <button
                    onClick={() => navigate('/settings')}
                    className="flex items-center gap-2 cursor-pointer w-full"
                  >
                    <Settings className="h-4 w-4" />
                    Settings
                  </button>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleLogout} className="flex items-center gap-2 cursor-pointer text-destructive focus:text-destructive">
                  <LogOut className="h-4 w-4" />
                  Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>

      {/* Main Content: Left sidebar (metadata + controls) + Right content */}
      <div className="flex flex-col lg:flex-row gap-4 sm:gap-6 px-3 sm:px-4 lg:px-6 py-4 sm:py-6 lg:py-8">
        {/* Left: Title, authors, metadata, DOI, Watchlist, Raw Data / PDF toggle */}
        <div className="w-full lg:w-72 xl:w-80 flex-shrink-0 lg:sticky lg:top-[73px] lg:self-start lg:max-h-[calc(100vh-5rem)] lg:overflow-y-auto">
          <Card className="border-border/50 shadow-md hover:shadow-lg transition-shadow duration-200">
            <CardContent className="p-4 sm:p-6 space-y-5">
              {/* Title */}
              <div className="space-y-3">
                <h1 className="paper-title text-xl sm:text-2xl font-bold leading-tight text-foreground">
                  {currentPaper.title}
                </h1>
                <div className="flex items-start gap-2 text-sm text-muted-foreground">
                  <Users className="h-4 w-4 mt-0.5 flex-shrink-0" />
                  <p className="paper-authors leading-relaxed">
                    {currentPaper.authors.join(', ')}
                  </p>
                </div>
              </div>

              {/* Metadata badges */}
              <div className="flex flex-wrap gap-2 pt-2 border-t border-border/50">
                <Badge variant="outline" className="text-xs font-medium">
                  <FileText className="h-3 w-3 mr-1.5" />
                  {currentPaper.journal}
                </Badge>
                <Badge variant="outline" className="text-xs font-medium">
                  <Calendar className="h-3 w-3 mr-1.5" />
                  {currentPaper.year}
                </Badge>
                <Badge variant="outline" className="text-xs font-medium">
                  <Quote className="h-3 w-3 mr-1.5" />
                  {currentPaper.citations} citations
                </Badge>
              </div>

              {/* Action Buttons */}
              <div className="space-y-3 pt-2 border-t border-border/50">
                <div className="flex flex-wrap items-center gap-2">
                  {currentPaper.doi && (
                    <Button 
                      variant="outline" 
                      size="sm" 
                      onClick={handleDoiClick}
                      className="flex-1 sm:flex-none transition-all hover:scale-105 active:scale-95"
                    >
                      {doiCopied ? (
                        <>
                          <Check className="h-4 w-4 mr-2" />
                          Copied!
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4 mr-2" />
                          DOI
                        </>
                      )}
                    </Button>
                  )}
                  <div className="flex items-center gap-0 flex-1 sm:flex-none">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => currentPaper && toggleDefaultWatchlist()}
                      className="rounded-r-none border-r-0 flex-1 sm:flex-none transition-all hover:scale-105 active:scale-95"
                    >
                      {isInDefaultWatchlist ? (
                        <BookmarkCheck className="h-4 w-4 mr-2 text-primary" />
                      ) : (
                        <Bookmark className="h-4 w-4 mr-2" />
                      )}
                      <span className="hidden sm:inline">Save</span>
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="outline" size="sm" className="rounded-l-none px-2 transition-all hover:scale-105 active:scale-95" onClick={(e: React.MouseEvent) => e.stopPropagation()}>
                          <ChevronDown className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="w-56">
                        <DropdownMenuLabel>Save to Watchlist</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        {watchlistNames.map((name: string) => {
                          const isInWatchlist = currentPaper ? isPaperInWatchlist(currentPaper.id, name) : false
                          return (
                            <DropdownMenuItem
                              key={name}
                              onClick={() => currentPaper && toggleWatchlist(currentPaper.id, name)}
                              className="cursor-pointer"
                            >
                              {isInWatchlist ? (
                                <BookmarkCheck className="h-4 w-4 mr-2 text-primary" />
                              ) : (
                                <Bookmark className="h-4 w-4 mr-2" />
                              )}
                              <span>{name}</span>
                            </DropdownMenuItem>
                          )
                        })}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => setShowCreateWatchlistDialog(true)} className="cursor-pointer">
                          <Plus className="h-4 w-4 mr-2" />
                          <span>Create new watchlist</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  {currentPaper.pdfLink && (
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="flex-1 sm:flex-none transition-all hover:scale-105 active:scale-95"
                    >
                      <a href={currentPaper.pdfLink} target="_blank" rel="noopener noreferrer">
                        <Download className="h-4 w-4 mr-2" />
                        Download PDF
                      </a>
                    </Button>
                  )}
                </div>

                {/* View Mode Toggle + Chat trigger */}
                <div className="flex items-center gap-2 print:hidden">
                  <div className="inline-flex w-full rounded-lg border border-border/70 bg-muted/30 p-1 text-xs sm:text-sm flex-1">
                    <button
                      type="button"
                      className={`flex-1 px-3 sm:px-4 py-2 rounded-md transition-all duration-200 ${
                        viewMode === 'plain' 
                          ? 'bg-primary text-primary-foreground shadow-sm' 
                          : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                      }`}
                      onClick={() => setViewMode('plain')}
                    >
                      Raw Data
                    </button>
                    <button
                      type="button"
                      className={`flex-1 px-3 sm:px-4 py-2 rounded-md transition-all duration-200 ${
                        viewMode === 'pdf' 
                          ? 'bg-primary text-primary-foreground shadow-sm' 
                          : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                      }`}
                      onClick={() => setViewMode('pdf')}
                      disabled={!currentPaper.pdfLink}
                    >
                      PDF
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsChatOpen((prev) => !prev)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border/70 bg-card/80 shadow-sm hover:shadow-md hover:bg-card transition-all"
                    aria-label="Toggle paper chat"
                  >
                    <img
                      src="/assist.png"
                      alt="Paper assistant"
                      className="h-6 w-6 rounded-full object-contain"
                    />
                  </button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right: Content (PDF viewer or Raw Data) */}
        <div className="flex-1 min-w-0 max-w-4xl">
          <div className="space-y-4">
              {viewMode === 'pdf' && currentPaper.pdfLink && (
                <div className="space-y-3">
                  {pdfCheckLoading && (
                    <Card className="border-border/50">
                      <CardContent className="p-12">
                        <div className="flex flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
                          <Loader2 className="h-6 w-6 animate-spin text-primary" />
                          <span>Checking PDF availability...</span>
                        </div>
                      </CardContent>
                    </Card>
                  )}
                  {!pdfCheckLoading && pdfAvailable === true && (
                    <Card className="border-border/50 shadow-md overflow-hidden p-0">
                      <div className="pdf-container rounded-lg">
                        <iframe
                          src={`${currentPaper.pdfLink}#toolbar=0&navpanes=0&scrollbar=0&statusbar=0&messages=0&view=FitH&zoom=page-width`}
                          className="pdf-iframe"
                          title="PDF Viewer"
                        />
                      </div>
                    </Card>
                  )}
                  {!pdfCheckLoading && pdfAvailable !== true && (
                    <Card className="border-border/50 shadow-md">
                      <CardContent className="p-8 text-center space-y-3">
                        <div className="flex justify-center">
                          <div className="rounded-full bg-muted p-3">
                            <FileText className="h-6 w-6 text-muted-foreground" />
                          </div>
                        </div>
                        <p className="text-base font-semibold text-foreground">
                          PDF is unavailable
                        </p>
                        <p className="text-sm text-muted-foreground max-w-md mx-auto leading-relaxed">
                          The PDF could not be loaded. It may be behind a paywall, temporarily blocked (e.g. too many requests), or the link may be broken. Use the Raw Data view or the DOI link above to access the paper.
                        </p>
                      </CardContent>
                    </Card>
                  )}
                </div>
              )}

              {viewMode === 'pdf' && !currentPaper.pdfLink && (
                <Card className="border-border/50 shadow-md">
                  <CardContent className="p-8 text-center">
                    <div className="flex justify-center mb-3">
                      <div className="rounded-full bg-muted p-3">
                        <FileText className="h-6 w-6 text-muted-foreground" />
                      </div>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      PDF is not available for this paper. Use the plain‑text view or DOI instead.
                    </p>
                  </CardContent>
                </Card>
              )}

              {viewMode === 'plain' && (
                <Card className="border-border/50 shadow-md hover:shadow-lg transition-shadow duration-200">
                  <CardContent className="p-6 sm:p-8">
                    {isLoadingContent ? (
                      <div className="flex flex-col items-center justify-center py-16 gap-4">
                        <Loader2 className="h-10 w-10 animate-spin text-primary" />
                        <p className="text-sm text-muted-foreground">
                          Retrieving content from scholarly databases...
                        </p>
                      </div>
                    ) : (
                      <div className="paper-content space-y-8 text-sm leading-relaxed print:text-black">
                        {/* Paywall Notice */}
                        {isPaywalled && (
                          <div className="p-4 bg-yellow-500/10 dark:bg-yellow-500/5 border border-yellow-500/20 dark:border-yellow-500/10 rounded-lg">
                            <p className="text-sm text-yellow-700 dark:text-yellow-400 font-medium">
                              This paper appears to be behind a paywall. Only metadata and abstract are shown.
                            </p>
                          </div>
                        )}

                        {/* Determine what content we have */}
                        {(() => {
                          const hasFullText = currentPaper.fullText || scrapedFullText
                          const abstractContent = scrapedAbstract || currentPaper.abstract || 'No abstract available for this paper.'
                          const fullTextContent = currentPaper.fullText || scrapedFullText

                          return (
                            <>
                              {/* Always show Abstract section */}
                              <div className="space-y-3 pb-6 border-b border-border/50">
                                <div className="flex items-center gap-2">
                                  <div className="h-1 w-1 rounded-full bg-primary"></div>
                                  <h2 className="text-base font-bold text-foreground">Abstract</h2>
                                </div>
                                <p className="text-muted-foreground leading-relaxed pl-3">
                                  {abstractContent}
                                </p>
                                {contentSource && !isPaywalled && (
                                  <p className="text-xs text-muted-foreground pl-3 italic">
                                    Source: {contentSource}
                                  </p>
                                )}
                              </div>

                              {/* Show Full Text if available */}
                              {hasFullText && fullTextContent && (
                                <div className="space-y-3 pb-6 border-b border-border/50 last:border-0">
                                  <div className="flex items-center gap-2">
                                    <div className="h-1 w-1 rounded-full bg-primary"></div>
                                    <h2 className="text-base font-bold text-foreground">Full Content</h2>
                                  </div>
                                  <p className="text-muted-foreground whitespace-pre-wrap leading-relaxed pl-3">
                                    {fullTextContent}
                                  </p>
                                  {contentSource && !isPaywalled && (
                                    <p className="text-xs text-muted-foreground pl-3 italic">
                                      Content source: {contentSource}
                                    </p>
                                  )}
                                </div>
                              )}

                              {/* If no full text and no PDF, show summary/abstract as content */}
                              {!hasFullText && !currentPaper.pdfLink && !scrapedFullText && (
                                <div className="space-y-3">
                                  <div className="flex items-center gap-2">
                                    <div className="h-1 w-1 rounded-full bg-primary"></div>
                                    <h2 className="text-base font-bold text-foreground">Content</h2>
                                  </div>
                                  <p className="text-muted-foreground whitespace-pre-wrap leading-relaxed pl-3">
                                    {currentPaper.summary || abstractContent || 'No additional content available for this paper.'}
                                  </p>
                                </div>
                              )}
                            </>
                          )
                        })()}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>
        </div>
      </div>

      {/* Floating chatbot panel: answers about this paper only */}
      {isChatOpen && (
        <div className="fixed bottom-4 right-4 z-40 w-full max-w-md print:hidden">
          <Card className="border-border/60 shadow-xl bg-card/95 backdrop-blur">
            <CardContent className="p-0 flex flex-col max-h-[480px]">
              <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsChatOpen(false)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border/70 bg-card/90"
                  >
                    <img
                      src="/assist.png"
                      alt="Paper assistant"
                      className="h-6 w-6 rounded-full object-contain"
                    />
                  </button>
                  <div className="flex flex-col">
                    <span className="text-sm font-semibold leading-tight">Paper assistant</span>
                    <span className="text-[11px] text-muted-foreground leading-tight">
                      Answers using this paper only
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsChatOpen(false)}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full hover:bg-muted text-muted-foreground"
                  aria-label="Close chat"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-col max-h-[380px] min-h-[220px]">
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {chatMessages.length === 0 && (
                    <p className="text-xs sm:text-sm text-muted-foreground">
                      Ask a question and I’ll answer using only this paper’s content.
                    </p>
                  )}
                  {chatMessages.map((msg: { id: string; role: 'user' | 'assistant'; content: string }) => (
                    <div
                      key={msg.id}
                      className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[90%] rounded-lg px-3 py-2 text-sm ${
                          msg.role === 'user'
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-muted text-foreground border border-border/50'
                        }`}
                      >
                        <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                      </div>
                    </div>
                  ))}
                  {isChatLoading && (
                    <div className="flex justify-start">
                      <div className="rounded-lg px-3 py-2 bg-muted border border-border/50 text-sm text-muted-foreground flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Thinking…</span>
                      </div>
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>
                <div className="border-t border-border/60 p-3">
                  <div className="flex gap-2">
                    <Input
                      placeholder="Ask anything about this paper…"
                      value={chatInput}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setChatInput(e.target.value)}
                      onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault()
                          sendPaperChatMessage()
                        }
                      }}
                      className="flex-1 text-sm"
                      disabled={isChatLoading}
                    />
                    <Button
                      size="icon"
                      onClick={sendPaperChatMessage}
                      disabled={!chatInput.trim() || isChatLoading}
                      className="shrink-0"
                    >
                      <Send className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Abstract Dialog */}
      <Dialog open={showAbstractDialog} onOpenChange={setShowAbstractDialog}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Abstract</DialogTitle>
            <DialogDescription>
              {currentPaper?.title}
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap">
              {currentPaper?.abstract}
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAbstractDialog(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create Watchlist Dialog */}
      <Dialog open={showCreateWatchlistDialog} onOpenChange={setShowCreateWatchlistDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create New Watchlist</DialogTitle>
            <DialogDescription>
              Create a new watchlist to organize your papers
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <Input
              placeholder="Enter watchlist name"
              value={newWatchlistName}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewWatchlistName(e.target.value)}
              onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => {
                if (e.key === 'Enter') {
                  createWatchlist()
                }
              }}
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setShowCreateWatchlistDialog(false)
              setNewWatchlistName('')
            }}>
              Cancel
            </Button>
            <Button onClick={createWatchlist}>
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}