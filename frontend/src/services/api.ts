export type GenerationResult = {
  success: true
  story: string
  generated_tokens: number
  generation_time: number
  stop_reason: string
  device: string
}

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')

export async function requestApi<T>(path: string, token: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload.detail || payload.message || `Request failed (${response.status})`)
  return payload as T
}

export type HealthResponse = { model_available: boolean; model_loading: boolean; device: string; backend_status: string; database_available: boolean }

export async function getHealth(): Promise<HealthResponse> {
  const response = await fetch(`${API_BASE}/api/health`)
  if (!response.ok) throw new Error('Health check failed')
  return response.json()
}
