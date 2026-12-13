'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

export default function ShareAction({
  action,
  isText,
  withPassword,
}: {
  action: string
  isText: boolean
  withPassword: boolean
}) {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [text, setText] = useState('')
  const [copied, setCopied] = useState(false)
  const passwordTooLong = password.length > 64

  async function read() {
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
      const payload = await res.json()
      if (isText) {
        setText(payload)
      } else {
        location.href = payload
        router.refresh()
      }
    } catch {
      setError('Network error, please retry')
    } finally {
      setBusy(false)
    }
  }

  async function copyText() {
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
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
              if (e.key === 'Enter') read().then()
            }}
          />
        </label>
      )}
      {withPassword && passwordTooLong && <p className="error">Password is too long (max 64 characters)</p>}
      {text && (
        <>
          <pre className="text-body">{text}</pre>
          <button className="ghost" onClick={copyText}>{copied ? 'Copied' : 'Copy text'}</button>
        </>
      )}
      <button className="primary" onClick={read} disabled={busy || (withPassword && !password)}>
        {busy ? 'Loading...' : isText ? 'Show text' : 'Download file'}
      </button>
      {error && <p className="error">{error}</p>}
    </>
  )
}
