import { notFound } from 'next/navigation'
import { headers } from 'next/headers'
import { formatSize } from '@/format'
import ShareAction from './ShareAction'

export const dynamic = 'force-dynamic'

interface ShareInfo {
  filename: string | null
  size: number | null
  has_text: boolean
  has_password: boolean
  expire_time: string
  reads: number | null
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
  const exhausted = meta.reads !== null && meta.reads <= 0

  return (
    <main>
      <div className="card">
        <h1>{meta.filename !== null ? 'File share' : 'Text share'}</h1>
        <div className="meta-list">
          {meta.filename !== null && (
            <div>
              <span className="k">Filename</span>
              <span className="v">{meta.filename}</span>
            </div>
          )}
          {meta.filename !== null && meta.size !== null && (
            <div>
              <span className="k">Size</span>
              <span className="v">{formatSize(meta.size)}</span>
            </div>
          )}
          <div>
            <span className="k">Expires at</span>
            <span className="v">{expireLocal}{timeZone === 'UTC' && ' UTC'}</span>
          </div>
          {meta.reads !== null && (
            <div>
              <span className="k">Reads left</span>
              <span className="v">{meta.reads}</span>
            </div>
          )}
        </div>
        {expired ? (
          <p className="notice">This link has expired</p>
        ) : (
          <ShareAction
            action={`/api/share/${encodeURIComponent(key)}`}
            withPassword={meta.has_password}
            filename={meta.filename}
            exhausted={exhausted}
          />
        )}
      </div>
    </main>
  )
}
