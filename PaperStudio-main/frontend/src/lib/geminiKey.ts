export interface StoredApiKeyLike {
  id?: string
  provider?: string
  apiKey?: string
}

/**
 * Read the currently active Gemini API key for this browser
 * from localStorage. Returns null if none is configured.
 */
export function getActiveGeminiApiKey(): string | null {
  const raw = typeof window !== 'undefined' ? localStorage.getItem('paperstudio-api-settings') : null
  if (!raw) return null

  try {
    const parsed = JSON.parse(raw) as {
      activeKeyId?: string | null
      keys?: StoredApiKeyLike[]
      activeKey?: { provider?: string; apiKey?: string }
    }

    const keys: StoredApiKeyLike[] = Array.isArray(parsed.keys) ? parsed.keys : []

    // Prefer explicit activeKeyId when present
    let activeKey: StoredApiKeyLike | undefined =
      keys.find((k) => parsed.activeKeyId && k.id === parsed.activeKeyId)

    // Fall back to stored activeKey snapshot from Settings
    if (!activeKey && parsed.activeKey) {
      activeKey = parsed.activeKey
    }

    // If still nothing, choose the first usable key
    if (!activeKey && keys.length > 0) {
      activeKey =
        // Prefer keys whose provider is (case-insensitive) "gemini"
        keys.find((k) => (k.provider ?? '').toLowerCase() === 'gemini' && typeof k.apiKey === 'string') ??
        // Otherwise just take the first key with a non-empty apiKey
        keys.find((k) => typeof k.apiKey === 'string' && k.apiKey.trim().length > 0)
    }

    const provider = (activeKey?.provider ?? 'gemini').toLowerCase()
    if (provider === 'gemini' && typeof activeKey?.apiKey === 'string') {
      const value = activeKey.apiKey.trim()
      if (value.length > 0) return value
    }
  } catch {
    // Ignore parse errors; treat as no key
    return null
  }

  return null
}

