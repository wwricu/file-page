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
  file_reads: number | null
  text_reads: number | null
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
  const canReadText = meta.has_text && (meta.text_reads === null || meta.text_reads > 0)
  const canReadFile = meta.filename !== null && (meta.file_reads === null || meta.file_reads > 0)
  const burnedText = !meta.has_text && meta.text_reads === 0
  const nothingLeft = !canReadText && !canReadFile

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
          {canReadFile && meta.file_reads !== null && (
            <div>
              <span className="k">File reads left</span>
              <span className="v">{meta.file_reads}</span>
            </div>
          )}
          {canReadText && meta.text_reads !== null && (
            <div>
              <span className="k">Text reads left</span>
              <span className="v">{meta.text_reads}</span>
            </div>
          )}
        </div>
        {expired ? (
          <p className="notice">This link has expired</p>
        ) : nothingLeft && !burnedText ? (
          <p className="notice">Read limit reached</p>
        ) : (
          <>
            {burnedText && <p className="notice">The text has been burned</p>}
            <ShareAction
              action={`/api/share/${encodeURIComponent(key)}`}
              canReadText={canReadText}
              canReadFile={canReadFile}
              withPassword={meta.has_password}
              filename={meta.filename}
            />
          </>
        )}
      </div>
    </main>
  )
}
