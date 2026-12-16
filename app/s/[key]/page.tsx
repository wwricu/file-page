import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { headers } from 'next/headers'
import { formatSize } from '@/format'
import ShareAction from './ShareAction'
import { fetchShareInfo } from './share-info'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const { key } = await params
  const meta = await fetchShareInfo(key)
  return meta === null ? {} : { title: meta.filename ?? 'Text share' }
}

export default async function SharePage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params
  const meta = await fetchShareInfo(key)
  if (meta === null) {
    notFound()
  }
  const expireTime = new Date(`${meta.expire_time}Z`)
  const requested = (await headers()).get('x-vercel-ip-timezone')
  const timeZone = requested && Intl.supportedValuesOf('timeZone').includes(requested) ? requested : 'UTC'
  const expireLocal = expireTime.toLocaleString('en-US', { hour12: false, timeZone })
  const expired = expireTime <= new Date()
  const deleted = meta.filename === null && !meta.has_text

  return (
    <main>
      <div className="card share-card">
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
        </div>
        {expired ? (
          <p className="notice">This link has expired</p>
        ) : deleted ? (
          <p className="notice">This text has been deleted</p>
        ) : (
          <ShareAction
            action={`/api/share/${encodeURIComponent(key)}`}
            withPassword={meta.has_password}
            encrypted={meta.encrypted}
            filename={meta.filename}
            deleteOnRead={meta.has_text && meta.delete_on_read}
            autoOpen={!meta.has_password && (!meta.has_text || meta.delete_on_read === false)}
          />
        )}
      </div>
    </main>
  )
}
