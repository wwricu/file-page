'use client'

import { useState } from 'react'

interface Props {
  action: string
  withPassword: boolean
}

export default function DownloadButton({ action, withPassword }: Props) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function download() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const res = await fetch(action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(password ? { password } : {}),
      })
      if (res.status === 401) {
        setError('Wrong password')
        return
      }
      if (res.status === 404) {
        setError('This link is no longer available')
        return
      }
      if (!res.ok) {
        setError(`Request failed (${res.status})`)
        return
      }
      const { url } = await res.json()
      location.href = url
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
      <button className="primary" onClick={download} disabled={busy || (withPassword && !password)}>
        {busy ? 'Fetching link...' : 'Download file'}
      </button>
      {error && <p className="error">{error}</p>}
    </>
  )
}
