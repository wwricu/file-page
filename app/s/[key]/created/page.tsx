import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import CreatedShareLink from './CreatedShareLink'
import { fetchShareInfo } from '../share-info'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Share created',
}

export default async function CreatedSharePage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params
  const meta = await fetchShareInfo(key)
  if (meta === null) notFound()

  const requestHeaders = await headers()
  const forwardedHost = requestHeaders.get('x-forwarded-host')?.split(',')[0].trim()
  const host = forwardedHost || requestHeaders.get('host')
  const protocol = requestHeaders.get('x-forwarded-proto')?.split(',')[0].trim()
    || (process.env.NODE_ENV === 'development' ? 'http' : 'https')
  const origin = host ? `${protocol}://${host}` : ''

  return (
    <main>
      <div className="card">
        <h1>Share created</h1>
        <CreatedShareLink
          baseUrl={`${origin}/s/${encodeURIComponent(key)}`}
          encrypted={meta.encrypted}
        />
        <a className="primary" href="/" target="_blank" rel="noopener noreferrer">New share</a>
      </div>
    </main>
  )
}
