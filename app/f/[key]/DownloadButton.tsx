'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

export default function DownloadButton({ action, withPassword }: { action: string; withPassword: boolean }) {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const passwordTooLong = password.length > 64

  async function download() {
    setBusy(true)
    setError('')
    try {
      const res = await fetch(action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      if (!res.ok) {
        setError(res.status === 401 ? 'Wrong password'
          : res.status === 404 ? 'This link is no longer available'
          : `Request failed (${res.status})`)
        return
      }
      location.href = await res.json()
      router.refresh()
    } catch {
      setError('Network error, please retry')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {withPassword && (
        <label className="field">
          Password
          <input
            type="password"
            value={password}
            autoFocus
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') download().then()
            }}
          />
        </label>
      )}
      {withPassword && passwordTooLong && <p className="error">Password is too long (max 64 characters)</p>}
      <button className="primary" onClick={download} disabled={busy || (withPassword && !password)}>
        {busy ? 'Fetching link...' : 'Download file'}
      </button>
      {error && <p className="error">{error}</p>}
    </>
  )
}
