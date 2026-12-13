import { notFound } from 'next/navigation'
import { headers } from 'next/headers'
import { formatSize } from '@/format'
import ShareAction from './ShareAction'

export const dynamic = 'force-dynamic'

interface ShareInfo {
  is_text: boolean
  filename: string | null
  size: number | null
  has_password: boolean
  expire_time: string
  remaining: number | null
}

export default async function SharePage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params
  const apiUrl = process.env.API_URL ?? 'http://localhost:8000'
  const res = await fetch(`${apiUrl}/share/info/${encodeURIComponent(key)}`, { cache: 'no-store' })
  if (!res.ok) {
    notFound()
  }
  const meta: ShareInfo = await res.json()
  const expireTime = new Date(`${meta.expire_time}Z`)
  const requested = (await headers()).get('x-vercel-ip-timezone')
  const timeZone = requested && Intl.supportedValuesOf('timeZone').includes(requested) ? requested : 'UTC'
  const expireLocal = expireTime.toLocaleString('en-US', { hour12: false, timeZone })
  const expired = expireTime <= new Date()
  const exhausted = meta.remaining === 0

  return (
    <main>
      <div className="card">
        <h1>{meta.is_text ? 'Text share' : 'File share'}</h1>
        <div className="meta-list">
          {!meta.is_text && (
            <>
              <div>
                <span className="k">Filename</span>
                <span className="v">{meta.filename}</span>
              </div>
              <div>
                <span className="k">Size</span>
                <span className="v">{formatSize(meta.size ?? 0)}</span>
              </div>
            </>
          )}
          <div>
            <span className="k">Expires at</span>
            <span className="v">{expireLocal}{timeZone === 'UTC' && ' UTC'}</span>
          </div>
          {meta.remaining !== null && meta.remaining > 0 && (
            <div>
              <span className="k">Reads left</span>
              <span className="v">{meta.remaining}</span>
            </div>
          )}
        </div>
        {expired || exhausted ? (
          <p className="notice">{expired ? 'This link has expired' : 'Read limit reached'}</p>
        ) : (
          <ShareAction
            action={`/api/share/${encodeURIComponent(key)}`}
            isText={meta.is_text}
            withPassword={meta.has_password}
          />
        )}
      </div>
    </main>
  )
}
