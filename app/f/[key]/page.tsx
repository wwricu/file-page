import { notFound } from 'next/navigation'
import { headers } from 'next/headers'
import { formatSize } from '@/format'
import DownloadButton from './DownloadButton'

export const dynamic = 'force-dynamic'

interface FileInfo {
  filename: string
  size: number
  has_password: boolean
  expire_time: string
  downloads: number | null
}

export default async function SharePage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params
  const apiUrl = process.env.API_URL ?? 'http://localhost:8000'
  const res = await fetch(`${apiUrl}/file/info/${encodeURIComponent(key)}`, { cache: 'no-store' })
  if (!res.ok) {
    notFound()
  }
  const meta: FileInfo = await res.json()
  const expireTime = new Date(`${meta.expire_time}Z`)
  const requested = (await headers()).get('x-vercel-ip-timezone')
  const timeZone = requested && Intl.supportedValuesOf('timeZone').includes(requested) ? requested : 'UTC'
  const expireLocal = expireTime.toLocaleString('en-US', { hour12: false, timeZone })
  const expired = expireTime <= new Date()
  const exhausted = meta.downloads === 0

  return (
    <main>
      <div className="card">
        <h1>File share</h1>
        <div className="meta-list">
          <div>
            <span className="k">Filename</span>
            <span className="v">{meta.filename}</span>
          </div>
          <div>
            <span className="k">Size</span>
            <span className="v">{formatSize(meta.size)}</span>
          </div>
          <div>
            <span className="k">Expires at</span>
            <span className="v">{expireLocal}{timeZone === 'UTC' && ' UTC'}</span>
          </div>
          {meta.downloads !== null && meta.downloads > 0 && (
            <div>
              <span className="k">Downloads left</span>
              <span className="v">{meta.downloads}</span>
            </div>
          )}
        </div>
        {expired || exhausted ? (
          <p className="notice">{expired ? 'This link has expired' : 'Download limit reached'}</p>
        ) : (
          <DownloadButton action={`/api/file/${encodeURIComponent(key)}`} withPassword={meta.has_password} />
        )}
      </div>
    </main>
  )
}
