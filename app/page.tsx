import { headers } from 'next/headers'
import UploadForm from './UploadForm'

export const dynamic = 'force-dynamic'

export default async function Home() {
  const cookie = (await headers()).get('cookie') ?? ''
  let authed = false
  try {
    const res = await fetch(`${process.env.API_URL ?? 'http://localhost:8000'}/share/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie },
      body: '{}',
    })
    authed = res.status !== 401 && res.status !== 403
  } catch {}

  if (!authed) {
    return (
      <main>
        <div className="card">
          <h1>File Drop</h1>
          <p className="notice">Sign in to upload</p>
        </div>
      </main>
    )
  }

  return <UploadForm />
}
