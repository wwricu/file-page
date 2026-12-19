export interface ShareRead {
  filename: string | null
  size: number | null
  encrypted: boolean
  delete_on_read: boolean
  expire_time: string | null
  content: string | null
  url: string | null
}

export async function fetchShareRead(key: string): Promise<ShareRead | 'locked' | null> {
  const apiUrl = process.env.API_URL ?? 'http://localhost:8000'
  const res = await fetch(`${apiUrl}/share/${encodeURIComponent(key)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
    cache: 'no-store',
  })
  if (res.status === 401) return 'locked'
  return res.ok ? await res.json() : null
}
