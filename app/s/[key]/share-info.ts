export interface ShareInfo {
  filename: string | null
  size: number | null
  has_text: boolean
  has_password: boolean
  encrypted: boolean
  delete_on_read: boolean
  expire_time: string
}

export async function fetchShareInfo(key: string): Promise<ShareInfo | null> {
  const apiUrl = process.env.API_URL ?? 'http://localhost:8000'
  const res = await fetch(`${apiUrl}/share/info/${encodeURIComponent(key)}`, { cache: 'no-store' })
  return res.ok ? await res.json() : null
}
