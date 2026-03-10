import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { LogIn, Loader2, ArrowLeft, Eye, EyeOff } from 'lucide-react'
import Logo from '@/components/Logo.png'
import Logo2 from '@/components/Logo2.png'
import { useTheme } from '@/components/ThemeProvider'
import { supabase } from '@/lib/supabase'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [resetLoading, setResetLoading] = useState(false)
  const [resetMessage, setResetMessage] = useState<string | null>(null)
  const [resetError, setResetError] = useState<string | null>(null)
  const [loginError, setLoginError] = useState<string | null>(null)
  const { theme } = useTheme()
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !password) {
      return
    }
    if (!supabase) {
      setLoginError('Authentication service is unavailable. Please try again later.')
      return
    }
    setLoginError(null)
    setLoading(true)
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (error) {
        setLoginError(error.message || 'Invalid email or password.')
        return
      }
      if (data.session) {
        setLoginError(null)
        navigate('/home')
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Sign in failed. Please try again.'
      setLoginError(message)
      console.error('Sign in failed:', message)
    } finally {
      setLoading(false)
    }
  }

  const handlePasswordReset = async () => {
    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      setResetError('Please enter your email to reset your password.')
      setResetMessage(null)
      return
    }
    if (!supabase) {
      setResetError('Password reset is not available right now. Please try again later.')
      setResetMessage(null)
      return
    }
    setResetLoading(true)
    setResetError(null)
    setResetMessage(null)
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail)
      if (error) {
        console.error('Password reset failed:', error.message)
        setResetError(error.message || 'Unable to send reset email. Please try again.')
        return
      }
      setResetMessage('If an account exists for this email, a password reset link has been sent.')
      window.alert('A password reset email has been sent to your email address if it exists in our system.')
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Please try again.'
      console.error('Password reset failed:', message)
      setResetError(message)
    } finally {
      setResetLoading(false)
    }
  }

  return (
    <div className="min-h-screen home-page-bg flex flex-col">
      <header className="border-b bg-background/80 backdrop-blur-sm">
        <div className="w-full flex h-14 items-center justify-between px-4">
          <Link to="/" className="flex items-center">
            <img src={theme === 'dark' ? Logo2 : Logo} alt="PaperStudios - Write Smarter, Not Harder" className="h-9 w-auto object-contain" />
          </Link>
          <Button variant="ghost" size="sm" asChild>
            <Link to="/" className="gap-2">
              <ArrowLeft className="h-4 w-4" />
              Back
            </Link>
          </Button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <Card className="w-full max-w-md border-2 shadow-lg">
          <CardHeader className="space-y-1 text-center">
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <LogIn className="h-6 w-6" />
            </div>
            <CardTitle className="text-2xl">Log in</CardTitle>
            <CardDescription>
              Enter your email and password to access PaperStudio
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="login-email">Email</Label>
                <Input
                  id="login-email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  disabled={loading}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="login-password">Password</Label>
                <div className="relative">
                  <Input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    disabled={loading}
                    className="pr-10"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                    onClick={() => setShowPassword((p) => !p)}
                    tabIndex={-1}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4 text-muted-foreground" /> : <Eye className="h-4 w-4 text-muted-foreground" />}
                  </Button>
                </div>
                <p className="mt-1 text-right">
                  <button
                    type="button"
                    onClick={handlePasswordReset}
                    disabled={loading || resetLoading}
                    className="text-sm text-primary underline underline-offset-4 hover:no-underline disabled:opacity-50"
                  >
                    Forgot your password?
                  </button>
                </p>
              </div>
              <Button type="submit" className="w-full" size="lg" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Signing in...
                  </>
                ) : (
                  'Sign in'
                )}
              </Button>
            </form>
            {resetMessage && (
              <p className="mt-4 text-center text-sm text-green-600 dark:text-green-400">
                {resetMessage}
              </p>
            )}
            {resetError && (
              <p className="mt-2 text-center text-sm text-destructive">
                {resetError}
              </p>
            )}
            {loginError && (
              <p className="mt-2 text-center text-sm text-destructive">
                {loginError}
              </p>
            )}
            <p className="mt-6 text-center text-sm text-muted-foreground">
              Don&apos;t have an account?{' '}
              <Link to="/signup" className="font-medium text-primary underline underline-offset-4 hover:no-underline">
                Sign up
              </Link>
            </p>
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
