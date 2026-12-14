'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { decryptBytes, decryptText, isEncrypted, isEncryptedText } from '@/crypto'

interface ShareRead {
  content: string | null
  url: string | null
}

export default function ShareAction({
  action,
  withPassword,
  filename,
  exhausted,
}: {
  action: string
  withPassword: boolean
  filename: string | null
  exhausted: boolean
}) {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState<'open' | 'file' | null>(null)
  const [error, setError] = useState('')
  const [opened, setOpened] = useState(false)
  const [text, setText] = useState('')
  const [url, setUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const passwordTooLong = password.length > 64

  function linkKey(): string {
    return location.hash.slice(1)
  }

  async function request(): Promise<ShareRead | null> {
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
        return null
      }
      return await res.json()
    } catch {
      setError('Network error, please retry')
      return null
    }
  }

  async function open() {
    if (busy) return
    setBusy('open')
    setError('')
    try {
      const payload = await request()
      if (payload === null) return
      const key = linkKey()
      if (payload.content !== null) {
        if (isEncryptedText(payload.content)) {
          if (!key) {
            setError('The link is incomplete — the key after # is missing')
            return
          }
          try {
            setText(await decryptText(key, payload.content))
          } catch {
            setError('Failed to decrypt the text')
            return
          }
        } else {
          setText(payload.content)
        }
      }
      setUrl(payload.url)
      setOpened(true)
      router.refresh()
    } finally {
      setBusy(null)
    }
  }

  async function downloadFile() {
    if (busy || url === null) return
    setBusy('file')
    setError('')
    try {
      const key = linkKey()
      if (!key) {
        location.href = url
        return
      }
      const raw = new Uint8Array(await (await fetch(url)).arrayBuffer())
      let data = raw
      if (isEncrypted(raw)) {
        try {
          data = await decryptBytes(key, raw)
        } catch {
          setError('Failed to decrypt the file')
          return
        }
      }
      const href = URL.createObjectURL(new Blob([data]))
      const anchor = document.createElement('a')
      anchor.href = href
      anchor.download = filename ?? 'download'
      anchor.click()
      URL.revokeObjectURL(href)
    } catch {
      setError('Network error, please retry')
    } finally {
      setBusy(null)
    }
  }

  async function copyText() {
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <>
      {withPassword && !opened && (
        <label className="field">
          Password
          <input
            type="password"
            value={password}
            autoFocus
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') open().then()
            }}
          />
        </label>
      )}
      {withPassword && passwordTooLong && <p className="error">Password is too long (max 64 characters)</p>}
      {!opened && (exhausted ? (
        <p className="notice">Read limit reached</p>
      ) : (
        <button className="primary" onClick={open} disabled={busy !== null || (withPassword && !password)}>
          {busy === 'open' ? 'Loading...' : 'Open'}
        </button>
      ))}
      {url !== null && (
        <button
          className={text ? 'ghost download' : 'primary'}
          onClick={downloadFile}
          disabled={busy !== null}
        >
          {busy === 'file' ? 'Loading...' : 'Download file'}
        </button>
      )}
      {text && (
        <>
          <pre className="text-body">{text}</pre>
          <button className="ghost" onClick={copyText}>{copied ? 'Copied' : 'Copy text'}</button>
        </>
      )}
      {error && <p className="error">{error}</p>}
    </>
  )
}
