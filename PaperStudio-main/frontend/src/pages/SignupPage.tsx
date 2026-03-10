import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { UserPlus, Loader2, ArrowLeft, Eye, EyeOff, Mail } from 'lucide-react'
import Logo from '@/components/Logo.png'
import Logo2 from '@/components/Logo2.png'
import { useTheme } from '@/components/ThemeProvider'
import { supabase } from '@/lib/supabase'

export default function SignupPage() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [emailError, setEmailError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [confirmPasswordError, setConfirmPasswordError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [agreedToTerms, setAgreedToTerms] = useState(false)
  const [verificationSent, setVerificationSent] = useState(false)
  const [existingUserDialogOpen, setExistingUserDialogOpen] = useState(false)
  const [termsError, setTermsError] = useState<string | null>(null)
  const [generalError, setGeneralError] = useState<string | null>(null)
  const { theme } = useTheme()
  const navigate = useNavigate()

  const validateName = (value: string): string | null => {
    if (!value.trim()) return 'Full name is required.'
    return null
  }

  const validateEmail = (value: string): string | null => {
    const trimmed = value.trim()
    if (!trimmed) return 'Email is required.'
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(trimmed)) return 'Enter a valid email address.'
    return null
  }

  const validatePassword = (value: string): string | null => {
    if (!value) return 'Password is required.'
    if (value.length < 8) return 'Use at least 8 characters.'
    return null
  }

  const validateConfirmPassword = (value: string, pwd: string): string | null => {
    if (!value) return 'Please confirm your password.'
    if (value !== pwd) return 'Passwords do not match.'
    return null
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // reset any previous dialogs and errors
    setVerificationSent(false)
    setExistingUserDialogOpen(false)
    setGeneralError(null)
    setTermsError(null)

    // run validations once on submit
    const newNameError = validateName(name)
    const newEmailError = validateEmail(email)
    const newPasswordError = validatePassword(password)
    const newConfirmPasswordError = validateConfirmPassword(confirmPassword, password)

    setNameError(newNameError)
    setEmailError(newEmailError)
    setPasswordError(newPasswordError)
    setConfirmPasswordError(newConfirmPasswordError)

    if (newNameError || newEmailError || newPasswordError || newConfirmPasswordError) {
      return
    }
    if (!agreedToTerms) {
      setTermsError('You must accept the terms and conditions.')
      return
    }
    if (!supabase) {
      setGeneralError('Authentication service is unreachable. Please try again later.')
      return
    }
    setLoading(true)
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { full_name: name.trim() },
        },
      })
      if (error) {
        const msg = (error.message || '').toLowerCase()
        const alreadyExists = msg.includes('already registered') || msg.includes('already exist') || msg.includes('user already') || msg.includes('duplicate') || msg.includes('already been registered')
        if (alreadyExists) {
          setEmailError('An account with this email already exists.')
          setExistingUserDialogOpen(true)
        } else {
          if (msg.includes('password') || msg.includes('weak')) {
            setPasswordError(error.message || 'Password is too weak.')
          } else {
            setGeneralError(error.message || 'Sign up failed. Please try again.')
          }
        }
        return
      }
      // Supabase: if identities array is empty, the user already exists but is not linked,
      // which typically means the account already exists.
      if (data.user && Array.isArray((data.user as any).identities) && (data.user as any).identities.length === 0) {
        setEmailError('An account with this email already exists.')
        setExistingUserDialogOpen(true)
        return
      }
      if (data.session) {
        setGeneralError(null)
        navigate('/home')
      } else if (data.user && !data.session) {
        setGeneralError(null)
        setVerificationSent(true)
      } else {
        setGeneralError(null)
        navigate('/home')
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Something went wrong. Please try again.'
      setGeneralError(message)
      console.error('Sign up failed:', message)
    } finally {
      setLoading(false)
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
              <UserPlus className="h-6 w-6" />
            </div>
            <CardTitle className="text-2xl">Sign up</CardTitle>
            <CardDescription>
              Create an account to save projects and sync across devices
            </CardDescription>
          </CardHeader>
          <CardContent>
            <>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="signup-name">Full name</Label>
                    <Input
                      id="signup-name"
                      type="text"
                      placeholder="Your name"
                      value={name}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                        const value = e.target.value
                        setName(value)
                        setNameError(validateName(value))
                      }}
                      autoComplete="name"
                      disabled={loading}
                      className={nameError ? 'border-destructive focus-visible:ring-destructive' : ''}
                    />
                    {nameError && <p className="mt-1 text-xs text-destructive">{nameError}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signup-email">Email</Label>
                    <Input
                      id="signup-email"
                      type="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                        const value = e.target.value
                        setEmail(value)
                        setEmailError(validateEmail(value))
                      }}
                      autoComplete="email"
                      disabled={loading}
                      className={emailError ? 'border-destructive focus-visible:ring-destructive' : ''}
                    />
                    {emailError && <p className="mt-1 text-xs text-destructive">{emailError}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signup-password">Password</Label>
                    <div className="relative">
                      <Input
                        id="signup-password"
                        type={showPassword ? 'text' : 'password'}
                        placeholder="•••••••• (min 8 characters)"
                        value={password}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                          const value = e.target.value
                          setPassword(value)
                          setPasswordError(validatePassword(value))
                          if (confirmPassword) {
                            setConfirmPasswordError(
                              validateConfirmPassword(confirmPassword, value)
                            )
                          }
                        }}
                        autoComplete="new-password"
                        disabled={loading}
                        className={`pr-10 ${passwordError ? 'border-destructive focus-visible:ring-destructive' : ''}`}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                        onClick={() => setShowPassword((p: boolean) => !p)}
                        tabIndex={-1}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4 text-muted-foreground" /> : <Eye className="h-4 w-4 text-muted-foreground" />}
                      </Button>
                    </div>
                    {passwordError && <p className="mt-1 text-xs text-destructive">{passwordError}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signup-confirm">Confirm password</Label>
                    <div className="relative">
                      <Input
                        id="signup-confirm"
                        type={showConfirmPassword ? 'text' : 'password'}
                        placeholder="••••••••"
                        value={confirmPassword}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                          const value = e.target.value
                          setConfirmPassword(value)
                          setConfirmPasswordError(
                            validateConfirmPassword(value, password)
                          )
                        }}
                        autoComplete="new-password"
                        disabled={loading}
                        className={`pr-10 ${confirmPasswordError ? 'border-destructive focus-visible:ring-destructive' : ''}`}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                        onClick={() => setShowConfirmPassword((p: boolean) => !p)}
                        tabIndex={-1}
                        aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                      >
                        {showConfirmPassword ? <EyeOff className="h-4 w-4 text-muted-foreground" /> : <Eye className="h-4 w-4 text-muted-foreground" />}
                      </Button>
                    </div>
                    {confirmPasswordError && <p className="mt-1 text-xs text-destructive">{confirmPasswordError}</p>}
                  </div>
                  <div className="flex items-start gap-2">
                    <input
                      id="signup-terms"
                      type="checkbox"
                      checked={agreedToTerms}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                        setAgreedToTerms(e.target.checked)
                        if (termsError) setTermsError(null)
                      }}
                      disabled={loading}
                      className={`mt-1 h-4 w-4 rounded border-input ${termsError ? 'ring-2 ring-destructive' : ''}`}
                    />
                    <Label htmlFor="signup-terms" className="text-sm font-normal cursor-pointer leading-tight">
                      I agree to the{' '}
                      <Link to="/terms" className="font-medium text-primary underline underline-offset-4 hover:no-underline" target="_blank" rel="noopener noreferrer">
                        Terms and Conditions
                      </Link>
                    </Label>
                  </div>
                  {termsError && <p className="mt-1 text-xs text-destructive">{termsError}</p>}
                  {generalError && (
                    <p className="text-center text-sm text-destructive">
                      {generalError}
                    </p>
                  )}
                  <Button type="submit" className="w-full" size="lg" disabled={loading}>
                    {loading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Creating account...
                      </>
                    ) : (
                      'Create account'
                    )}
                  </Button>
                </form>
                <p className="mt-6 text-center text-sm text-muted-foreground">
                  Already have an account?{' '}
                  <Link to="/login" className="font-medium text-primary underline underline-offset-4 hover:no-underline">
                    Log in
                  </Link>
                </p>
            </>
          </CardContent>
          {/* Verification email sent popup */}
          <Dialog open={verificationSent} onOpenChange={(open) => !open && setVerificationSent(false)}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Mail className="h-7 w-7" />
                </div>
                <DialogTitle className="text-center">Verification email sent</DialogTitle>
                <DialogDescription className="text-center">
                  We&apos;ve sent a verification link to{' '}
                  <strong className="text-foreground">{email}</strong>. Please check your inbox and click the
                  link to verify your account, then you can log in.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="flex flex-col gap-2 sm:flex-row sm:justify-center">
                <Button asChild className="w-full sm:w-auto" size="lg">
                  <Link to="/login">Go to Login</Link>
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Existing user popup */}
          <Dialog open={existingUserDialogOpen} onOpenChange={(open) => !open && setExistingUserDialogOpen(false)}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle className="text-center">Account already exists</DialogTitle>
                <DialogDescription className="text-center">
                  An account with <strong className="text-foreground">{email}</strong> already exists. Please log
                  in instead of signing up again.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="flex flex-col gap-2 sm:flex-row sm:justify-center">
                <Button asChild variant="outline" className="w-full sm:w-auto" size="lg">
                  <Link to="/login">Go to Login</Link>
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </Card>
      </main>
    </div>
  )
}
