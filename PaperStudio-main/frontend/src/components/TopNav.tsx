import { useState, useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Home, FileText, BookOpen, MessageSquare, Sun, Moon, Menu, X, User, Settings, LogOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useTheme } from '@/components/ThemeProvider'
import { supabase } from '@/lib/supabase'
import type { User as SupabaseUser } from '@supabase/supabase-js'
import Logo from '@/components/Logo.png'
import Logo2 from '@/components/Logo2.png'

const navLinks = [
  { name: 'Home', href: '/home', icon: Home },
  { name: 'Paper Studios', href: '/paper-studios', icon: FileText },
  { name: 'Chat', href: '/chat', icon: MessageSquare },
  { name: 'Find Relevant Papers', href: '/find-papers', icon: BookOpen },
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
    const last = parts.at(-1)
    return (parts[0][0] + (last?.[0] ?? '')).toUpperCase().slice(0, 2)
  }
  return displayName.slice(0, 2).toUpperCase() || 'U'
}

export default function TopNav() {
  const location = useLocation()
  const navigate = useNavigate()
  const { theme, toggleTheme } = useTheme()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [user, setUser] = useState<SupabaseUser | null>(null)
  const isDark = theme === 'dark'

  const handleLogout = async () => {
    if (supabase) await supabase.auth.signOut()
    navigate('/login')
  }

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

  const displayName = getDisplayName(user)
  const initials = getInitials(displayName)

  return (
    <header className="fixed top-0 left-0 right-0 z-50 h-14 bg-background/80 dark:bg-background/80 backdrop-blur-xl backdrop-saturate-150">
      <div className="flex h-full items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          <Link to="/home" className="flex items-center gap-2">
            <img src={theme === 'dark' ? Logo2 : Logo} alt="PaperStudio" className="h-8 object-contain" />
          </Link>
        </div>

        <nav className="hidden md:flex items-center gap-1">
          {navLinks.map((item) => {
            const isActive = location.pathname === item.href
            return (
              <Link
                key={item.name}
                to={item.href}
                className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-primary/15 dark:bg-primary/20 text-primary border border-primary/20 dark:border-primary/30 backdrop-blur-sm shadow-sm'
                    : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
                }`}
              >
                <item.icon className="h-4 w-4" />
                {item.name}
              </Link>
            )
          })}
        </nav>

        <div className="flex items-center gap-2">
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
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden h-9 w-9"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="absolute top-14 left-0 right-0 md:hidden border-b border-border/50 bg-background/90 dark:bg-background/90 backdrop-blur-xl backdrop-saturate-150 shadow-lg">
          <nav className="flex flex-col p-3 gap-0.5">
            {navLinks.map((item) => {
              const isActive = location.pathname === item.href
              return (
                <Link
                  key={item.name}
                  to={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-primary/15 dark:bg-primary/20 text-primary border border-primary/20 dark:border-primary/30 backdrop-blur-sm'
                      : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
                  }`}
                >
                  <item.icon className="h-4 w-4" />
                  {item.name}
                </Link>
              )
            })}
          </nav>
        </div>
      )}
    </header>
  )
}
