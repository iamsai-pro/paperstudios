import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Slider } from '@/components/ui/slider'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import Logo from '@/components/Logo.png'
import Logo2 from '@/components/Logo2.png'
import { useTheme } from '@/components/ThemeProvider'
import { supabase, getAuthHeaders } from '@/lib/supabase'
import { apiFetch } from '@/lib/api'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import type { User as SupabaseUser, AuthChangeEvent, Session } from '@supabase/supabase-js'
import { 
  Search, 
  ChevronDown, 
  Filter, 
  Plus, 
  BookOpen, 
  FileText, 
  ExternalLink,
  RefreshCw,
  Bookmark,
  BookmarkCheck,
  Edit,
  Trash2,
  Check,
  Lock,
  Unlock,
  AlertCircle,
  WifiOff,
  Clock,
  Sun,
  Moon,
  User,
  Settings,
  LogOut
} from 'lucide-react'
import { useToast } from '@/components/ui/use-toast'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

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

type ColumnField = 'title' | 'journalYear' | 'citations' | 'summary' | 'doi' | 'authors'

interface ColumnConfig {
  id: string
  field: ColumnField
  label: string
  visible: boolean
  width?: number // Column width in pixels
}

const COLUMN_STORAGE_KEY = 'paperSearchColumnsConfig'

const DEFAULT_COLUMNS: ColumnConfig[] = [
  { id: 'title', field: 'title', label: 'Title', visible: true, width: 300 },
  { id: 'journalYear', field: 'journalYear', label: 'Journal / Year', visible: true, width: 140 },
  { id: 'citations', field: 'citations', label: 'Citations', visible: true, width: 100 },
  { id: 'summary', field: 'summary', label: 'Summary', visible: true, width: 600 }, // Increased width for summaries
  { id: 'doi', field: 'doi', label: 'DOI', visible: false, width: 200 },
]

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

