import { useState, useRef, useEffect, useCallback } from 'react'
import { useNavigate, Link, useLocation } from 'react-router-dom'
import Logo from '@/components/Logo.png'
import Logo2 from '@/components/Logo2.png'
import { useTheme } from '@/components/ThemeProvider'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { supabase, getAuthHeaders } from '@/lib/supabase'
import { apiFetch } from '@/lib/api'
import type { User as SupabaseUser } from '@supabase/supabase-js'
import { Search, MoreVertical, ArrowRight, Loader2, Clock, Bookmark, Sparkles, Sun, Moon, User, Settings, LogOut, Plus, ChevronDown, FileText, ExternalLink, Copy } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useToast } from '@/components/ui/use-toast'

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
    const last = parts.at(-1)
    return (parts[0][0] + (last?.[0] ?? '')).toUpperCase().slice(0, 2)
  }
  return displayName.slice(0, 2).toUpperCase() || 'U'
}

interface RecentSearch {
  id: string
  title: string
  timestamp: string
}

function formatRecentTimestamp(iso: string): string {
  try {
    const d = new Date(iso)
    const now = new Date()
    const diffMs = now.getTime() - d.getTime()
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMs / 3600000)
    const diffDays = Math.floor(diffMs / 86400000)
    if (diffMins < 1) return 'Just now'
    if (diffMins < 60) return `${diffMins}m ago`
    if (diffHours < 24) return `${diffHours}h ago`
    if (diffDays < 7) return `${diffDays}d ago`
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric',
    })
  } catch {
    return iso
  }
}

const findPapersNavItems = [
  { id: 'find-papers' as const, name: 'Find papers', href: null, icon: Search },
  { id: 'recents' as const, name: 'Recents', href: null, icon: Clock },
  { id: 'watchlist' as const, name: 'Watchlist', href: null, icon: Bookmark },
]

