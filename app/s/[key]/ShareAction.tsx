'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { decryptBytes, decryptText, isEncrypted, isEncryptedText } from '@/crypto'

export default function ShareAction({
  action,
  canReadText,
  canReadFile,
  withPassword,
  filename,
}: {
  action: string
  canReadText: boolean
  canReadFile: boolean
  withPassword: boolean
  filename: string | null
}) {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState<'text' | 'file' | null>(null)
  const [error, setError] = useState('')
  const [text, setText] = useState('')
  const [copied, setCopied] = useState(false)
  const passwordTooLong = password.length > 64

  function linkKey(): string {
    return location.hash.slice(1)
  }

  async function request(read: 'text' | 'file'): Promise<string | null> {
    try {
      const res = await fetch(action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, read }),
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

  async function readText() {
    if (busy) return
    setBusy('text')
    setError('')
    try {
      const payload = await request('text')
      if (payload === null) return
      const key = linkKey()
      if (isEncryptedText(payload)) {
        if (!key) {
          setError('The link is incomplete — the key after # is missing')
          return
        }
        try {
          setText(await decryptText(key, payload))
        } catch {
          setError('Failed to decrypt the text')
          return
        }
      } else {
        setText(payload)
      }
      router.refresh()
    } finally {
      setBusy(null)
    }
  }

  async function downloadFile() {
    if (busy) return
    setBusy('file')
    setError('')
    try {
      const url = await request('file')
      if (url === null) return
      const key = linkKey()
      if (!key) {
        location.href = url
        router.refresh()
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
      router.refresh()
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
      {withPassword && (
        <label className="field">
          Password
          <input
            type="password"
            value={password}
            autoFocus
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              if (canReadText) readText().then()
              else if (canReadFile) downloadFile().then()
            }}
          />
        </label>
      )}
      {withPassword && passwordTooLong && <p className="error">Password is too long (max 64 characters)</p>}
      {canReadText && (
        <button className="primary" onClick={readText} disabled={busy !== null || (withPassword && !password)}>
          {busy === 'text' ? 'Loading...' : 'Show text'}
        </button>
      )}
      {canReadFile && (
        <button
          className={canReadText ? 'ghost download' : 'primary'}
          onClick={downloadFile}
          disabled={busy !== null || (withPassword && !password)}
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
