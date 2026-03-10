import { Link, useLocation } from 'react-router-dom'
import { Home, FileText, ChevronLeft, ChevronRight, MessageSquare, Sun, Moon, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTheme } from '@/components/ThemeProvider'
import Logo from './Logo.png'
import Logo2 from './Logo2.png'

const navigation = [
  { name: 'Home', href: '/home', icon: Home },
  { name: 'Paper Studios', href: '/paper-studios', icon: FileText },
  { name: 'Chat', href: '/chat', icon: MessageSquare },
]

interface SidebarProps {
  readonly isCollapsed?: boolean
  readonly onToggle?: () => void
  readonly isMobile?: boolean
  readonly onMobileClose?: () => void
}

export default function Sidebar({ isCollapsed = false, onToggle, isMobile = false, onMobileClose }: SidebarProps) {
  const location = useLocation()
  const { theme, toggleTheme } = useTheme()
  const isDark = theme === 'dark'

  return (
    <>
      {/* Mobile overlay */}
      {isMobile && !isCollapsed && (
        <div 
          className="fixed inset-0 bg-black/20 dark:bg-black/40 backdrop-blur-sm z-40 lg:hidden"
          onClick={onMobileClose}
        />
      )}
      <div className={cn(
        "flex h-screen flex-col border-r border-black/5 dark:border-white/10 bg-white/70 dark:bg-gray-900/70 backdrop-blur-xl backdrop-saturate-150 shadow-sm transition-all duration-300",
        isCollapsed ? "w-16" : "w-64",
        // Mobile: drawer behavior
        isMobile && "fixed left-0 top-0 z-50",
        isMobile && isCollapsed && "-translate-x-full",
        // Desktop: always visible
        !isMobile && "relative"
      )}>
      <div className="flex h-16 items-center border-b border-black/5 dark:border-white/10 px-3 sm:px-6 justify-between">
        {!isCollapsed && (
          <div className="flex items-center gap-2">
            <img
              src={theme === 'dark' ? Logo2 : Logo}
              alt="PaperStudio"
              className="h-8 object-contain"
            />
          </div>
        )}
        {isCollapsed && (
          <div className="mx-auto">
            <img
              src={theme === 'dark' ? Logo2 : Logo}
              alt="PaperStudio"
              className="h-8 w-8 object-contain"
            />
          </div>
        )}
        <div className="flex items-center gap-2">
          {isMobile && !isCollapsed && onMobileClose && (
            <Button
              variant="ghost"
              size="icon"
              onClick={onMobileClose}
              className="h-8 w-8"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
          {!isMobile && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onToggle}
                  className="h-8 w-8"
                >
                  {isCollapsed ? (
                    <ChevronRight className="h-4 w-4" />
                  ) : (
                    <ChevronLeft className="h-4 w-4" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">
                {isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              </TooltipContent>
            </Tooltip>
          )}
        </div>
      </div>
      <nav className="flex-1 space-y-1 px-3 py-4">
        {navigation.map((item) => {
          const isActive = location.pathname === item.href
          return (
            <Tooltip key={item.name} disableHoverableContent={!isCollapsed}>
              <TooltipTrigger asChild>
                <Link
                  to={item.href}
                    onClick={isMobile && onMobileClose ? onMobileClose : undefined}
                  className={cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all',
                    isActive
                      ? 'bg-primary/15 dark:bg-primary/20 text-primary border border-primary/20 dark:border-primary/30 backdrop-blur-sm shadow-sm'
                      : 'text-muted-foreground hover:bg-accent/50 hover:text-accent-foreground',
                    isCollapsed && 'justify-center'
                  )}
                >
                  <item.icon className="h-5 w-5 flex-shrink-0" />
                  {!isCollapsed && (
                    <>
                      <span>{item.name}</span>
                      {item.name === 'AI Detector' && (
                        <Badge variant="secondary" className="ml-auto text-xs">Ethics</Badge>
                      )}
                    </>
                  )}
                </Link>
              </TooltipTrigger>
              {isCollapsed && (
                <TooltipContent side="right">
                  {item.name}
                </TooltipContent>
              )}
            </Tooltip>
          )
        })}
      </nav>
      {!isCollapsed && (
        <>
          <Separator />
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Theme</span>
              <Button
                variant="outline"
                size="icon"
                onClick={toggleTheme}
                className="h-8 w-8"
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </Button>
            </div>
            <div className="rounded-lg bg-black/5 dark:bg-white/10 backdrop-blur-sm p-3 border border-black/5 dark:border-white/10">
              <p className="text-xs font-medium mb-1">Pro Tip</p>
              <p className="text-xs text-muted-foreground">
                Use the AI Detector to check your generated content for academic integrity.
              </p>
            </div>
          </div>
        </>
      )}
    </div>
    </>
  )
}