export default function PaperSearchResultsPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const query = searchParams.get('q') || ''
  const { toast } = useToast()
  const { theme, toggleTheme } = useTheme()
  const [searchInput, setSearchInput] = useState(query)
  const [user, setUser] = useState<SupabaseUser | null>(null)
  
  const [papers, setPapers] = useState<Paper[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(true)
  const [currentOffset, setCurrentOffset] = useState(0)
  
  // Error state management
  const [error, setError] = useState<{
    message: string
    type: 'network' | 'server' | 'timeout' | 'unknown'
    retryable: boolean
    retryCount: number
  } | null>(null)
  const [retryDelay, setRetryDelay] = useState(0)
  // Load watchlists from localStorage on mount
  const loadWatchlistsFromStorage = (): { watchlists: Record<string, Set<string>>; names: string[] } => {
    try {
      const stored = localStorage.getItem('paperWatchlists')
      if (stored) {
        const parsed = JSON.parse(stored)
        // Convert arrays back to Sets
        const watchlists: Record<string, Set<string>> = {}
        Object.keys(parsed.watchlists || {}).forEach(name => {
          watchlists[name] = new Set(parsed.watchlists[name] || [])
        })
        return { watchlists, names: parsed.names || ['My Watchlist'] }
      }
    } catch (error) {
      console.error('Error loading watchlists from storage:', error)
    }
    return { watchlists: { 'My Watchlist': new Set() }, names: ['My Watchlist'] }
  }

  // Watchlists: Map of watchlist name to Set of paper IDs
  const [watchlists, setWatchlists] = useState<Record<string, Set<string>>>(() => {
    return loadWatchlistsFromStorage().watchlists
  })
  const [watchlistNames, setWatchlistNames] = useState<string[]>(() => {
    return loadWatchlistsFromStorage().names
  })
  const [showCreateWatchlistDialog, setShowCreateWatchlistDialog] = useState(false)
  const [newWatchlistName, setNewWatchlistName] = useState('')
  const [editingWatchlist, setEditingWatchlist] = useState<string | null>(null)
  const [editingWatchlistName, setEditingWatchlistName] = useState('')
  
  // Filter states (applied filters)
  const [hasPDF, setHasPDF] = useState(false)
  const [publicationDateRange, setPublicationDateRange] = useState<[number, number]>([1970, new Date().getFullYear()])
  const [dateFromMonth, setDateFromMonth] = useState(1)
  const [dateFromYear, setDateFromYear] = useState(1970)
  const [dateToMonth, setDateToMonth] = useState(12)
  const [dateToYear, setDateToYear] = useState(new Date().getFullYear())
  const [showFiltersDropdown, setShowFiltersDropdown] = useState(false)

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
  
  // Paper access filter: all | unlocked (has PDF/full text) | locked (no access)
  const [paperAccessFilter, setPaperAccessFilter] = useState<'all' | 'unlocked' | 'locked'>('all')

  // Sort state
  const [sortOption, setSortOption] = useState<'most-relevant' | 'most-recent' | 'least-recent' | 'most-cited' | 'least-cited' | 'title-alphabetical'>('most-relevant')
  const [showSortDropdown, setShowSortDropdown] = useState(false)

  const getSortLabel = (opt: typeof sortOption): string => {
    switch (opt) {
      case 'most-relevant':
        return 'Most relevant'
      case 'most-recent':
        return 'Most recent'
      case 'least-recent':
        return 'Least recent'
      case 'most-cited':
        return 'Most cited'
      case 'least-cited':
        return 'Least cited'
      case 'title-alphabetical':
      default:
        return 'Title (A–Z)'
    }
  }

  // Column configuration state
  const loadColumnsFromStorage = (): ColumnConfig[] => {
    try {
      const stored = localStorage.getItem(COLUMN_STORAGE_KEY)
      if (!stored) return DEFAULT_COLUMNS
      const parsed = JSON.parse(stored) as ColumnConfig[]
      if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_COLUMNS
      // Filter out authors column and map remaining columns
      return parsed
        .filter((col) => col.field !== 'authors') // Remove authors column
        .map((col) => ({
          ...col,
          // Guard against old configs
          visible: typeof col.visible === 'boolean' ? col.visible : true,
        }))
    } catch {
      return DEFAULT_COLUMNS
    }
  }

  // Helper function to ensure authors column is always filtered out
  const filterAuthorsColumn = (cols: ColumnConfig[]): ColumnConfig[] => {
    return cols.filter((col) => col.field !== 'authors')
  }

  const [columns, setColumns] = useState<ColumnConfig[]>(() => filterAuthorsColumn(loadColumnsFromStorage()))

  // One-time cleanup: Remove authors column from saved config on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(COLUMN_STORAGE_KEY)
      if (stored) {
        const parsed = JSON.parse(stored) as ColumnConfig[]
        const hasAuthors = parsed.some((col) => col.field === 'authors')
        if (hasAuthors) {
          // Remove authors column and save back
          const cleaned = filterAuthorsColumn(parsed)
          localStorage.setItem(COLUMN_STORAGE_KEY, JSON.stringify(cleaned))
          // Update state (already filtered by filterAuthorsColumn)
          setColumns(cleaned)
        }
      }
    } catch {
      // ignore storage errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []) // Run once on mount

  useEffect(() => {
    try {
      // Filter out authors column before saving
      const columnsToSave = filterAuthorsColumn(columns)
      localStorage.setItem(COLUMN_STORAGE_KEY, JSON.stringify(columnsToSave))
    } catch {
      // ignore storage errors
    }
  }, [columns])

  // Wrapper for setColumns that always filters out authors
  // Memoized with useCallback to prevent unnecessary re-renders and event listener churn
  const setColumnsSafe = useCallback((newColumns: ColumnConfig[] | ((prev: ColumnConfig[]) => ColumnConfig[])) => {
    if (typeof newColumns === 'function') {
      setColumns((prev: ColumnConfig[]) => filterAuthorsColumn(newColumns(prev)))
    } else {
      setColumns(filterAuthorsColumn(newColumns))
    }
  }, [])

  // Column resizing state
  const [resizingColumnId, setResizingColumnId] = useState<string | null>(null)
  const [resizeStartX, setResizeStartX] = useState(0)
  const [resizeStartWidth, setResizeStartWidth] = useState(0)

  // Handle column resize start
  const handleResizeStart = (e: React.MouseEvent, columnId: string, currentWidth: number) => {
    e.preventDefault()
    e.stopPropagation()
    setResizingColumnId(columnId)
    setResizeStartX(e.clientX)
    setResizeStartWidth(currentWidth)
  }

  // Handle column resize
  useEffect(() => {
    if (!resizingColumnId) return

    const handleMouseMove = (e: MouseEvent) => {
      const diff = e.clientX - resizeStartX
      const newWidth = Math.max(50, resizeStartWidth + diff) // Minimum width of 50px

      setColumnsSafe((prev: ColumnConfig[]) =>
        prev.map((col: ColumnConfig) =>
          col.id === resizingColumnId ? { ...col, width: newWidth } : col
        )
      )
    }

    const handleMouseUp = () => {
      setResizingColumnId(null)
    }

    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)

    return () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
    }
  }, [resizingColumnId, resizeStartX, resizeStartWidth, setColumnsSafe])

  // Temporary filter states (for Apply/Cancel)
  const [tempHasPDF, setTempHasPDF] = useState(false)
  const [tempPaperAccessFilter, setTempPaperAccessFilter] = useState<'all' | 'unlocked' | 'locked'>('all')
  const [tempDateFromMonth, setTempDateFromMonth] = useState(1)
  const [tempDateFromYear, setTempDateFromYear] = useState(1970)
  const [tempDateToMonth, setTempDateToMonth] = useState(12)
  const [tempDateToYear, setTempDateToYear] = useState(new Date().getFullYear())
  
  // Calculate active filters count
  const currentYear = new Date().getFullYear()
  const hasDateFilter = publicationDateRange[0] !== 1970 || publicationDateRange[1] !== currentYear
  const activeFilters = (hasPDF ? 1 : 0) + 
    (hasDateFilter ? 1 : 0) + 
    (paperAccessFilter !== 'all' ? 1 : 0)

  // Sync search input with URL query when it changes externally
  useEffect(() => {
    setSearchInput(query)
  }, [query])

  // Initialize editing watchlist name when dialog opens
  useEffect(() => {
    if (editingWatchlist) {
      setEditingWatchlistName(editingWatchlist)
    }
  }, [editingWatchlist])

  // Initialize temp filter states when dropdown opens
  useEffect(() => {
    if (showFiltersDropdown) {
      setTempHasPDF(hasPDF)
      setTempPaperAccessFilter(paperAccessFilter)
      setTempDateFromMonth(dateFromMonth)
      setTempDateFromYear(dateFromYear)
      setTempDateToMonth(dateToMonth)
      setTempDateToYear(dateToYear)
    }
  }, [showFiltersDropdown, hasPDF, paperAccessFilter, dateFromMonth, dateFromYear, dateToMonth, dateToYear])

  // Sync date inputs with slider
  useEffect(() => {
    setPublicationDateRange([dateFromYear, dateToYear])
  }, [dateFromYear, dateToYear])

  // Sync slider with date inputs (temp state)
  const handleSliderChange = (values: number[]) => {
    setTempDateFromYear(values[0])
    setTempDateToYear(values[1])
  }

  // Apply filters
  const handleApplyFilters = () => {
    setHasPDF(tempHasPDF)
    setPaperAccessFilter(tempPaperAccessFilter)
    setDateFromMonth(tempDateFromMonth)
    setDateFromYear(tempDateFromYear)
    setDateToMonth(tempDateToMonth)
    setDateToYear(tempDateToYear)
    setShowFiltersDropdown(false)
  }

  // Cancel filters
  const handleCancelFilters = () => {
    setTempHasPDF(hasPDF)
    setTempPaperAccessFilter(paperAccessFilter)
    setTempDateFromMonth(dateFromMonth)
    setTempDateFromYear(dateFromYear)
    setTempDateToMonth(dateToMonth)
    setTempDateToYear(dateToYear)
    setShowFiltersDropdown(false)
  }

  // Production-ready error handling with retry logic
  const searchPapers = async (
    searchQuery: string, 
    offset: number = 0, 
    append: boolean = false,
    retryAttempt: number = 0
  ) => {
    const MAX_RETRIES = 3
    const RETRY_DELAYS = [1000, 2000, 4000] // Exponential backoff: 1s, 2s, 4s
    
    if (offset === 0) {
      setIsLoading(true)
      setError(null) // Clear previous errors on new search
    } else {
      setIsLoadingMore(true)
    }
    
    try {
      // Create abort controller for timeout
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 30000) // 30 second timeout
      
      let response: Response
      try {
        const url = `/api/papers/search?q=${encodeURIComponent(searchQuery)}&limit=10&offset=${offset}`
        const authHeaders = await getAuthHeaders()
        response = await apiFetch(url, {
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            ...authHeaders,
          },
        })
        
        clearTimeout(timeoutId)
      } catch (fetchError: any) {
        clearTimeout(timeoutId)
        // Re-throw fetch errors (network errors, abort errors, etc.)
        throw fetchError
      }
      
      // Handle HTTP errors
      if (!response.ok) {
        let errorMessage = 'Failed to search papers'
        let errorType: 'network' | 'server' | 'timeout' | 'unknown' = 'server'
        let retryable = false
        
        if (response.status >= 500) {
          errorMessage = 'Server error. Please try again in a moment.'
          errorType = 'server'
          retryable = true
        } else if (response.status === 429) {
          errorMessage = 'Too many requests. Please wait a moment and try again.'
          errorType = 'server'
          retryable = true
        } else if (response.status === 404) {
          errorMessage = 'Search service not available. Please try again later.'
          errorType = 'server'
          retryable = false
        } else if (response.status >= 400 && response.status < 500) {
          try {
            const errorData = await response.json()
            errorMessage = errorData.error || errorData.message || 'Invalid request. Please check your search query.'
          } catch {
            errorMessage = 'Invalid request. Please check your search query.'
          }
          errorType = 'server'
          retryable = false
        }
        
        throw {
          message: errorMessage,
          type: errorType,
          retryable,
          status: response.status,
        }
      }
      
      const data = await response.json()
      
      // Validate response structure
      if (!data || typeof data !== 'object') {
        throw {
          message: 'Invalid response from server. Please try again.',
          type: 'server' as const,
          retryable: true,
        }
      }
      
      if (data.success && data.papers && Array.isArray(data.papers)) {
        // Success - clear any errors
        setError(null)
        setRetryDelay(0)
        
        if (append) {
          setPapers((prev: Paper[]) => [...prev, ...data.papers])
        } else {
          setPapers(data.papers)
        }
        setHasMore(data.hasMore !== false && data.papers.length > 0)
        setCurrentOffset(offset + data.papers.length)
      } else {
        throw {
          message: data.error || 'Invalid response format. Please try again.',
          type: 'server' as const,
          retryable: true,
        }
      }
    } catch (error: any) {
      // Handle different error types
      let errorMessage = 'An unexpected error occurred'
      let errorType: 'network' | 'server' | 'timeout' | 'unknown' = 'unknown'
      let retryable = true
      
      if (error.name === 'AbortError' || error.message?.includes('timeout')) {
        errorMessage = 'Request timed out. Please check your connection and try again.'
        errorType = 'timeout'
        retryable = true
      } else if (error.message?.includes('Failed to fetch') || error.message?.includes('NetworkError')) {
        errorMessage = 'Network error. Please check your internet connection and try again.'
        errorType = 'network'
        retryable = true
      } else if (error.type) {
        // Structured error from our handling
        errorMessage = error.message
        errorType = error.type
        retryable = error.retryable
      } else {
        // Unknown error
        errorMessage = error.message || 'An unexpected error occurred. Please try again.'
        errorType = 'unknown'
        retryable = true
      }
      
      // Log error for monitoring (production: send to error tracking service)
      console.error('[PaperSearch] Error:', {
        query: searchQuery,
        offset,
        retryAttempt,
        error: error.message || error,
        type: errorType,
        timestamp: new Date().toISOString(),
      })
      
      // Retry logic for retryable errors
      if (retryable && retryAttempt < MAX_RETRIES) {
        const delay = RETRY_DELAYS[retryAttempt] || RETRY_DELAYS[RETRY_DELAYS.length - 1]
        setRetryDelay(delay)
        setError({
          message: `${errorMessage} Retrying in ${delay / 1000}s...`,
          type: errorType,
          retryable: true,
          retryCount: retryAttempt + 1,
        })
        
        // Auto-retry after delay
        setTimeout(() => {
          setRetryDelay(0)
          searchPapers(searchQuery, offset, append, retryAttempt + 1)
        }, delay)
        
        return
      }
      
      // Max retries reached or non-retryable error
      // Use the error type's retryability so users can still manually retry after auto-retries are exhausted
      setError({
        message: errorMessage,
        type: errorType,
        retryable,
        retryCount: retryAttempt,
      })
      
      // Show user-friendly error toast
      toast({
        title: 'Search Error',
        description: errorMessage,
        variant: 'destructive',
        duration: 5000,
      })
      
      // Clear papers on error (unless appending)
      if (!append) {
        setPapers([])
        setHasMore(false)
      }
    } finally {
      setIsLoading(false)
      setIsLoadingMore(false)
    }
  }

  // Load more papers
  const loadMorePapers = useCallback(async () => {
    if (!isLoadingMore && hasMore && query) {
      await searchPapers(query, currentOffset, true)
    }
  }, [isLoadingMore, hasMore, query, currentOffset])

  useEffect(() => {
    if (query) {
      setCurrentOffset(0)
      setHasMore(true)
      searchPapers(query, 0, false)
    } else {
      setIsLoading(false)
      setPapers([])
      setHasMore(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query])

  // Infinite scroll - detect when user reaches bottom
  useEffect(() => {
    const handleScroll = () => {
      const scrollContainer = document.querySelector('.flex-1.overflow-auto')
      if (!scrollContainer) return

      const { scrollTop, scrollHeight, clientHeight } = scrollContainer
      const isNearBottom = scrollTop + clientHeight >= scrollHeight - 100 // 100px threshold

      if (isNearBottom && hasMore && !isLoadingMore && !isLoading && query) {
        loadMorePapers()
      }
    }

    const scrollContainer = document.querySelector('.flex-1.overflow-auto')
    if (scrollContainer) {
      scrollContainer.addEventListener('scroll', handleScroll)
      return () => {
        scrollContainer.removeEventListener('scroll', handleScroll)
      }
    }
  }, [hasMore, isLoadingMore, isLoading, query, loadMorePapers])

  // Apply filters to papers
  const filteredPapers = useMemo(() => {
    let filtered = [...papers]

    // Filter by PDF availability
    if (hasPDF) {
      filtered = filtered.filter(paper => paper.fullTextAvailable || paper.pdfLink)
    }

    // Filter by locked / unlocked (access)
    const isUnlocked = (p: typeof papers[0]) => !!(p.fullTextAvailable || p.pdfLink || p.fullText)
    if (paperAccessFilter === 'unlocked') {
      filtered = filtered.filter(isUnlocked)
    } else if (paperAccessFilter === 'locked') {
      filtered = filtered.filter(p => !isUnlocked(p))
    }

    // Filter by publication date range (year only, since papers only have year)
    filtered = filtered.filter(paper => {
      return paper.year >= dateFromYear && paper.year <= dateToYear
    })

    // Apply sorting
    const sorted = [...filtered]
    switch (sortOption) {
      case 'most-relevant':
        // Keep relevance-based order (relevant first, then not-relevant)
        sorted.sort((a, b) => {
          if (a.relevance === 'relevant' && b.relevance !== 'relevant') return -1
          if (a.relevance !== 'relevant' && b.relevance === 'relevant') return 1
          return 0
        })
        break
      case 'most-recent':
        sorted.sort((a, b) => b.year - a.year)
        break
      case 'least-recent':
        sorted.sort((a, b) => a.year - b.year)
        break
      case 'most-cited':
        sorted.sort((a, b) => b.citations - a.citations)
        break
      case 'least-cited':
        sorted.sort((a, b) => a.citations - b.citations)
        break
      case 'title-alphabetical':
        sorted.sort((a, b) => a.title.localeCompare(b.title))
        break
    }

    return sorted
  }, [papers, hasPDF, paperAccessFilter, dateFromYear, dateFromMonth, dateToYear, dateToMonth, sortOption])

  // Save papers to localStorage whenever papers change (for watchlist access)
  useEffect(() => {
    if (papers.length > 0) {
      try {
        localStorage.setItem('allPapers', JSON.stringify(papers))
      } catch (error) {
        console.error('Error saving papers to storage:', error)
      }
    }
  }, [papers])

  // Update watchlists in localStorage whenever watchlists change
  useEffect(() => {
    saveWatchlistsToStorage(watchlists, watchlistNames)
  }, [watchlists, watchlistNames])

  // Save watchlists to localStorage with error handling
  const saveWatchlistsToStorage = (watchlistsToSave: Record<string, Set<string>>, namesToSave: string[]) => {
    try {
      // Convert Sets to arrays for JSON storage
      const watchlistsObj: Record<string, string[]> = {}
      Object.keys(watchlistsToSave).forEach(name => {
        watchlistsObj[name] = Array.from(watchlistsToSave[name])
      })
      
      // Also store full paper data for each watchlist
      const papersData: Record<string, Paper[]> = {}
      Object.keys(watchlistsToSave).forEach(watchlistName => {
        const paperIds = Array.from(watchlistsToSave[watchlistName])
        papersData[watchlistName] = papers.filter((p: Paper) => paperIds.includes(p.id))
      })
      
      localStorage.setItem('paperWatchlists', JSON.stringify({
        watchlists: watchlistsObj,
        names: namesToSave,
        papers: papersData, // Store full paper objects
      }))
    } catch (error: any) {
      // Handle storage quota exceeded or other storage errors
      const errorMessage = error.name === 'QuotaExceededError' 
        ? 'Storage limit exceeded. Please clear some watchlists.'
        : 'Failed to save watchlist. Please try again.'
      
      console.error('[Watchlist] Storage error:', {
        error: error.message || error,
        errorName: error.name,
        timestamp: new Date().toISOString(),
      })
      
      toast({
        title: 'Storage Error',
        description: errorMessage,
        variant: 'destructive',
        duration: 5000,
      })
    }
  }

  const toggleWatchlist = (paperId: string, watchlistName: string) => {
    try {
      const newWatchlists = { ...watchlists }
      const watchlist = newWatchlists[watchlistName] || new Set<string>()
      const newWatchlist = new Set(watchlist)
      
      if (newWatchlist.has(paperId)) {
        newWatchlist.delete(paperId)
        toast({
          title: 'Removed from watchlist',
          description: `Paper removed from "${watchlistName}"`,
        })
      } else {
        newWatchlist.add(paperId)
        toast({
          title: 'Added to watchlist',
          description: `Paper added to "${watchlistName}"`,
        })
      }
      
      newWatchlists[watchlistName] = newWatchlist
      setWatchlists(newWatchlists)
      saveWatchlistsToStorage(newWatchlists, watchlistNames)
    } catch (error: any) {
      console.error('[Watchlist] Toggle error:', {
        paperId,
        watchlistName,
        error: error.message || error,
        timestamp: new Date().toISOString(),
      })
      
      toast({
        title: 'Error',
        description: 'Failed to update watchlist. Please try again.',
        variant: 'destructive',
      })
    }
  }

  const isPaperInWatchlist = (paperId: string, watchlistName: string): boolean => {
    return watchlists[watchlistName]?.has(paperId) || false
  }

  const getPaperWatchlists = (paperId: string): string[] => {
    return watchlistNames.filter((name: string) => watchlists[name]?.has(paperId))
  }

  const createWatchlist = () => {
    try {
      if (!newWatchlistName.trim()) {
        toast({
          title: 'Invalid name',
          description: 'Please enter a watchlist name',
          variant: 'destructive'
        })
        return
      }

      if (watchlistNames.includes(newWatchlistName.trim())) {
        toast({
          title: 'Watchlist exists',
          description: 'A watchlist with this name already exists',
          variant: 'destructive'
        })
        return
      }

      const name = newWatchlistName.trim()
      const newWatchlists: Record<string, Set<string>> = { ...watchlists, [name]: new Set<string>() }
      const newNames = [...watchlistNames, name]
      
      setWatchlists(newWatchlists)
      setWatchlistNames(newNames)
      setNewWatchlistName('')
      setShowCreateWatchlistDialog(false)
      
      // Save to storage
      saveWatchlistsToStorage(newWatchlists, newNames)
      
      toast({
        title: 'Watchlist created',
        description: `"${name}" has been created`,
      })
    } catch (error: any) {
      console.error('[Watchlist] Create error:', {
        name: newWatchlistName,
        error: error.message || error,
        timestamp: new Date().toISOString(),
      })
      
      toast({
        title: 'Error',
        description: 'Failed to create watchlist. Please try again.',
        variant: 'destructive',
      })
    }
  }

  const deleteWatchlist = (watchlistName: string) => {
    try {
      if (watchlistNames.length === 1) {
        toast({
          title: 'Cannot delete',
          description: 'You must have at least one watchlist',
          variant: 'destructive'
        })
        return
      }

      const newWatchlists = { ...watchlists }
      delete newWatchlists[watchlistName]
      const newNames = watchlistNames.filter((name: string) => name !== watchlistName)
      setWatchlists(newWatchlists)
      setWatchlistNames(newNames)
      saveWatchlistsToStorage(newWatchlists, newNames)
      
      toast({
        title: 'Watchlist deleted',
        description: `"${watchlistName}" has been deleted`,
      })
    } catch (error: any) {
      console.error('[Watchlist] Delete error:', {
        watchlistName,
        error: error.message || error,
        timestamp: new Date().toISOString(),
      })
      
      toast({
        title: 'Error',
        description: 'Failed to delete watchlist. Please try again.',
        variant: 'destructive',
      })
    }
  }

  const renameWatchlist = (oldName: string, newName: string) => {
    try {
      if (!newName.trim()) return
      if (watchlistNames.includes(newName.trim()) && newName.trim() !== oldName) {
        toast({
          title: 'Name exists',
          description: 'A watchlist with this name already exists',
          variant: 'destructive'
        })
        return
      }

      const trimmedName = newName.trim()
      const newWatchlists = { ...watchlists }
      newWatchlists[trimmedName] = newWatchlists[oldName] || new Set()
      delete newWatchlists[oldName]
      const newNames = watchlistNames.map((name: string) => name === oldName ? trimmedName : name)
      setWatchlists(newWatchlists)
      setWatchlistNames(newNames)
      setEditingWatchlist(null)
      saveWatchlistsToStorage(newWatchlists, newNames)
      
      toast({
        title: 'Watchlist renamed',
        description: `"${oldName}" renamed to "${trimmedName}"`,
      })
    } catch (error: any) {
      console.error('[Watchlist] Rename error:', {
        oldName,
        newName,
        error: error.message || error,
        timestamp: new Date().toISOString(),
      })
      
      toast({
        title: 'Error',
        description: 'Failed to rename watchlist. Please try again.',
        variant: 'destructive',
      })
    }
  }

  const getTotalWatchlistCount = (): number => {
    return (Object.values(watchlists) as Set<string>[]).reduce((sum: number, set: Set<string>) => sum + set.size, 0)
  }

  // Handle search submission
  const handleSearchSubmit = (e?: React.FormEvent) => {
    e?.preventDefault()
    if (searchInput.trim()) {
      navigate(`/paper-search?q=${encodeURIComponent(searchInput.trim())}`)
    }
  }

  // Handle search input key press
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleSearchSubmit()
    }
  }

  return (
    <div className="flex flex-col h-screen bg-background">
      {/* Top Navigation Bar */}
      <div className="border-b bg-card/50 backdrop-blur">
        <div className="flex items-center gap-2 sm:gap-4 px-3 sm:px-6 py-3 sm:py-4">
          {/* Logo */}
          <button
            type="button"
            className="focus:outline-none flex-shrink-0"
            onClick={() => navigate('/home')}
          >
            <img
              src={theme === 'dark' ? Logo2 : Logo}
              alt="PaperStudio"
              className="h-7 sm:h-8 w-auto object-contain"
            />
          </button>
          <form onSubmit={handleSearchSubmit} className="flex-1 flex items-center gap-2 min-w-0">
            <Input
              value={searchInput}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearchInput(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              className="h-9 sm:h-10 text-xs sm:text-sm flex-1 min-w-0"
              placeholder="Search papers..."
            />
            <Button
              type="submit"
              size="sm"
              className="h-9 sm:h-10 px-2 sm:px-4 flex-shrink-0"
            >
              <Search className="h-4 w-4 sm:h-4 sm:w-4 sm:mr-2" />
              <span className="hidden sm:inline">Search</span>
            </Button>
          </form>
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

      {/* Top Toolbar - Search Controls */}
      <div className="border-b bg-card/50 backdrop-blur">
        <div className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-4 py-2 sm:py-3 flex-wrap overflow-x-auto">
          <DropdownMenu open={showSortDropdown} onOpenChange={setShowSortDropdown}>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="justify-between text-xs sm:text-sm h-8 sm:h-9 px-2 sm:px-3">
                <span className="hidden sm:inline">Sort:</span>
                <span className="truncate max-w-[120px] sm:max-w-none ml-1 sm:ml-2">
                  {getSortLabel(sortOption)}
                </span>
                <ChevronDown className="h-3 w-3 sm:h-4 sm:w-4 ml-1 sm:ml-2 flex-shrink-0" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-64">
              <DropdownMenuItem
                onClick={() => {
                  setSortOption('most-relevant')
                  setShowSortDropdown(false)
                }}
                className="flex items-center justify-between gap-2"
              >
                <div className="flex flex-col items-start gap-0.5">
                  <span className="text-xs sm:text-sm font-medium">Most relevant</span>
                  <span className="text-[10px] sm:text-xs text-muted-foreground">Default · AI-ranked relevance</span>
                </div>
                {sortOption === 'most-relevant' && <Check className="h-4 w-4" />}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => {
                  setSortOption('most-recent')
                  setShowSortDropdown(false)
                }}
                className="flex items-center justify-between gap-2"
              >
                <div className="flex flex-col items-start gap-0.5">
                  <span className="text-xs sm:text-sm font-medium">Most recent</span>
                  <span className="text-[10px] sm:text-xs text-muted-foreground">Newest papers first</span>
                </div>
                {sortOption === 'most-recent' && <Check className="h-4 w-4" />}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  setSortOption('least-recent')
                  setShowSortDropdown(false)
                }}
                className="flex items-center justify-between gap-2"
              >
                <div className="flex flex-col items-start gap-0.5">
                  <span className="text-xs sm:text-sm font-medium">Oldest first</span>
                  <span className="text-[10px] sm:text-xs text-muted-foreground">Explore historical work</span>
                </div>
                {sortOption === 'least-recent' && <Check className="h-4 w-4" />}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => {
                  setSortOption('most-cited')
                  setShowSortDropdown(false)
                }}
                className="flex items-center justify-between gap-2"
              >
                <div className="flex flex-col items-start gap-0.5">
                  <span className="text-xs sm:text-sm font-medium">Most cited</span>
                  <span className="text-[10px] sm:text-xs text-muted-foreground">Highly cited, influential papers</span>
                </div>
                {sortOption === 'most-cited' && <Check className="h-4 w-4" />}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  setSortOption('least-cited')
                  setShowSortDropdown(false)
                }}
                className="flex items-center justify-between gap-2"
              >
                <div className="flex flex-col items-start gap-0.5">
                  <span className="text-xs sm:text-sm font-medium">Least cited</span>
                  <span className="text-[10px] sm:text-xs text-muted-foreground">New or niche papers</span>
                </div>
                {sortOption === 'least-cited' && <Check className="h-4 w-4" />}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => {
                  setSortOption('title-alphabetical')
                  setShowSortDropdown(false)
                }}
                className="flex items-center justify-between gap-2"
              >
                <div className="flex flex-col items-start gap-0.5">
                  <span className="text-xs sm:text-sm font-medium">Title (A–Z)</span>
                  <span className="text-[10px] sm:text-xs text-muted-foreground">Alphabetical by paper title</span>
                </div>
                {sortOption === 'title-alphabetical' && <Check className="h-4 w-4" />}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu open={showFiltersDropdown} onOpenChange={setShowFiltersDropdown}>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="relative text-xs sm:text-sm h-8 sm:h-9 px-2 sm:px-3">
                <Filter className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
                <span className="hidden sm:inline">Filters</span>
                {activeFilters > 0 && (
                  <Badge className="ml-1 sm:ml-2 bg-primary text-primary-foreground text-[10px] sm:text-xs px-1.5 sm:px-2">
                    <span>{activeFilters}</span>
                  </Badge>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-[calc(100vw-2rem)] sm:w-80 max-w-sm p-3 sm:p-4">
              <DropdownMenuLabel className="px-0 pb-3">Filters</DropdownMenuLabel>
              
              {/* Has PDF Filter */}
              <div className="flex items-center justify-between py-3 border-b">
                <Label htmlFor="has-pdf" className="text-sm font-normal cursor-pointer">
                  Has PDF
                </Label>
                <Switch
                  id="has-pdf"
                  checked={tempHasPDF}
                  onCheckedChange={setTempHasPDF}
                />
              </div>

              {/* Locked / Unlocked papers */}
              <div className="py-4 space-y-2 border-b">
                <Label className="text-sm font-medium">Paper access</Label>
                <div className="flex flex-col gap-2">
                  {(['all', 'unlocked', 'locked'] as const).map((opt) => (
                    <label
                      key={opt}
                      className="flex items-center gap-2 cursor-pointer rounded-md border border-border/60 px-3 py-2 hover:bg-muted/40 has-[:checked]:bg-primary/10 has-[:checked]:border-primary/30"
                    >
                      <input
                        type="radio"
                        name="paper-access"
                        checked={tempPaperAccessFilter === opt}
                        onChange={() => setTempPaperAccessFilter(opt)}
                        className="h-4 w-4 text-primary"
                      />
                      <span className="text-sm">
                        {opt === 'all' && 'All papers'}
                        {opt === 'unlocked' && (
                          <span className="flex items-center gap-1.5">
                            <Unlock className="h-3.5 w-3.5 inline" />
                            Unlocked only
                          </span>
                        )}
                        {opt === 'locked' && (
                          <span className="flex items-center gap-1.5">
                            <Lock className="h-3.5 w-3.5 inline" />
                            Locked only
                          </span>
                        )}
                      </span>
                    </label>
                  ))}
                </div>
                <p className="text-[10px] sm:text-xs text-muted-foreground mt-1">
                  Unlocked = has PDF or full text. Locked = no open access.
                </p>
              </div>

              {/* Publication Date Filter */}
              <div className="py-4 space-y-4">
                <Label className="text-sm font-medium">Publication date</Label>
                
                {/* Slider */}
                <div className="px-2">
                  <Slider
                    min={1970}
                    max={new Date().getFullYear()}
                    step={1}
                    value={[tempDateFromYear, tempDateToYear]}
                    onValueChange={handleSliderChange}
                    className="w-full"
                  />
                  <div className="flex justify-between mt-2 text-xs text-muted-foreground">
                    <span>{tempDateFromYear === 1970 ? 'Any time' : tempDateFromYear.toString()}</span>
                    <span>{tempDateToYear.toString()}</span>
                  </div>
                </div>

                {/* Date Input Fields */}
                <div className="grid grid-cols-2 gap-4 pt-2">
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">From (MM/YYYY)</Label>
                    <div className="flex gap-2">
                      <Input
                        type="number"
                        min="1"
                        max="12"
                        value={tempDateFromMonth}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTempDateFromMonth(Math.max(1, Math.min(12, Number.parseInt(e.target.value, 10) || 1)))}
                        className="h-8 text-xs [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none [-moz-appearance:textfield]"
                        placeholder="MM"
                      />
                      <Input
                        type="number"
                        min="1970"
                        max={new Date().getFullYear()}
                        value={tempDateFromYear}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                          const year = Math.max(1970, Math.min(new Date().getFullYear(), Number.parseInt(e.target.value, 10) || 1970))
                          setTempDateFromYear(year)
                          if (year > tempDateToYear) {
                            setTempDateToYear(year)
                          }
                        }}
                        className="h-8 text-xs [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none [-moz-appearance:textfield]"
                        placeholder="YYYY"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">To (MM/YYYY)</Label>
                    <div className="flex gap-2">
                      <Input
                        type="number"
                        min="1"
                        max="12"
                        value={tempDateToMonth}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTempDateToMonth(Math.max(1, Math.min(12, Number.parseInt(e.target.value, 10) || 1)))}
                        className="h-8 text-xs [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none [-moz-appearance:textfield]"
                        placeholder="MM"
                      />
                      <Input
                        type="number"
                        min="1970"
                        max={new Date().getFullYear()}
                        value={tempDateToYear}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                          const year = Math.max(1970, Math.min(new Date().getFullYear(), Number.parseInt(e.target.value, 10) || new Date().getFullYear()))
                          setTempDateToYear(year)
                          if (year < tempDateFromYear) {
                            setTempDateFromYear(year)
                          }
                        }}
                        className="h-8 text-xs [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none [-moz-appearance:textfield]"
                        placeholder="YYYY"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Apply and Cancel Buttons */}
              <div className="flex gap-2 pt-4 border-t mt-4">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleCancelFilters}
                  className="flex-1"
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={handleApplyFilters}
                  className="flex-1"
                >
                  Apply
                </Button>
              </div>
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="justify-between text-xs sm:text-sm h-8 sm:h-9 px-2 sm:px-3">
                <div className="flex items-center">
                  <Bookmark className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
                  <span className="hidden sm:inline">Watchlist ({getTotalWatchlistCount()})</span>
                  <span className="sm:hidden">({getTotalWatchlistCount()})</span>
                </div>
                <ChevronDown className="h-3 w-3 sm:h-4 sm:w-4 ml-1 sm:ml-2 flex-shrink-0" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>Add to Watchlist</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {watchlistNames.map((name: string) => (
                <DropdownMenuItem
                  key={name}
                  onClick={() => {
                    toast({
                      title: 'Select papers',
                      description: 'Click the bookmark icon on individual papers to add them to watchlists',
                      variant: 'default'
                    })
                  }}
                >
                  <Bookmark className="h-4 w-4 mr-2" />
                  <span>{name} ({watchlists[name]?.size || 0})</span>
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setShowCreateWatchlistDialog(true)}>
                <Plus className="h-4 w-4 mr-2" />
                <span>Create new watchlist</span>
              </DropdownMenuItem>
              {watchlistNames.length > 0 && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel>Manage Watchlists</DropdownMenuLabel>
                  {watchlistNames.map((name: string) => (
                    <DropdownMenuItem
                      key={`manage-${name}`}
                      onClick={() => setEditingWatchlist(name)}
                    >
                      <Edit className="h-4 w-4 mr-2" />
                      <span>Edit "{name}"</span>
                    </DropdownMenuItem>
                  ))}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden min-h-0">
        {/* Main Content Area - Paper Results Table */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Table Header */}
          <div className="border-b bg-card/50 p-3 sm:p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-xs sm:text-sm font-semibold">
                  {query ? (
                    <>
                      Results for <span className="text-primary">“{query}”</span>
                    </>
                  ) : (
                    'Search results'
                  )}
                </h2>
                <p className="text-[10px] sm:text-xs text-muted-foreground mt-0.5 sm:mt-1">
                  {isLoading
                    ? 'Searching papers…'
                    : `${filteredPapers.length} result${filteredPapers.length === 1 ? '' : 's'}${activeFilters > 0 ? ` · ${activeFilters} filter${activeFilters === 1 ? '' : 's'} applied` : ''}`}
                </p>
              </div>
            </div>
          </div>

          {/* Papers Table */}
          <div className="flex-1 overflow-auto">
            {isLoading ? (
              <div className="flex-1 overflow-auto">
                <div className="overflow-x-auto -mx-4 sm:mx-0">
                  <table className="w-full border-collapse min-w-[600px]" style={{ tableLayout: 'fixed' }}>
                    <thead className="bg-muted/50 sticky top-0 z-10">
                      <tr>
                        <th className="w-12 sm:w-16 p-2 sm:p-3 text-left text-xs sm:text-sm font-semibold border-b border-r">
                          SNo
                        </th>
{columns
                        .filter((col: ColumnConfig) => col.visible)
                        .map((col: ColumnConfig) => (
                            <th
                              key={col.id}
                              className="p-2 sm:p-3 text-left text-xs sm:text-sm font-semibold border-b border-r"
                              style={{ width: col.width ? `${col.width}px` : 'auto', minWidth: col.width ? `${col.width}px` : 'auto' }}
                            >
                              {col.label}
                            </th>
                          ))}
                      </tr>
                    </thead>
                    <tbody>
                      {[1, 2, 3, 4, 5, 6].map((skeleton) => (
                        <tr
                          key={skeleton}
                          className="hover:bg-accent/50 transition-colors border-b align-top"
                        >
                          <td className="p-2 sm:p-3 border-r">
                            <Skeleton className="h-4 w-6" />
                          </td>
                          {columns
                            .filter((col: ColumnConfig) => col.visible)
                            .map((col: ColumnConfig) => {
                              const skeletonCellStyle = col.width ? { width: `${col.width}px`, minWidth: `${col.width}px` } : {}
                              if (col.field === 'title') {
                                return (
                                  <td key={col.id} className="p-2 sm:p-3 border-r" style={skeletonCellStyle}>
                                    <div className="space-y-1.5">
                                      {/* Title skeleton */}
                                      <div className="space-y-1.5">
                                        <Skeleton className="h-4 w-full max-w-[90%]" />
                                        <Skeleton className="h-4 w-3/4" />
                                      </div>
                                      {/* Authors skeleton */}
                                      <Skeleton className="h-3 w-2/3" />
                                      {/* Metadata row skeleton */}
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <Skeleton className="h-3 w-24" />
                                        <Skeleton className="h-3 w-1" />
                                        <Skeleton className="h-3 w-12" />
                                        <Skeleton className="h-3 w-1" />
                                        <Skeleton className="h-3 w-20" />
                                        <Skeleton className="h-3 w-1" />
                                        <Skeleton className="h-5 w-12 rounded-full" />
                                      </div>
                                      {/* Availability row skeleton */}
                                      <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-1.5">
                                          <Skeleton className="h-3.5 w-3.5 rounded" />
                                          <Skeleton className="h-3 w-16" />
                                        </div>
                                        <Skeleton className="h-4 w-4 rounded" />
                                      </div>
                                      {/* Actions row skeleton */}
                                      <div className="flex items-center gap-2 pt-1">
                                        <Skeleton className="h-6 w-6 rounded" />
                                        <Skeleton className="h-6 w-20 rounded" />
                                      </div>
                                    </div>
                                  </td>
                                )
                              }
                              if (col.field === 'journalYear') {
                                return (
                                  <td key={col.id} className="p-2 sm:p-3 border-r" style={skeletonCellStyle}>
                                    <div className="space-y-1">
                                      <Skeleton className="h-3 w-32" />
                                      <Skeleton className="h-3 w-12" />
                                    </div>
                                  </td>
                                )
                              }
                              if (col.field === 'citations') {
                                return (
                                  <td key={col.id} className="p-2 sm:p-3 border-r" style={skeletonCellStyle}>
                                    <Skeleton className="h-3 w-20" />
                                  </td>
                                )
                              }
                              if (col.field === 'summary') {
                                return (
                                  <td key={col.id} className="p-2 sm:p-3 border-r" style={skeletonCellStyle}>
                                    <div className="space-y-2">
                                      <Skeleton className="h-3 w-full" />
                                      <Skeleton className="h-3 w-full" />
                                      <Skeleton className="h-3 w-5/6" />
                                      <Skeleton className="h-3 w-4/5" />
                                    </div>
                                  </td>
                                )
                              }
                              if (col.field === 'doi') {
                                return (
                                  <td key={col.id} className="p-2 sm:p-3 border-r" style={skeletonCellStyle}>
                                    <Skeleton className="h-3 w-32" />
                                  </td>
                                )
                              }
                              return (
                                <td key={col.id} className="p-2 sm:p-3 border-r" style={skeletonCellStyle}>
                                  <Skeleton className="h-3 w-16" />
                                </td>
                              )
                            })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : error && !isLoading ? (
              // Error state display
              <div className="flex items-center justify-center h-full px-4">
                <div className="text-center max-w-md space-y-4">
                  <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive mb-2">
                    {error.type === 'network' ? (
                      <WifiOff className="h-6 w-6" />
                    ) : error.type === 'timeout' ? (
                      <Clock className="h-6 w-6" />
                    ) : (
                      <AlertCircle className="h-6 w-6" />
                    )}
                  </div>
                  <div className="space-y-2">
                    <p className="text-sm sm:text-base font-semibold text-foreground">
                      {error.type === 'network' 
                        ? 'Connection Error'
                        : error.type === 'timeout'
                        ? 'Request Timeout'
                        : 'Search Error'}
                    </p>
                    <p className="text-xs sm:text-sm text-muted-foreground">
                      {error.message}
                    </p>
                    {error.retryable && error.retryCount < 3 && (
                      <p className="text-[10px] sm:text-xs text-muted-foreground/70">
                        {retryDelay > 0 
                          ? `Retrying in ${Math.ceil(retryDelay / 1000)} second${retryDelay > 1000 ? 's' : ''}...`
                          : 'Retrying...'}
                      </p>
                    )}
                  </div>
                  {error.retryable && (
                    <div className="flex items-center justify-center gap-2 pt-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setError(null)
                          setRetryDelay(0)
                          searchPapers(query, 0, false, 0)
                        }}
                        disabled={isLoading}
                      >
                        <RefreshCw className="h-4 w-4 mr-2" />
                        Retry Search
                      </Button>
                    </div>
                  )}
                  {!error.retryable && (
                    <div className="pt-2">
                      <p className="text-[10px] sm:text-xs text-muted-foreground/70">
                        Please check your search query or try again later.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ) : filteredPapers.length === 0 ? (
              <div className="flex items-center justify-center h-full px-4">
                <div className="text-center max-w-sm space-y-2">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary mb-1">
                    <Search className="h-4 w-4" />
                  </div>
                  <p className="text-xs sm:text-sm font-medium text-foreground">
                    {query ? 'No papers match your search' : 'Start by searching for a topic'}
                  </p>
                  <p className="text-[10px] sm:text-xs text-muted-foreground">
                    {query
                      ? 'Try broadening your keywords, adjusting filters, or checking your spelling.'
                      : 'Use the search bar above to find research papers by topic, title, or keyword.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto -mx-4 sm:mx-0">
                <table className="w-full border-collapse min-w-[600px]" style={{ tableLayout: 'fixed' }}>
                  <thead className="bg-muted/50 sticky top-0 z-10">
                    <tr>
                      <th className="w-12 sm:w-16 p-2 sm:p-3 text-left text-xs sm:text-sm font-semibold border-b border-r">
                        SNo
                      </th>
                      {columns
                        .filter((col: ColumnConfig) => col.visible)
                        .map((col: ColumnConfig) => (
                          <th
                            key={col.id}
                            className="p-2 sm:p-3 text-left text-xs sm:text-sm font-semibold border-b border-r relative"
                            style={{ width: col.width ? `${col.width}px` : 'auto', minWidth: col.width ? `${col.width}px` : 'auto' }}
                          >
                            <div className="flex items-center justify-between pr-1">
                              <span className="truncate">{col.label}</span>
                              <div
                                className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary/70 active:bg-primary transition-colors group"
                                style={{ userSelect: 'none' }}
                                onMouseDown={(e: React.MouseEvent) => handleResizeStart(e, col.id, col.width || 200)}
                                title="Drag to resize column"
                              />
                            </div>
                          </th>
                        ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPapers.map((paper: Paper, index: number) => (
                      <tr
                        key={paper.id}
                        className="hover:bg-accent/50 transition-colors border-b align-top"
                      >
                        <td className="p-2 sm:p-3 border-r text-xs sm:text-sm text-muted-foreground">
                          {index + 1}
                        </td>
                        {columns
                          .filter((col: ColumnConfig) => col.visible)
                          .map((col: ColumnConfig) => {
                            const cellStyle = col.width ? { width: `${col.width}px`, minWidth: `${col.width}px` } : {}
                            if (col.field === 'title') {
                              return (
                                <td key={col.id} className="p-2 sm:p-3 border-r" style={cellStyle}>
                                  <div className="space-y-1.5">
                                    <div className="flex items-start gap-1.5">
                                      <h3
                                        className="text-xs sm:text-sm font-semibold leading-tight cursor-pointer hover:text-primary transition-colors line-clamp-2"
                                        onClick={() => navigate(`/paper/${paper.id}`, { state: { paper } })}
                                      >
                                        {paper.title}
                                      </h3>
                                    </div>

                                    {/* Authors in a single line under the title */}
                                    <p className="text-[10px] sm:text-xs text-muted-foreground line-clamp-1">
                                      {paper.authors.join(', ')}
                                    </p>

                                    {/* Metadata row: journal, year, citations, DOI chip */}
                                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] sm:text-xs text-muted-foreground">
                                      {paper.journal && (
                                        <span className="truncate max-w-[180px] sm:max-w-xs">
                                          {paper.journal}
                                        </span>
                                      )}
                                      <span>·</span>
                                      <span>{paper.year}</span>
                                      <span>·</span>
                                      <span>
                                        {paper.citations} citation{paper.citations === 1 ? '' : 's'}
                                      </span>
                                      {paper.doi && (
                                        <>
                                          <span>·</span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              window.open(`https://doi.org/${paper.doi}`, '_blank', 'noopener,noreferrer')
                                            }
                                            className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] sm:text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
                                          >
                                            <span>DOI</span>
                                            <ExternalLink className="h-2.5 w-2.5" />
                                          </button>
                                        </>
                                      )}
                                    </div>

                                    {/* Availability row: Full text vs Abstract only with lock/unlock icon on the right */}
                                    <div className="flex items-center justify-between">
                                      <div className="flex items-center gap-1.5 text-[10px] sm:text-xs text-muted-foreground">
                                        {(paper.fullTextAvailable || paper.fullText || paper.pdfLink) ? (
                                          <>
                                            <BookOpen className="h-3.5 w-3.5" />
                                            <span>Full text</span>
                                          </>
                                        ) : (
                                          <>
                                            <FileText className="h-3.5 w-3.5" />
                                            <span>Abstract only</span>
                                          </>
                                        )}
                                      </div>
                                      <div className="flex-shrink-0">
                                        {(paper.fullTextAvailable || paper.fullText || paper.pdfLink) ? (
                                          <Unlock
                                            className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-foreground"
                                            aria-label="Free access"
                                          />
                                        ) : (
                                          <Lock
                                            className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-foreground"
                                            aria-label="Locked access"
                                          />
                                        )}
                                      </div>
                                    </div>

                                    {/* Actions row: Bookmark and Full text buttons */}
                                    <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap pt-1">
                                      <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                          <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-6 w-6 sm:h-7 sm:w-7 p-0"
                                            title={
                                              getPaperWatchlists(paper.id).length > 0
                                                ? `In watchlists: ${getPaperWatchlists(paper.id).join(', ')}`
                                                : 'Add to watchlist'
                                            }
                                          >
                                            {getPaperWatchlists(paper.id).length > 0 ? (
                                              <BookmarkCheck className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-primary" />
                                            ) : (
                                              <Bookmark className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                                            )}
                                          </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="start" className="w-48 sm:w-56">
                                          <DropdownMenuLabel className="text-xs sm:text-sm">Add to Watchlist</DropdownMenuLabel>
                                          <DropdownMenuSeparator />
                                          {watchlistNames.map((name: string) => {
                                            const isInWatchlist = isPaperInWatchlist(paper.id, name)
                                            return (
                                              <DropdownMenuItem
                                                key={name}
                                                onClick={() => toggleWatchlist(paper.id, name)}
                                                className="text-xs sm:text-sm"
                                              >
                                                {isInWatchlist ? (
                                                  <BookmarkCheck className="h-3.5 w-3.5 sm:h-4 sm:w-4 mr-2 text-primary" />
                                                ) : (
                                                  <Bookmark className="h-3.5 w-3.5 sm:h-4 sm:w-4 mr-2" />
                                                )}
                                                <span className="truncate">{name}</span>
                                              </DropdownMenuItem>
                                            )
                                          })}
                                          <DropdownMenuSeparator />
                                          <DropdownMenuItem
                                            onClick={() => setShowCreateWatchlistDialog(true)}
                                            className="text-xs sm:text-sm"
                                          >
                                            <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4 mr-2" />
                                            <span>Create new watchlist</span>
                                          </DropdownMenuItem>
                                        </DropdownMenuContent>
                                      </DropdownMenu>
                                      {paper.fullTextAvailable ? (
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          className="h-6 sm:h-7 text-[10px] sm:text-xs px-1.5 sm:px-2"
                                          onClick={() => navigate(`/paper/${paper.id}`, { state: { paper } })}
                                        >
                                          <FileText className="h-2.5 w-2.5 sm:h-3 sm:w-3 mr-0.5 sm:mr-1" />
                                          <span className="hidden sm:inline">Full text</span>
                                          <span className="sm:hidden">Text</span>
                                        </Button>
                                      ) : paper.pdfLink ? (
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          className="h-6 sm:h-7 text-[10px] sm:text-xs px-1.5 sm:px-2"
                                          onClick={() => navigate(`/paper/${paper.id}`, { state: { paper } })}
                                        >
                                          <FileText className="h-2.5 w-2.5 sm:h-3 sm:w-3 mr-0.5 sm:mr-1" />
                                          <span className="hidden sm:inline">PDF link available</span>
                                          <span className="sm:hidden">PDF</span>
                                        </Button>
                                      ) : null}
                                    </div>
                                  </div>
                                </td>
                              )
                            }
                            if (col.field === 'journalYear') {
                              return (
                                <td key={col.id} className="p-2 sm:p-3 border-r" style={cellStyle}>
                                  <div className="flex flex-col gap-1 text-[10px] sm:text-xs text-muted-foreground">
                                    <span className="truncate">{paper.journal}</span>
                                    <span>{paper.year}</span>
                                  </div>
                                </td>
                              )
                            }
                            if (col.field === 'citations') {
                              return (
                                <td key={col.id} className="p-2 sm:p-3 border-r" style={cellStyle}>
                                  <span className="text-[10px] sm:text-xs text-muted-foreground">
                                    {paper.citations} citation{paper.citations === 1 ? '' : 's'}
                                  </span>
                                </td>
                              )
                            }
                            if (col.field === 'summary') {
                              // Show summary or abstract - prioritize abstract, fallback to summary
                              const summaryText = String(paper.summary || '').trim().replace(/\s*\*$/, '')
                              const abstractText = String(paper.abstract || '').trim()
                              
                              // Check if summary is just the title (invalid)
                              const isSummaryJustTitle = summaryText && paper.title && 
                                summaryText === String(paper.title).trim()
                              
                              // Determine what to display - show abstract first, then summary if not title
                              let displayText = ''
                              if (abstractText.length > 0) {
                                displayText = abstractText
                              } else if (summaryText.length > 0 && !isSummaryJustTitle) {
                                displayText = summaryText
                              }
                              
                              return (
                                <td key={col.id} className="p-2 sm:p-3 border-r" style={cellStyle}>
                                  {displayText ? (
                                    <p className="text-[10px] sm:text-xs text-muted-foreground leading-relaxed line-clamp-4 sm:line-clamp-none">
                                      {displayText}
                                    </p>
                                  ) : (
                                    <span className="text-[10px] sm:text-xs text-muted-foreground/50 italic">
                                      —
                                    </span>
                                  )}
                                </td>
                              )
                            }
                            if (col.field === 'doi') {
                              return (
                                <td key={col.id} className="p-2 sm:p-3 border-r" style={cellStyle}>
                                  {paper.doi ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (paper.doi) {
                                          window.open(`https://doi.org/${paper.doi}`, '_blank', 'noopener,noreferrer')
                                        }
                                      }}
                                      className="inline-flex items-center gap-1 text-[10px] sm:text-xs text-primary hover:underline"
                                    >
                                      <span className="truncate max-w-[120px] sm:max-w-[220px]">{paper.doi}</span>
                                      <ExternalLink className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                                    </button>
                                  ) : (
                                    <span className="text-[10px] sm:text-xs text-muted-foreground">—</span>
                                  )}
                                </td>
                              )
                            }
                            return (
                              <td key={col.id} className="p-2 sm:p-3 border-r text-[10px] sm:text-xs text-muted-foreground" style={cellStyle}>
                                —
                              </td>
                            )
                          })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {/* Loading more indicator */}
            {isLoadingMore && (
              <div className="flex items-center justify-center py-6 sm:py-8">
                <div className="text-xs sm:text-sm text-muted-foreground">Loading more papers...</div>
              </div>
            )}
            {/* No more papers message */}
            {!hasMore && !isLoading && !isLoadingMore && filteredPapers.length > 0 && (
              <div className="flex items-center justify-center py-6 sm:py-8">
                <div className="text-xs sm:text-sm text-muted-foreground">No more papers available</div>
              </div>
            )}
          </div>
        </div>

      </div>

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

      {/* Edit Watchlist Dialog */}
      {editingWatchlist && (
        <Dialog 
          open={!!editingWatchlist} 
          onOpenChange={(open: boolean) => {
            if (!open) {
              setEditingWatchlist(null)
              setEditingWatchlistName('')
            }
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit Watchlist</DialogTitle>
              <DialogDescription>
                Rename or delete the watchlist
              </DialogDescription>
            </DialogHeader>
            <div className="py-4 space-y-4">
              <div>
                <label className="text-sm font-medium mb-2 block">Watchlist Name</label>
                <Input
                  placeholder="Enter watchlist name"
                  value={editingWatchlistName || editingWatchlist}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEditingWatchlistName(e.target.value)}
                  onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => {
                    if (e.key === 'Enter' && editingWatchlistName.trim()) {
                      renameWatchlist(editingWatchlist, editingWatchlistName.trim())
                    }
                  }}
                  autoFocus
                />
              </div>
              <div className="flex items-center justify-between pt-2 border-t">
                <div>
                  <p className="text-sm font-medium">Papers in this watchlist</p>
                  <p className="text-xs text-muted-foreground">
                    {watchlists[editingWatchlist]?.size || 0} papers
                  </p>
                </div>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    deleteWatchlist(editingWatchlist)
                    setEditingWatchlist(null)
                    setEditingWatchlistName('')
                  }}
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete
                </Button>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => {
                setEditingWatchlist(null)
                setEditingWatchlistName('')
              }}>
                Cancel
              </Button>
              <Button 
                onClick={() => {
                  if (editingWatchlistName.trim()) {
                    renameWatchlist(editingWatchlist, editingWatchlistName.trim())
                  }
                }}
                disabled={!editingWatchlistName.trim() || editingWatchlistName.trim() === editingWatchlist}
              >
                Save
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}

