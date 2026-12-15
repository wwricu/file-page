'use client'

import { useEffect, useRef, useState } from 'react'
import { decryptBytes, decryptText } from '@/crypto'

interface ShareRead {
  content: string | null
  url: string | null
}

function saveBlob(data: Uint8Array<ArrayBuffer>, filename: string | null) {
  const href = URL.createObjectURL(new Blob([data]))
  const anchor = document.createElement('a')
  anchor.href = href
  anchor.download = filename ?? 'download'
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(href), 0)
}

export default function ShareAction({
  action,
  burnAction,
  withPassword,
  encrypted,
  burn,
  hasText,
  filename,
}: {
  action: string
  burnAction: string
  withPassword: boolean
  encrypted: boolean
  burn: boolean
  hasText: boolean
  filename: string | null
}) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState<'open' | 'file' | null>(null)
  const [error, setError] = useState('')
  const [opened, setOpened] = useState(false)
  const [burned, setBurned] = useState(false)
  const [text, setText] = useState('')
  const [url, setUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (copyTimer.current !== null) clearTimeout(copyTimer.current)
  }, [])

  function linkKey(): string {
    return window.location.hash.slice(1)
  }

  async function request(): Promise<ShareRead | null> {
    try {
      const res = await fetch(action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(withPassword ? { password } : {}),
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

  async function confirmBurn() {
    if (!burn || !hasText) return
    try {
      await fetch(burnAction, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(withPassword ? { password } : {}),
      })
    } catch {
      // The text is already displayed; expiry and scheduled cleanup still bound its lifetime.
    }
  }

  async function open() {
    if (busy || (withPassword && !password)) return
    setBusy('open')
    setError('')
    try {
      const payload = await request()
      if (payload === null) return
      if (payload.content === null && payload.url === null) {
        setBurned(true)
        return
      }
      let plainText = ''
      if (payload.content !== null) {
        if (encrypted) {
          const key = linkKey()
          if (!key) {
            setError('The link is incomplete — the key after # is missing')
            return
          }
          try {
            plainText = await decryptText(key, payload.content)
          } catch {
            setError('Failed to decrypt the text. Check the full link, including the part after #.')
            return
          }
        } else {
          plainText = payload.content
        }
      }
      setText(plainText)
      setUrl(payload.url)
      setOpened(true)
      if (plainText) void confirmBurn()
    } finally {
      setBusy(null)
    }
  }

  async function downloadFile() {
    if (busy || url === null) return
    if (!encrypted) {
      window.location.assign(url)
      return
    }
    const key = linkKey()
    if (!key) {
      setError('The link is incomplete — the key after # is missing')
      return
    }
    setBusy('file')
    setError('')
    try {
      const res = await fetch(url)
      if (!res.ok) {
        setError('The download link has expired, reload the page')
        return
      }
      const data = new Uint8Array(await res.arrayBuffer())
      try {
        saveBlob(await decryptBytes(key, data), filename)
      } catch {
        setError('Failed to decrypt the file. Check the full link, including the part after #.')
      }
    } catch {
      setError('Network error, please retry')
    } finally {
      setBusy(null)
    }
  }

  async function copyText() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      if (copyTimer.current !== null) clearTimeout(copyTimer.current)
      copyTimer.current = setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Could not copy the text. Select it manually instead.')
    }
  }

  return (
    <>
      {withPassword && !opened && !burned && (
        <label className="field">
          Password
          <input
            type="password"
            value={password}
            maxLength={64}
            autoFocus
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') open().then()
            }}
          />
        </label>
      )}
      {burned ? (
        <p className="notice">This text has already been deleted</p>
      ) : !opened && (
        <button className="primary" onClick={open} disabled={busy !== null || (withPassword && !password)}>
          {busy === 'open' ? 'Loading...' : 'Open'}
        </button>
      )}
      {url !== null && (
        <button
          className={text ? 'ghost' : 'primary'}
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
