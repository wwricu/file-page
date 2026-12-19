import type { Metadata } from 'next'
import { headers } from 'next/headers'
import CreatedShareLink from './CreatedShareLink'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Share created',
}

export default async function CreatedSharePage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params
  const requestHeaders = await headers()
  const forwardedHost = requestHeaders.get('x-forwarded-host')?.split(',')[0].trim()
  const host = forwardedHost || requestHeaders.get('host')
  const protocol = requestHeaders.get('x-forwarded-proto')?.split(',')[0].trim()
    || (process.env.NODE_ENV === 'development' ? 'http' : 'https')
  const origin = host ? `${protocol}://${host}` : ''

  return (
    <main>
      <div className="card created-card">
        <CreatedShareLink baseUrl={`${origin}/s/${encodeURIComponent(key)}`} />
        <a className="ghost" href="/" target="_blank" rel="noopener noreferrer">Create another share</a>
      </div>
    </main>
  )
}