export default function FindPapersPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { theme, toggleTheme } = useTheme()
  const { toast } = useToast()
  const [user, setUser] = useState<SupabaseUser | null>(null)
  const [selectedTool, setSelectedTool] = useState<'find-papers' | 'paper-chat' | 'recents' | 'watchlist'>('find-papers')
  const [input, setInput] = useState('')
  const [isTyping, setIsTyping] = useState(false)
  const [displayedText, setDisplayedText] = useState('')
  const [placeholderText, setPlaceholderText] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  // Watchlists from localStorage (same key as Paper Search page)
  const [watchlistNames, setWatchlistNames] = useState<string[]>([])
  const [watchlistCounts, setWatchlistCounts] = useState<Record<string, number>>({})
  const [watchlistPapers, setWatchlistPapers] = useState<Record<string, any[]>>({})
  const [expandedWatchlist, setExpandedWatchlist] = useState<string | null>(null)
  useEffect(() => {
    try {
      const stored = localStorage.getItem('paperWatchlists')
      if (stored) {
        const parsed = JSON.parse(stored)
        const names: string[] = parsed.names || ['My Watchlist']
        const counts: Record<string, number> = {}
        const lists = parsed.watchlists || {}
        const papersByList: Record<string, any[]> = {}
        names.forEach((name: string) => {
          counts[name] = Array.isArray(lists[name]) ? lists[name].length : 0
          const papers = parsed.papers?.[name] || []
          papersByList[name] = Array.isArray(papers) ? papers : []
        })
        setWatchlistNames(names)
        setWatchlistCounts(counts)
        setWatchlistPapers(papersByList)
      } else {
        setWatchlistNames(['My Watchlist'])
        setWatchlistCounts({ 'My Watchlist': 0 })
        setWatchlistPapers({ 'My Watchlist': [] })
      }
    } catch {
      setWatchlistNames(['My Watchlist'])
      setWatchlistCounts({ 'My Watchlist': 0 })
      setWatchlistPapers({})
    }
  }, [selectedTool])

  // Recent searches from DB (fetch when on Recents tab or on mount for Find papers section)
  const [recentSearches, setRecentSearches] = useState<RecentSearch[]>([])
  const [recentSearchesLoading, setRecentSearchesLoading] = useState(false)
  const fetchRecentSearches = useCallback(async () => {
    setRecentSearchesLoading(true)
    try {
      const headers = await getAuthHeaders()
      const res = await apiFetch('/api/papers/recent', { headers })
      const data = await res.json().catch(() => ({ recentSearches: [] }))
      setRecentSearches(data.recentSearches || [])
    } catch {
      setRecentSearches([])
    } finally {
      setRecentSearchesLoading(false)
    }
  }, [])
  useEffect(() => {
    fetchRecentSearches()
  }, [fetchRecentSearches])

  // Refetch recents when user opens the Recents tab so the list is always up to date
  useEffect(() => {
    if (selectedTool === 'recents') {
      fetchRecentSearches()
    }
  }, [selectedTool, fetchRecentSearches])

  const isDark = theme === 'dark'
  const displayName = getDisplayName(user)
  const initials = getInitials(displayName)

  useEffect(() => {
    const client = supabase
    if (!client) return
    const setSession = async () => {
      const { data: { session } } = await client.auth.getSession()
      setUser(session?.user ?? null)
    }
    setSession()
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
    })
    return () => subscription.unsubscribe()
  }, [])

  const handleLogout = async () => {
    if (supabase) {
      await supabase.auth.signOut()
    }
    navigate('/login')
  }

  const fullText = 'Find relevant papers'
  const fullPlaceholder = 'Enter a topic, title, or keyword to search...'

  // Typing animation effect for heading
  useEffect(() => {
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
  }, [])

  // Typing animation effect for placeholder
  useEffect(() => {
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
        } else if (typingInterval) {
          clearInterval(typingInterval)
          typingInterval = null
        }
      }, 50) // Faster typing for placeholder
    }, delay)

    return () => {
      clearTimeout(timeout)
      if (typingInterval) {
        clearInterval(typingInterval)
      }
    }
  }, [fullText.length, fullPlaceholder.length])

  const handleSend = async () => {
    const text = input.trim()
    if (!text || isTyping) return

    setIsTyping(true)
    
    // Navigate to search results page with the query
    navigate(`/paper-search?q=${encodeURIComponent(text)}`)
    
    setInput('')
    setIsTyping(false)
  }

  const handleNavClick = (item: (typeof findPapersNavItems)[number]) => {
    if (item.href) {
      navigate(item.href)
      return
    }
    setSelectedTool(item.id)
  }

  const handleRemovePaperFromWatchlist = (watchlistName: string, paperId: string) => {
    try {
      const stored = localStorage.getItem('paperWatchlists')
      if (!stored) return
      const parsed = JSON.parse(stored)
      const watchlistsObj: Record<string, string[]> = parsed.watchlists || {}
      const papersObj: Record<string, any[]> = parsed.papers || {}

      if (Array.isArray(watchlistsObj[watchlistName])) {
        watchlistsObj[watchlistName] = watchlistsObj[watchlistName].filter((id) => id !== paperId)
      }
      if (Array.isArray(papersObj[watchlistName])) {
        papersObj[watchlistName] = papersObj[watchlistName].filter((p) => p.id !== paperId)
      }

      const newCounts = { ...watchlistCounts, [watchlistName]: (watchlistCounts[watchlistName] || 0) - 1 }
      const newPapers = {
        ...watchlistPapers,
        [watchlistName]: (watchlistPapers[watchlistName] || []).filter((p: any) => p.id !== paperId),
      }

      setWatchlistCounts(newCounts)
      setWatchlistPapers(newPapers)

      localStorage.setItem(
        'paperWatchlists',
        JSON.stringify({
          watchlists: watchlistsObj,
          names: watchlistNames,
          papers: papersObj,
        }),
      )
    } catch {
      // Ignore storage errors in this view; user can still manage via results page
    }
  }

  const handleCopyCitation = (paper: any) => {
    const title = paper.title || 'Untitled'
    const authors = Array.isArray(paper.authors) ? paper.authors.join(', ') : paper.authors || ''
    const year = paper.year || ''
    const venue = paper.venue || paper.journal || paper.conference || ''
    const parts = [authors, `(${year})`.trim(), title, venue].filter(Boolean)
    const citation = parts.join('. ')
    try {
      void navigator.clipboard.writeText(citation)
      toast({
        title: 'Citation copied',
        description: 'A simple citation string is now in your clipboard.',
      })
    } catch {
      toast({
        title: 'Could not copy citation',
        description: 'Your browser blocked clipboard access.',
        variant: 'destructive',
      })
    }
  }

  return (
    <div className="flex flex-col min-h-screen home-page-bg">
      {/* Top Navbar - same style as HomePage TopNav */}
      <header className="fixed top-0 left-0 right-0 z-50 h-14 bg-background/80 dark:bg-background/80 backdrop-blur-xl backdrop-saturate-150">
        <div className="flex h-full items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <Link to="/home" className="flex items-center gap-2 shrink-0" aria-label="Go to homepage">
              <img src={theme === 'dark' ? Logo2 : Logo} alt="PaperStudio" className="h-8 w-auto object-contain shrink-0" />
            </Link>
          </div>

          <nav className="flex items-center justify-center gap-1 overflow-x-auto py-1 scrollbar-none flex-1 max-w-2xl">
            {findPapersNavItems.map((item) => {
              const isActive = item.href ? location.pathname === item.href : selectedTool === item.id
              const content = (
                <>
                  <item.icon className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap">{item.name}</span>
                </>
              )
              const className = cn(
                'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors shrink-0',
                isActive
                  ? 'bg-primary/15 dark:bg-primary/20 text-primary border border-primary/20 dark:border-primary/30 backdrop-blur-sm shadow-sm'
                  : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
              )
              if (item.href) {
                return (
                  <Link key={item.id} to={item.href} className={className}>
                    {content}
                  </Link>
                )
              }
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item)}
                  className={className}
                >
                  {content}
                </button>
              )
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              className="h-9 w-9 shrink-0"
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
                  <Link to="/settings" className="flex items-center gap-2 cursor-pointer">
                    <Settings className="h-4 w-4" />
                    Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleLogout} className="flex items-center gap-2 cursor-pointer text-destructive focus:text-destructive">
                  <LogOut className="h-4 w-4" />
                  Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      {/* Main Content - offset for fixed header */}
      <div className="flex-1 flex flex-col pt-14 min-h-0">
        {selectedTool === 'watchlist' && (
          <div className="flex-1 overflow-y-auto">
            <div className="max-w-2xl mx-auto px-4 py-6 sm:py-8">
              <h2 className="text-lg font-semibold text-foreground flex items-center gap-2 mb-6">
                <Bookmark className="h-5 w-5 text-muted-foreground" />
                Your watchlists
              </h2>
              <p className="text-sm text-muted-foreground mb-4">
                Add papers to watchlists from search results. Use them when drafting Literature Review or References in Paper Chat or when you want a focused reading list.
              </p>
              {watchlistNames.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border/80 bg-muted/20 p-8 text-center">
                  <Bookmark className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                  <p className="text-sm font-medium text-foreground mb-1">No watchlists yet</p>
                  <p className="text-xs text-muted-foreground mb-4">Search for papers and add them to a watchlist to see them here.</p>
                  <Button variant="outline" size="sm" className="gap-2" onClick={() => navigate('/paper-search')}>
                    <Plus className="h-4 w-4" />
                    Find papers to add
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  {watchlistNames.map((name) => {
                    const papers = watchlistPapers[name] || []
                    return (
                      <div
                        key={name}
                        className="p-3 rounded-xl border border-border/60 hover:border-border hover:bg-card/80 dark:hover:bg-card/50 transition-all group"
                      >
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-lg bg-primary/10 dark:bg-primary/20 flex items-center justify-center flex-shrink-0">
                            <Bookmark className="h-4 w-4 text-primary" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-foreground truncate">{name}</p>
                            <span className="text-xs text-muted-foreground">
                              {watchlistCounts[name] ?? 0} saved paper
                              {(watchlistCounts[name] ?? 0) === 1 ? '' : 's'}
                            </span>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="gap-1.5 text-muted-foreground hover:text-foreground shrink-0"
                            onClick={() => setExpandedWatchlist(expandedWatchlist === name ? null : name)}
                          >
                            {expandedWatchlist === name ? 'Hide papers' : 'View papers'}
                            <ChevronDown
                              className={cn(
                                'h-4 w-4 transition-transform',
                                expandedWatchlist === name ? 'rotate-180' : 'rotate-0',
                              )}
                            />
                          </Button>
                        </div>
                        {expandedWatchlist === name && (
                          <div className="mt-3 space-y-2 border-t border-border/60 pt-3">
                            {papers.length === 0 ? (
                              <p className="text-xs text-muted-foreground">No papers in this watchlist yet.</p>
                            ) : (
                              papers.map((paper: any) => (
                                <div
                                  key={paper.id}
                                  className="flex flex-col gap-2 rounded-lg border border-border/70 bg-muted/60 dark:bg-muted/40 px-3 py-2 hover:border-primary/50 hover:bg-muted/80 dark:hover:bg-muted/60 transition-colors"
                                >
                                  <div className="flex items-start gap-2">
                                    <div className="mt-0.5 flex h-6 w-6 items-center justify-center rounded-md bg-background/70 dark:bg-background/40">
                                      <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <p className="line-clamp-2 text-xs sm:text-sm font-medium text-foreground">
                                        {paper.title || 'Untitled'}
                                      </p>
                                      {Array.isArray(paper.authors) && paper.authors.length > 0 && (
                                        <p className="mt-0.5 text-[11px] text-muted-foreground line-clamp-1">
                                          {paper.authors.join(', ')}
                                        </p>
                                      )}
                                      {(paper.venue || paper.journal || paper.conference || paper.year) && (
                                        <p className="mt-0.5 text-[11px] text-muted-foreground line-clamp-1">
                                          {[paper.venue || paper.journal || paper.conference, paper.year]
                                            .filter(Boolean)
                                            .join(' • ')}
                                        </p>
                                      )}
                                      {paper.abstract && (
                                        <p className="mt-1.5 text-[11px] text-muted-foreground line-clamp-2">
                                          {paper.abstract}
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                  <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2 pt-1">
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      onClick={() =>
                                        navigate(`/paper/${paper.id}`, {
                                          state: { paper },
                                        })
                                      }
                                    >
                                      View detail
                                    </Button>
                                    {paper.url && (
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        asChild
                                      >
                                        <a
                                          href={paper.url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1.5"
                                        >
                                          <ExternalLink className="h-3 w-3" />
                                          Open paper
                                        </a>
                                      </Button>
                                    )}
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      className="gap-1.5"
                                      onClick={() => handleCopyCitation(paper)}
                                    >
                                      <Copy className="h-3 w-3" />
                                      Copy citation
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      className="text-destructive border-destructive/40 hover:bg-destructive/10"
                                      onClick={() => handleRemovePaperFromWatchlist(name, paper.id)}
                                    >
                                      Remove
                                    </Button>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {selectedTool === 'recents' && (
          <div className="flex-1 overflow-y-auto">
            <div className="max-w-2xl mx-auto px-4 py-6 sm:py-8">
              <h2 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
                <Clock className="h-5 w-5 text-muted-foreground" />
                Recent searches
              </h2>
              <div className="space-y-1.5">
                {recentSearchesLoading && (
                  <div className="flex items-center justify-center py-8 text-muted-foreground">
                    <Loader2 className="h-6 w-6 animate-spin mr-2" />
                    <span className="text-sm">Loading recent searches…</span>
                  </div>
                )}
                {!recentSearchesLoading && recentSearches.length === 0 && (
                  <p className="text-sm text-muted-foreground py-6 text-center">
                    No recent searches. Run a search from Find papers to see them here.
                  </p>
                )}
                {!recentSearchesLoading && recentSearches.length > 0 && recentSearches.map((activity) => (
                  <button
                    key={activity.id}
                    type="button"
                    onClick={() => navigate(`/paper-search?q=${encodeURIComponent(activity.title)}`)}
                    className="flex items-center gap-3 p-3 rounded-xl border border-border/60 hover:bg-card/80 dark:hover:bg-card/50 transition-all cursor-pointer group w-full text-left"
                  >
                    <div className="h-9 w-9 rounded-lg bg-primary/10 dark:bg-primary/20 flex items-center justify-center flex-shrink-0">
                      <Search className="h-4 w-4 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{activity.title}</p>
                      <span className="text-xs text-muted-foreground">{formatRecentTimestamp(activity.timestamp)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => e.stopPropagation()}
                      className="flex-shrink-0 p-2 rounded-lg opacity-0 group-hover:opacity-100 hover:bg-muted transition-all"
                      aria-label="More options"
                    >
                      <MoreVertical className="h-4 w-4 text-muted-foreground" />
                    </button>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {selectedTool === 'find-papers' && (
          <div className="flex-1 flex flex-col overflow-y-auto">
            <div className="flex flex-col items-center justify-center flex-1 px-4 py-8 sm:py-12 min-h-0">
              <div className="w-full max-w-2xl mx-auto space-y-6 sm:space-y-8">
                <div className="text-center space-y-2">
                  <h2 className="text-2xl sm:text-3xl font-semibold text-foreground tracking-tight">
                    {displayedText}
                    <span className="animate-pulse text-primary">|</span>
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Discover research papers by topic, title, or keyword
                  </p>
                </div>

                <div className="relative">
                  <div className="flex items-center w-full rounded-2xl bg-muted/50 dark:bg-muted/30 border border-border/80 shadow-sm hover:border-border focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/10 transition-all duration-200 pl-4 pr-2 py-2">
                    <Search className="h-4 w-4 text-muted-foreground flex-shrink-0 mr-2" />
                    <input
                      ref={inputRef}
                      type="text"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && input.trim() && !isTyping) {
                          handleSend()
                        }
                      }}
                      disabled={isTyping}
                      placeholder={placeholderText || 'e.g. machine learning, facial recognition, transformers...'}
                      className="flex-1 min-w-0 border-none outline-none bg-transparent text-foreground text-sm py-2 placeholder:text-muted-foreground focus:ring-0"
                    />
                    <button
                      type="button"
                      onClick={handleSend}
                      disabled={!input.trim() || isTyping}
                      className={cn(
                        "flex-shrink-0 w-9 h-9 rounded-xl flex items-center justify-center transition-all",
                        input.trim() && !isTyping
                          ? "bg-primary text-primary-foreground hover:bg-primary/90"
                          : "bg-muted text-muted-foreground cursor-not-allowed"
                      )}
                    >
                      {isTyping ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ArrowRight className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2 text-center">
                    Press Enter to search
                  </p>
                </div>

                <div className="flex flex-wrap justify-center gap-2">
                  {['machine learning', 'computer vision', 'natural language processing'].map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => {
                        setInput(suggestion)
                        inputRef.current?.focus()
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-muted/70 hover:bg-muted text-muted-foreground hover:text-foreground border border-transparent hover:border-border/80 transition-colors"
                    >
                      <Sparkles className="h-3 w-3" />
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

