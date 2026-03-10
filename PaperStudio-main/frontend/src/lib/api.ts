/**
 * API base URL for backend. When frontend and backend are on different hosts,
 * set VITE_API_URL (e.g. https://api.yourapp.com). Leave unset for same-origin or proxy.
 */
export const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')

/**
 * WebSocket base URL for backend. Set VITE_WS_URL when using WS on a separate host.
 */
export const WS_BASE = (import.meta.env.VITE_WS_URL ?? '').replace(/\/$/, '')

/**
 * Fetch from the configured API base. Use for all backend API calls so separate hosting works.
 * Path should start with / (e.g. /api/projects).
 */
export function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  return fetch(`${API_BASE}${path}`, init)
}
