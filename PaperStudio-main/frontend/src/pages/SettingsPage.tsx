import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { User as SupabaseUser } from '@supabase/supabase-js'
import TopNav from '@/components/TopNav'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/use-toast'
import { supabase } from '@/lib/supabase'
import { apiFetch } from '@/lib/api'

export default function SettingsPage() {
  const navigate = useNavigate()
  const { toast } = useToast()

  const [user, setUser] = useState<SupabaseUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')

  type ApiMode = 'auto' | 'free_only' | 'user_only'
  type StoredApiKey = {
    id: string
    name: string
    provider: 'gemini'
    apiKey?: string
    createdAt: string
  }

  const [apiMode, setApiMode] = useState<ApiMode>('auto')
  const [apiKeys, setApiKeys] = useState<StoredApiKey[]>([])
  const [activeKeyId, setActiveKeyId] = useState<string | null>(null)
  const [newKeyValue, setNewKeyValue] = useState('')

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return
    }

    const loadUser = async () => {
      if (!supabase) {
        setLoading(false)
        return
      }
      const {
        data: { session },
      } = await supabase.auth.getSession()

      // If not signed in, just show an empty profile; API keys section is still guarded.
      if (session?.user) {
        const u = session.user
        setUser(u)
        setEmail(u.email ?? '')
        const meta = u.user_metadata as Record<string, unknown> | null
        const metaFullName = (meta?.full_name as string | undefined) ?? ''
        setFullName(metaFullName)
      }
      setLoading(false)
    }

    loadUser().catch(() => {
      setLoading(false)
    })
  }, [navigate])

  // Load API settings for current user from backend and mirror into localStorage
  useEffect(() => {
    const loadApiKeys = async () => {
      try {
        if (!supabase) return
        const {
          data: { session },
        } = await supabase.auth.getSession()
        if (!session?.access_token) return

        const res = await apiFetch('/api/user/api-keys', {
          headers: { Authorization: `Bearer ${session.access_token}` },
        })
        if (!res.ok) return
        const data = await res.json().catch(() => ({}))
        const keysFromServer = Array.isArray(data.keys) ? (data.keys as StoredApiKey[]) : []

        // Load client-side mode/active selection and any locally cached API keys from localStorage (UI-only)
        const raw = localStorage.getItem('paperstudio-api-settings')
        let mode: ApiMode = 'auto'
        let activeId: string | null = null
        let localKeys: StoredApiKey[] = []
        if (raw) {
          try {
            const parsed = JSON.parse(raw) as {
              mode?: ApiMode
              activeKeyId?: string | null
              keys?: StoredApiKey[]
            }
            if (parsed.mode === 'auto' || parsed.mode === 'free_only' || parsed.mode === 'user_only') {
              mode = parsed.mode
            }
            if (typeof parsed.activeKeyId === 'string') {
              activeId = parsed.activeKeyId
            }
            if (Array.isArray(parsed.keys)) {
              localKeys = parsed.keys
            }
          } catch {
            // ignore parse errors
          }
        }

        // Merge server keys (id/name/provider) with any locally cached apiKey values
        const mergedKeys: StoredApiKey[] = keysFromServer.map((serverKey) => {
          const local = localKeys.find((k) => k.id === serverKey.id)
          return local && local.apiKey
            ? { ...serverKey, apiKey: local.apiKey }
            : serverKey
        })

        const effectiveActiveId = activeId ?? mergedKeys[0]?.id ?? null
        persistApiSettings(mergedKeys, mode, effectiveActiveId)
      } catch {
        // ignore API errors; user can still manage keys locally later
      }
    }

    loadApiKeys().catch(() => {})
  }, [])

  const persistApiSettings = (nextKeys: StoredApiKey[], nextMode: ApiMode, nextActiveId: string | null) => {
    setApiKeys(nextKeys)
    setApiMode(nextMode)
    setActiveKeyId(nextActiveId)
    const activeKey = nextKeys.find((k) => k.id === nextActiveId) || null
    localStorage.setItem(
      'paperstudio-api-settings',
      JSON.stringify({
        mode: nextMode,
        keys: nextKeys,
        activeKeyId: nextActiveId,
        activeKey: activeKey
          ? { provider: activeKey.provider, apiKey: activeKey.apiKey }
          : null,
      }),
    )
  }

  const handleAddApiKey = () => {
    const trimmedName = 'My Gemini key'
    const trimmedValue = newKeyValue.trim()
    if (!trimmedValue) {
      toast({
        title: 'Enter an API key',
        description: 'Paste your Gemini API key before saving.',
        variant: 'destructive',
      })
      return
    }
    // Save to backend first
    ;(async () => {
      try {
        if (!supabase) {
          toast({
            title: 'Not signed in',
            description: 'Sign in to save API keys to your account.',
            variant: 'destructive',
          })
          return
        }
        const {
          data: { session },
        } = await supabase.auth.getSession()
        if (!session?.access_token) {
          toast({
            title: 'Not signed in',
            description: 'Sign in to save API keys to your account.',
            variant: 'destructive',
          })
          return
        }

        const res = await apiFetch('/api/user/api-keys', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            name: trimmedName,
            provider: 'gemini',
            apiKey: trimmedValue,
          }),
        })

        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          toast({
            title: 'Could not save API key',
            description: data.error || 'Please try again.',
            variant: 'destructive',
          })
          return
        }

        const data = await res.json().catch(() => ({}))
        const created = data.key as StoredApiKey | undefined
        if (!created) return

        // Keep the full API key only in this browser (localStorage) – never refetched from server.
        const createdWithSecret: StoredApiKey = { ...created, apiKey: trimmedValue }

        const nextKeys = [...apiKeys, createdWithSecret]
        const nextActiveId = activeKeyId ?? created.id
        persistApiSettings(nextKeys, apiMode, nextActiveId)
        setNewKeyValue('')
        toast({
          title: 'API key saved',
          description: 'Your Gemini API key is now saved to your account.',
        })
      } catch (e: any) {
        toast({
          title: 'Could not save API key',
          description: e?.message || 'Please try again.',
          variant: 'destructive',
        })
      }
    })()
  }

  const handleDeleteApiKey = (id: string) => {
    ;(async () => {
      try {
        if (!supabase) {
          toast({
            title: 'Not signed in',
            description: 'Sign in to manage saved API keys.',
            variant: 'destructive',
          })
          return
        }
        const {
          data: { session },
        } = await supabase.auth.getSession()
        if (!session?.access_token) {
          toast({
            title: 'Not signed in',
            description: 'Sign in to manage saved API keys.',
            variant: 'destructive',
          })
          return
        }

        const res = await apiFetch(`/api/user/api-keys/${id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${session.access_token}` },
        })
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          toast({
            title: 'Could not delete API key',
            description: data.error || 'Please try again.',
            variant: 'destructive',
          })
          return
        }

        const nextKeys = apiKeys.filter((k) => k.id !== id)
        const nextActiveId = activeKeyId === id ? (nextKeys[0]?.id ?? null) : activeKeyId
        persistApiSettings(nextKeys, apiMode, nextActiveId)
      } catch (e: any) {
        toast({
          title: 'Could not delete API key',
          description: e?.message || 'Please try again.',
          variant: 'destructive',
        })
      }
    })()
  }

  const handleSetActiveKey = (id: string) => {
    if (!apiKeys.some((k) => k.id === id)) return
    persistApiSettings(apiKeys, apiMode, id)
  }

  const handleChangeMode = (mode: ApiMode) => {
    persistApiSettings(apiKeys, mode, activeKeyId)
  }

  const handleSaveProfile = async () => {
    if (!supabase || !user) return
    setSaving(true)
    try {
      const { error } = await supabase.auth.updateUser({
        data: {
          full_name: fullName.trim() || null,
        },
      })

      if (error) {
        toast({
          title: 'Could not update profile',
          description: error.message || 'Please try again.',
          variant: 'destructive',
        })
        return
      }

      toast({
        title: 'Profile updated',
        description: 'Your profile settings have been saved.',
      })
    } catch (e: any) {
      toast({
        title: 'Could not update profile',
        description: e?.message || 'Please try again.',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen home-page-bg">
      <TopNav />
      <main className="pt-14 min-h-screen">
        <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-6">
          <Card className="border-2">
            <CardHeader>
              <CardTitle>Profile settings</CardTitle>
              <CardDescription>Manage your personal information for PaperStudio.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {loading ? (
                <p className="text-sm text-muted-foreground">Loading your profile…</p>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <Label>Email</Label>
                    <Input value={email} disabled className="bg-muted/40" />
                    <p className="text-xs text-muted-foreground">
                      Your email comes from your PaperStudio account and cannot be changed here.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="profile-full-name">Full name</Label>
                    <Input
                      id="profile-full-name"
                      type="text"
                      placeholder="Your full name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                    />
                  </div>

                  <div className="flex justify-end">
                    <Button onClick={handleSaveProfile} disabled={saving}>
                      {saving ? 'Saving…' : 'Save changes'}
                    </Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="border-2">
            <CardHeader>
              <CardTitle>API settings</CardTitle>
              <CardDescription>
                Manage Gemini API keys and how PaperStudio chooses between free and user-provided APIs.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-2">
                <Label>Mode</Label>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant={apiMode === 'auto' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => handleChangeMode('auto')}
                  >
                    Auto (recommended)
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  PaperStudio will automatically choose between free/server Gemini (when configured) and your own
                  Gemini key to keep things fast and low-cost.
                </p>
              </div>

              <div className="space-y-3">
                <Label>Add Gemini API key</Label>
                <div className="space-y-2">
                  <Input
                    type="password"
                    placeholder="Paste your Gemini API key"
                    value={newKeyValue}
                    onChange={(e) => setNewKeyValue(e.target.value)}
                  />
                </div>
                <div className="flex justify-end">
                  <Button type="button" size="sm" onClick={handleAddApiKey}>
                    Save key
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Keys are stored only in this browser&apos;s local storage and sent to the server only for the
                  requests that use them.
                </p>
              </div>

              <div className="space-y-2">
                <Label>Saved keys</Label>
                {apiKeys.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No API keys saved yet.</p>
                ) : (
                  <div className="space-y-2">
                    {apiKeys.map((key) => {
                      const masked =
                        typeof key.apiKey === 'string' && key.apiKey.length > 4
                          ? `${'•'.repeat(Math.max(0, key.apiKey.length - 4))}${key.apiKey.slice(-4)}`
                          : '••••••••'
                      const isActive = activeKeyId === key.id
                      return (
                        <div
                          key={key.id}
                          className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                        >
                          <div className="flex flex-col">
                            <span className="font-medium">{key.name}</span>
                            <span className="text-xs text-muted-foreground">
                              Provider: Gemini • Key: {masked}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              variant={isActive ? 'default' : 'outline'}
                              size="sm"
                              onClick={() => handleSetActiveKey(key.id)}
                            >
                              {isActive ? 'Active' : 'Set active'}
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleDeleteApiKey(key.id)}
                            >
                              Remove
                            </Button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  )
}
