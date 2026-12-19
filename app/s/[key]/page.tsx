import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { headers } from 'next/headers'
import ShareAction from './ShareAction'
import { fetchShareRead } from './share-read'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Share',
}

export default async function SharePage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params
  const share = await fetchShareRead(key)
  if (share === null) {
    notFound()
  }
  const requested = (await headers()).get('x-vercel-ip-timezone')
  const timeZone = requested && Intl.supportedValuesOf('timeZone').includes(requested) ? requested : Intl.DateTimeFormat().resolvedOptions().timeZone

  return (
    <main>
      <div className="card">
        <ShareAction
          action={`/api/share/${encodeURIComponent(key)}`}
          initialShare={share === 'locked' ? null : share}
          timeZone={timeZone}
        />
      </div>
    </main>
  )
}
