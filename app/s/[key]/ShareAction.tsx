'use client'

import { useEffect, useRef, useState } from 'react'
import { decryptFile, decryptText } from '@/crypto'

interface ShareRead {
  content: string | null
  url: string | null
}

function saveBlob(data: Blob, filename: string | null) {
  const href = URL.createObjectURL(data)
  const anchor = document.createElement('a')
  anchor.href = href
  anchor.download = filename ?? 'download'
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(href), 0)
}

export default function ShareAction({
  action,
  withPassword,
  encrypted,
  filename,
  deleteOnRead,
  autoOpen,
}: {
  action: string
  withPassword: boolean
  encrypted: boolean
  filename: string | null
  deleteOnRead: boolean
  autoOpen: boolean
}) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState<'open' | 'file' | null>(null)
  const [error, setError] = useState('')
  const [opened, setOpened] = useState(false)
  const [deleted, setDeleted] = useState(false)
  const [text, setText] = useState('')
  const [url, setUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (autoOpen) open().then()
  }, [])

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

  async function open() {
    if (busy || (withPassword && !password)) return
    const key = encrypted ? linkKey() : ''
    if (encrypted && !key) {
      setError('The link is incomplete — the key after # is missing')
      return
    }
    setBusy('open')
    setError('')
    try {
      const payload = await request()
      if (payload === null) return
      if (payload.content === null && payload.url === null) {
        setDeleted(true)
        return
      }
      let plainText = ''
      if (payload.content !== null) {
        if (encrypted) {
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
      try {
        saveBlob(await decryptFile(key, res), filename)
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
    <div className="share-action">
      {withPassword && !opened && !deleted && (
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
      {deleted ? (
        <p className="notice">This text has already been deleted</p>
      ) : !opened ? (
        <button className="primary" onClick={open} disabled={busy !== null || (withPassword && !password)}>
          {busy === 'open' ? 'Loading...' : 'Open'}
        </button>
      ) : (
        <>
          {url !== null && (
            <button className="primary" onClick={downloadFile} disabled={busy !== null}>
              {busy === 'file' ? 'Loading...' : 'Download file'}
            </button>
          )}
          {text && (
            <section className="text-section">
              <pre className="text-body">{text}</pre>
              <button className="ghost" onClick={copyText}>{copied ? 'Copied' : 'Copy text'}</button>
              {deleteOnRead && (
                <p className="notice">This text will not be shown again. Copy it now.</p>
              )}
            </section>
          )}
        </>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  )
}
