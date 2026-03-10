import { useState, useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import TopNav from '@/components/TopNav'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Separator } from '@/components/ui/separator'
import { useToast } from '@/components/ui/use-toast'
import { FileText, Clock, Trash2, MoreVertical, Plus, Search, ArrowRight, Mail, Check, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { getAuthHeaders } from '@/lib/supabase'
import { apiFetch } from '@/lib/api'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'

interface Project {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  role?: string
}

interface Invitation {
  id: string
  projectId: string
  projectTitle: string
  role: string
  createdAt: string
}

const DEFAULT_BLANK_LATEX = String.raw`\documentclass[12pt]{article}

\begin{document}

\begin{center}
\LARGE \textbf{Welcome to Paper Studios}
\end{center}

\vspace{1em}

Paper Studios is a simple platform for creating and editing documents.
It focuses on clarity, ease of use, and a smooth writing experience.

\vspace{1em}

You can use Paper Studios to draft content, make quick edits,
and prepare documents in a clean and organized way.

\vspace{2em}

\begin{center}
\textit{Let’s start writing.}
\end{center}

\end{document}
`

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([])
  const [invitations, setInvitations] = useState<Invitation[]>([])
  const [loading, setLoading] = useState(true)
  const [invitationsLoading, setInvitationsLoading] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [newProjectDialogOpen, setNewProjectDialogOpen] = useState(false)
  const [renameProjectId, setRenameProjectId] = useState<string | null>(null)
  const [renameProjectTitle, setRenameProjectTitle] = useState('')
  const [acceptingId, setAcceptingId] = useState<string | null>(null)
  const [decliningId, setDecliningId] = useState<string | null>(null)
  const [acceptingToken, setAcceptingToken] = useState(false)
  const uploadInputRef = useRef<HTMLInputElement | null>(null)
  const [searchParams, setSearchParams] = useSearchParams()
  const { toast } = useToast()
  const navigate = useNavigate()

  const openRenameProject = (project: Project) => {
    setRenameProjectId(project.id)
    setRenameProjectTitle(project.title)
  }

  const handleRenameProject = async () => {
    if (!renameProjectId || !renameProjectTitle.trim()) return
    try {
      const headers = await getAuthHeaders()
      const response = await apiFetch(`/api/projects/${renameProjectId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ title: renameProjectTitle.trim() }),
      })
      if (!response.ok) throw new Error('Failed to rename')
      setProjects((prev) =>
        prev.map((p) =>
          p.id === renameProjectId ? { ...p, title: renameProjectTitle.trim(), updatedAt: new Date().toISOString() } : p
        )
      )
      toast({ title: 'Renamed', description: 'Project name updated.' })
      setRenameProjectId(null)
      setRenameProjectTitle('')
    } catch {
      toast({ title: 'Error', description: 'Could not rename project.', variant: 'destructive' })
    }
  }

  const fetchInvitations = async () => {
    setInvitationsLoading(true)
    try {
      const headers = await getAuthHeaders()
      const res = await apiFetch('/api/invitations', { headers })
      if (!res.ok) {
        setInvitations([])
        return
      }
      const data = await res.json()
      setInvitations(data.invitations ?? [])
    } catch {
      setInvitations([])
    } finally {
      setInvitationsLoading(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const headers = await getAuthHeaders()
        const response = await apiFetch('/api/projects', { headers })
        if (cancelled) return
        if (!response.ok) {
          if (response.status === 429) {
            toast({ title: 'Rate limit exceeded', description: 'Please wait and refresh.', variant: 'destructive' })
          } else {
            const errorText = await response.text()
            let err: any = {}
            try { err = JSON.parse(errorText) } catch { err = { error: errorText } }
            toast({ title: 'Error', description: err.error || err.message || 'Could not load projects', variant: 'destructive' })
          }
          setProjects([])
          setLoading(false)
          return
        }
        const data = await response.json()
        if (cancelled) return
        setProjects(data.projects ?? [])
      } catch (e: any) {
        if (!cancelled) {
          toast({ title: 'Error', description: e?.message || 'Could not load projects', variant: 'destructive' })
          setProjects([])
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    const loadInv = async () => {
      try {
        const headers = await getAuthHeaders()
        const res = await apiFetch('/api/invitations', { headers })
        if (cancelled) return
        if (res.ok) {
          const data = await res.json()
          setInvitations(data.invitations ?? [])
        } else {
          setInvitations([])
        }
      } catch {
        if (!cancelled) setInvitations([])
      } finally {
        if (!cancelled) setInvitationsLoading(false)
      }
    }
    loadInv()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: run once on mount
  }, [])

  // Accept invitation from email link (?invitation=TOKEN)
  useEffect(() => {
    const token = searchParams.get('invitation')
    if (!token || acceptingToken) return
    const run = async () => {
      setAcceptingToken(true)
      try {
        const headers = await getAuthHeaders()
        const res = await apiFetch('/api/invitations/accept', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({ token }),
        })
        const data = await res.json().catch(() => ({}))
        if (res.ok && data.success && data.projectId) {
          setSearchParams((prev) => {
            const next = new URLSearchParams(prev)
            next.delete('invitation')
            return next
          })
          await fetchProjects()
          await fetchInvitations()
          toast({ title: 'Invitation accepted', description: 'Project added to your list.' })
          navigate(`/paper-editor/${data.projectId}`)
        } else if (res.status === 401) {
          toast({
            title: 'Sign in to accept',
            description: 'Sign in with the email the invitation was sent to, then open the link again.',
            variant: 'destructive',
          })
          setSearchParams((prev) => {
            const next = new URLSearchParams(prev)
            next.delete('invitation')
            return next
          })
        } else if (res.status === 410 || res.status === 404) {
          toast({ title: 'Invitation expired or invalid', variant: 'destructive' })
          setSearchParams((prev) => {
            const next = new URLSearchParams(prev)
            next.delete('invitation')
            return next
          })
        } else {
          toast({ title: 'Could not accept invitation', variant: 'destructive' })
          setSearchParams((prev) => {
            const next = new URLSearchParams(prev)
            next.delete('invitation')
            return next
          })
        }
      } catch {
        toast({ title: 'Could not accept invitation', variant: 'destructive' })
        setSearchParams((prev) => {
          const next = new URLSearchParams(prev)
          next.delete('invitation')
          return next
        })
      } finally {
        setAcceptingToken(false)
      }
    }
    run()
  }, [searchParams])

  const fetchProjects = async (retryCount = 0) => {
    const maxRetries = 3
    const retryDelay = 2000
    
    try {
      const headers = await getAuthHeaders()
      const response = await apiFetch('/api/projects', { headers })
      if (!response.ok) {
        if (response.status === 429 && retryCount < maxRetries) {
          console.log(`Rate limited, retrying in ${retryDelay / 1000} seconds... (${retryCount + 1}/${maxRetries})`)
          await new Promise(resolve => setTimeout(resolve, retryDelay))
          return fetchProjects(retryCount + 1)
        }
        
        const errorText = await response.text()
        let errorData: any = {}
        try {
          errorData = JSON.parse(errorText)
        } catch {
          errorData = { error: errorText || `HTTP ${response.status}` }
        }
        
        console.error('Failed to fetch projects:', response.status, errorData)
        
        if (response.status === 429) {
          toast({
            title: "Rate limit exceeded",
            description: "Too many requests. Please wait a moment and refresh.",
            variant: "destructive"
          })
        } else {
          throw new Error(errorData.error || errorData.message || `Failed to fetch: ${response.status}`)
        }
        return
      }
      
      const data = await response.json()
      console.log('Projects data received:', data)
      console.log('Number of projects:', data.projects?.length || 0)
      
      if (!data.projects) {
        console.warn('No projects array in response:', data)
        setProjects([])
      } else {
        setProjects(data.projects)
      }
    } catch (error: any) {
      console.error('Error fetching projects:', error)
      toast({
        title: "Error",
        description: error.message || "Could not load projects",
        variant: "destructive"
      })
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async (id: string, title: string) => {
    if (!confirm(`Delete "${title}"? This action cannot be undone.`)) return
    
    try {
      const headers = await getAuthHeaders()
      const response = await apiFetch(`/api/projects/${id}`, {
        method: 'DELETE',
        headers,
      })
      if (!response.ok) throw new Error('Delete failed')
      
      setProjects(projects.filter(p => p.id !== id))
      toast({
        title: "Deleted",
        description: "Project removed successfully"
      })
    } catch (error) {
      toast({
        title: "Error",
        description: "Could not delete project",
        variant: "destructive"
      })
    }
  }

  const filteredProjects = projects.filter(project =>
    project.title.toLowerCase().includes(searchQuery.toLowerCase())
  )

  const getInitials = (title: string) => {
    return title
      .split(' ')
      .map(word => word[0])
      .join('')
      .toUpperCase()
      .slice(0, 2)
  }

  const getTimeAgo = (date: string) => {
    const now = new Date()
    const updated = new Date(date)
    const diffInHours = Math.floor((now.getTime() - updated.getTime()) / (1000 * 60 * 60))
    
    if (diffInHours < 1) return 'Just now'
    if (diffInHours < 24) return `${diffInHours}h ago`
    const diffInDays = Math.floor(diffInHours / 24)
    if (diffInDays < 7) return `${diffInDays}d ago`
    return updated.toLocaleDateString()
  }

  const handleAcceptInvitation = async (inv: Invitation) => {
    setAcceptingId(inv.id)
    try {
      const headers = await getAuthHeaders()
      const res = await apiFetch(`/api/invitations/${inv.id}/accept`, { method: 'POST', headers })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast({ title: data.error || 'Could not accept', variant: 'destructive' })
        return
      }
      await fetchProjects()
      await fetchInvitations()
      toast({ title: 'Invitation accepted', description: `"${inv.projectTitle}" added to your projects.` })
      if (data.projectId) navigate(`/paper-editor/${data.projectId}`)
    } catch {
      toast({ title: 'Could not accept invitation', variant: 'destructive' })
    } finally {
      setAcceptingId(null)
    }
  }

  const handleDeclineInvitation = async (inv: Invitation) => {
    setDecliningId(inv.id)
    try {
      const headers = await getAuthHeaders()
      const res = await apiFetch(`/api/invitations/${inv.id}/decline`, { method: 'POST', headers })
      if (!res.ok) {
        toast({ title: 'Could not decline', variant: 'destructive' })
        return
      }
      await fetchInvitations()
      toast({ title: 'Invitation declined' })
    } catch {
      toast({ title: 'Could not decline', variant: 'destructive' })
    } finally {
      setDecliningId(null)
    }
  }

  const handleCreateBlankProject = async () => {
    try {
      setNewProjectDialogOpen(false)
      const headers = await getAuthHeaders()
      const response = await apiFetch('/api/projects/draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          title: 'Blank Project',
          content: DEFAULT_BLANK_LATEX,
          authors: [],
        }),
      })

      if (!response.ok) {
        const errorText = await response.text()
        throw new Error(errorText || 'Failed to create project')
      }

      const data = await response.json()
      const projectId = data.projectId as string | undefined
      if (!projectId) {
        throw new Error('Project ID missing in response')
      }

      toast({
        title: 'Blank project created',
        description: 'Opening the editor and compiling your first PDF.',
      })

      // Fire-and-forget initial compile; ignore errors here, user can recompile in editor.
      getAuthHeaders().then((h) => apiFetch(`/api/projects/${projectId}/compile`, { method: 'POST', headers: h })).catch((err) =>
        console.error('Initial compile failed:', err),
      )

      navigate(`/paper-editor/${projectId}`, { state: { autoCompile: true } })
    } catch (error: any) {
      console.error('Error creating blank project:', error)
      toast({
        title: 'Error',
        description: error.message || 'Could not create blank project',
        variant: 'destructive',
      })
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen home-page-bg">
        <TopNav />
        <main className="pt-14 min-h-screen flex flex-col">
          <div className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-4 lg:py-6">
            <div className="mb-6 space-y-4">
              <Skeleton className="h-9 w-48 rounded-lg" />
              <Skeleton className="h-5 w-72 rounded" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <Card key={i} className="rounded-2xl border border-border/80 overflow-hidden">
                  <CardHeader className="pb-2">
                    <Skeleton className="h-12 w-12 rounded-xl mb-3" />
                    <Skeleton className="h-5 w-3/4 mb-2 rounded" />
                    <Skeleton className="h-4 w-1/2 rounded" />
                  </CardHeader>
                </Card>
              ))}
            </div>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen home-page-bg">
      <TopNav />
      <main className="pt-14 min-h-screen flex flex-col">
        {/* Hidden input for \"Upload document\" option */}
        <input
          ref={uploadInputRef}
          type="file"
          accept=".tex,.pdf,.doc,.docx"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (!file) return
            // TODO: wire this to a backend upload endpoint and create a project from the uploaded document.
            toast({
              title: 'File selected',
              description: `Selected "${file.name}". (Upload handling not wired yet.)`,
            })
            e.target.value = ''
          }}
        />

        {/* New Project dialog */}
        <Dialog open={newProjectDialogOpen} onOpenChange={setNewProjectDialogOpen}>
          <DialogContent className="sm:max-w-md rounded-2xl border border-border/80">
            <DialogHeader>
              <DialogTitle className="text-lg">New project</DialogTitle>
              <DialogDescription>
                Choose how you want to start your next paper.
              </DialogDescription>
            </DialogHeader>
            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={() => void handleCreateBlankProject()}
                className="flex w-full items-center justify-between rounded-xl border-2 border-input bg-background px-4 py-3.5 text-left text-sm transition-all hover:border-primary/30 hover:bg-muted/50"
              >
                <span className="font-medium">Blank project</span>
                <span className="text-xs text-muted-foreground">Start from an empty LaTeX file</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewProjectDialogOpen(false)
                  navigate('/home', { state: { newProjectMode: 'templates' } })
                }}
                className="flex w-full items-center justify-between rounded-xl border-2 border-input bg-background px-4 py-3.5 text-left text-sm transition-all hover:border-primary/30 hover:bg-muted/50"
              >
                <span className="font-medium">Templates (open paper formats)</span>
                <span className="text-xs text-muted-foreground">IEEE, ACM, Springer and more</span>
              </button>
              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="flex w-full items-center justify-between rounded-xl border-2 border-input bg-background px-4 py-3.5 text-left text-sm transition-all hover:border-primary/30 hover:bg-muted/50"
              >
                <span className="font-medium">Upload document</span>
                <span className="text-xs text-muted-foreground">Import an existing DOC/PDF/LaTeX project</span>
              </button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Rename project dialog — opened by double-click on project name or via menu */}
        <Dialog
          open={renameProjectId !== null}
          onOpenChange={(open) => {
            if (!open) {
              setRenameProjectId(null)
              setRenameProjectTitle('')
            }
          }}
        >
          <DialogContent className="sm:max-w-md rounded-2xl border border-border/80">
            <DialogHeader>
              <DialogTitle>Rename project</DialogTitle>
              <DialogDescription>Enter a new name for this project.</DialogDescription>
            </DialogHeader>
            <div className="mt-4">
              <Input
                value={renameProjectTitle}
                onChange={(e) => setRenameProjectTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleRenameProject()
                  if (e.key === 'Escape') {
                    setRenameProjectId(null)
                    setRenameProjectTitle('')
                  }
                }}
                placeholder="Project name"
                className="rounded-xl"
                autoFocus
              />
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setRenameProjectId(null)
                  setRenameProjectTitle('')
                }}
              >
                Cancel
              </Button>
              <Button onClick={handleRenameProject} disabled={!renameProjectTitle.trim()}>
                Rename
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <div className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-4 lg:py-6">
          {/* Hero — match home page style */}
          <header className="text-left mb-6">
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-foreground">
              Paper Studios
            </h1>
            <p className="mt-2 text-muted-foreground text-sm sm:text-base max-w-md leading-relaxed">
              Manage your research papers and drafts. Create, edit, and compile with templates.
            </p>
          </header>

          {/* Accepting invitation from link */}
          {acceptingToken && (
            <div className="mb-6 rounded-xl border border-primary/30 bg-primary/5 p-4 flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-primary/20 flex items-center justify-center">
                <Mail className="h-4 w-4 text-primary" />
              </div>
              <span className="text-sm font-medium">Accepting invitation…</span>
            </div>
          )}

          {/* Actions + search */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 mb-6">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <Input
                placeholder="Search projects..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 h-11 rounded-xl border-2 border-input bg-background/80 focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:border-primary transition-all"
              />
            </div>
            <Button
              onClick={() => setNewProjectDialogOpen(true)}
              className="h-11 rounded-xl px-5 shadow-md hover:shadow-lg transition-all shrink-0"
            >
              <Plus className="mr-2 h-4 w-4" />
              New Project
            </Button>
          </div>

          <Tabs defaultValue="projects" className="w-full">
            <TabsList className="mb-4 h-11 rounded-xl bg-muted/50 p-1">
              <TabsTrigger value="projects" className="rounded-lg data-[state=active]:bg-background">
                My Projects
                {projects.length > 0 && (
                  <Badge variant="secondary" className="ml-2 rounded-md text-xs">{projects.length}</Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="invitations" className="rounded-lg data-[state=active]:bg-background">
                Invitations
                {invitations.length > 0 && (
                  <Badge variant="secondary" className="ml-2 rounded-md text-xs">{invitations.length}</Badge>
                )}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="projects" className="mt-0">
          {projects.length === 0 ? (
            <Card className="rounded-2xl border border-dashed border-border/80 bg-card/80 dark:bg-card/80 backdrop-blur-sm overflow-hidden">
              <CardContent className="flex flex-col items-center justify-center py-16 px-6">
                <div className="rounded-2xl bg-muted/50 dark:bg-muted/30 p-6 mb-5 ring-1 ring-primary/10">
                  <FileText className="h-12 w-12 text-muted-foreground" />
                </div>
                <h3 className="text-lg font-semibold text-foreground mb-2">No projects yet</h3>
                <p className="text-sm text-muted-foreground mb-6 text-center max-w-md">
                  Create your first research paper to get started. Generate papers with AI or start from scratch.
                </p>
                <Button
                  onClick={() => setNewProjectDialogOpen(true)}
                  className="h-11 rounded-xl px-5 shadow-md hover:shadow-lg transition-all"
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Create Project
                </Button>
              </CardContent>
            </Card>
          ) : filteredProjects.length === 0 ? (
            <Card className="rounded-2xl border border-border/80 bg-card/95 dark:bg-card/95 backdrop-blur-sm overflow-hidden">
              <CardContent className="flex flex-col items-center justify-center py-16">
                <p className="text-muted-foreground">{`No projects found matching "${searchQuery}"`}</p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredProjects.map((project: Project) => (
                <Card
                  key={project.id}
                  className="rounded-2xl border border-border/80 bg-card/95 dark:bg-card/95 backdrop-blur-sm overflow-hidden cursor-pointer transition-all duration-200 hover:shadow-xl hover:shadow-black/5 dark:hover:shadow-black/25 hover:border-primary/20 group"
                  onClick={() => navigate(`/paper-editor/${project.id}`)}
                >
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <Avatar className="h-11 w-11 rounded-xl">
                        <AvatarFallback className="rounded-xl bg-primary/10 text-primary font-medium">
                          {getInitials(project.title)}
                        </AvatarFallback>
                      </Avatar>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg shrink-0">
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="rounded-xl">
                          <DropdownMenuItem onClick={(e) => {
                            e.stopPropagation()
                            navigate(`/paper-editor/${project.id}`)
                          }}>
                            Open
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={(e) => {
                              e.stopPropagation()
                              openRenameProject(project)
                            }}
                          >
                            Rename
                          </DropdownMenuItem>
                          <DropdownMenuItem>Duplicate</DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-destructive"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleDelete(project.id, project.title)
                            }}
                          >
                            <Trash2 className="mr-2 h-4 w-4" />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                    <CardTitle
                      className="line-clamp-2 text-base font-semibold mb-1 cursor-text select-text"
                      onDoubleClick={(e) => {
                        e.stopPropagation()
                        openRenameProject(project)
                      }}
                    >
                      {project.title}
                    </CardTitle>
                    <CardDescription className="flex items-center gap-2 text-xs">
                      <Clock className="h-3 w-3 shrink-0" />
                      <span>{getTimeAgo(project.updatedAt)}</span>
                    </CardDescription>
                  </CardHeader>
                  <Separator className="bg-border/50" />
                  <CardContent className="pt-3 pb-4">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="secondary" className="rounded-lg text-xs font-medium">LaTeX</Badge>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="rounded-lg text-xs font-medium -mr-2"
                        onClick={(e) => {
                          e.stopPropagation()
                          navigate(`/paper-editor/${project.id}`)
                        }}
                      >
                        Open
                        <ArrowRight className="ml-1 h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
            </TabsContent>

            <TabsContent value="invitations" className="mt-0">
              {invitationsLoading ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {[1, 2].map((i) => (
                    <Card key={i} className="rounded-2xl border border-border/80 overflow-hidden">
                      <CardHeader className="pb-2">
                        <Skeleton className="h-11 w-11 rounded-xl mb-3" />
                        <Skeleton className="h-5 w-3/4 mb-2 rounded" />
                        <Skeleton className="h-4 w-1/2 rounded" />
                      </CardHeader>
                    </Card>
                  ))}
                </div>
              ) : invitations.length === 0 ? (
                <Card className="rounded-2xl border border-dashed border-border/80 bg-card/80 backdrop-blur-sm overflow-hidden">
                  <CardContent className="flex flex-col items-center justify-center py-16 px-6">
                    <div className="rounded-2xl bg-muted/50 p-6 mb-5 ring-1 ring-primary/10">
                      <Mail className="h-12 w-12 text-muted-foreground" />
                    </div>
                    <h3 className="text-lg font-semibold text-foreground mb-2">No invitations</h3>
                    <p className="text-sm text-muted-foreground text-center max-w-md">
                      When someone shares a project with you, invitations will appear here.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {invitations.map((inv) => (
                    <Card
                      key={inv.id}
                      className="rounded-2xl border border-border/80 bg-card/95 backdrop-blur-sm overflow-hidden"
                    >
                      <CardHeader className="pb-2">
                        <div className="flex items-start justify-between gap-2 mb-3">
                          <Avatar className="h-11 w-11 rounded-xl">
                            <AvatarFallback className="rounded-xl bg-primary/10 text-primary font-medium">
                              {inv.projectTitle.slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <Badge variant="outline" className="rounded-lg text-xs capitalize">{inv.role}</Badge>
                        </div>
                        <CardTitle className="line-clamp-2 text-base font-semibold mb-1">
                          {inv.projectTitle}
                        </CardTitle>
                        <CardDescription className="flex items-center gap-2 text-xs">
                          <Clock className="h-3 w-3 shrink-0" />
                          <span>{getTimeAgo(inv.createdAt)}</span>
                        </CardDescription>
                      </CardHeader>
                      <Separator className="bg-border/50" />
                      <CardContent className="pt-3 pb-4 flex items-center gap-2">
                        <Button
                          size="sm"
                          className="rounded-lg flex-1"
                          onClick={() => handleAcceptInvitation(inv)}
                          disabled={acceptingId === inv.id || decliningId === inv.id}
                        >
                          {acceptingId === inv.id ? (
                            <span className="flex items-center gap-1.5">Accepting…</span>
                          ) : (
                            <>
                              <Check className="mr-1.5 h-3.5 w-3.5" />
                              Accept
                            </>
                          )}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="rounded-lg shrink-0"
                          onClick={() => handleDeclineInvitation(inv)}
                          disabled={acceptingId === inv.id || decliningId === inv.id}
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </div>
      </main>
    </div>
  )
}
