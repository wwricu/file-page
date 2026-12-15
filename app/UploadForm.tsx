'use client'

import { useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { formatSize } from '@/format'
import { encryptBytes, encryptText, randomKey } from '@/crypto'

const E2EE_FILE_LIMIT = 100 * 1024 * 1024

export default function UploadForm() {
  const [error, setError] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [text, setText] = useState('')
  const [expireSeconds, setExpireSeconds] = useState(604800)
  const [password, setPassword] = useState('')
  const [burn, setBurn] = useState(true)
  const [e2ee, setE2ee] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [shareUrl, setShareUrl] = useState('')
  const [copied, setCopied] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const passwordInvalid = password !== '' && !/^[\x21-\x7e]{1,64}$/.test(password)

  function putPart(url: string, body: Blob, onProgress: (loaded: number) => void): Promise<string> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('PUT', url)
      xhr.setRequestHeader('Content-Type', 'application/octet-stream')
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(e.loaded)
      }
      xhr.onload = () => {
        const etag = xhr.getResponseHeader('ETag')
        if (xhr.status === 200 && etag !== null) resolve(etag)
        else reject(new Error(xhr.status === 200 ? 'Missing ETag from storage' : `Upload failed (${xhr.status})`))
      }
      xhr.onerror = () => reject(new Error('Network error, please retry'))
      xhr.send(body)
    })
  }

  async function postJSON(url: string, body: unknown) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (res.status === 401 || res.status === 403) {
      location.reload()
      return null
    }
    if (!res.ok) {
      const detail = await res.json().then((d) => d.detail, () => null)
      const message = typeof detail === 'string' ? detail : detail?.[0]?.msg
      throw new Error(message ?? `Request failed (${res.status})`)
    }
    if (res.status === 204) return null
    return res.json()
  }

  async function submit() {
    if (busy) return
    if (!file && !text) return
    if (passwordInvalid) return
    setError('')
    if (e2ee && file && file.size > E2EE_FILE_LIMIT) {
      setError('End-to-end encrypted files are limited to 100 MB')
      return
    }
    setBusy(true)
    if (file) setProgress(0)
    try {
      let content: string | undefined = text || undefined
      let payload: Blob | null = file
      let key = ''
      if (e2ee) {
        key = randomKey()
        if (text) content = await encryptText(key, text)
        if (file) payload = new Blob([await encryptBytes(key, new Uint8Array(await file.arrayBuffer()))])
      }
      const data = await postJSON('/api/share/create', {
        ...(file ? { filename: file.name, size: payload!.size } : {}),
        ...(content ? { content } : {}),
        ...(text ? { burn } : {}),
        ...(e2ee ? { encrypted: true } : {}),
        expire_seconds: expireSeconds,
        password: password || undefined,
      })
      if (data) {
        if (payload) {
          const body = payload
          const etags: string[] = []
          for (let i = 0; i < data.part_urls.length; i++) {
            const start = i * data.part_size
            const etag = await putPart(data.part_urls[i], body.slice(start, start + data.part_size), (loaded) => {
              setProgress(Math.round(((start + loaded) / body.size) * 100))
            })
            etags.push(etag)
          }
          await postJSON(`/api/share/${data.key}/complete`, {
            upload_id: data.upload_id,
            etags,
          })
        }
        setShareUrl(`${location.origin}/s/${data.key}${key ? `#${key}` : ''}`)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed')
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  async function copyUrl() {
    await navigator.clipboard.writeText(shareUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (shareUrl) {
    return (
      <main>
        <div className="card">
          <h1>{file ? 'Upload complete' : 'Link created'}</h1>
          <div className="link-row">
            <input type="text" readOnly value={shareUrl} onFocus={(e) => e.target.select()} />
            <button onClick={copyUrl}>{copied ? 'Copied' : 'Copy'}</button>
          </div>
          <div className="qr">
            <QRCodeSVG value={shareUrl} size={160} />
          </div>
          {e2ee && <p className="notice">The link carries the decryption key — share the whole link or it cannot be read.</p>}
          {password && <p className="notice">The access password is not part of the link.</p>}
        </div>
      </main>
    )
  }

  return (
    <main>
      <div className="card">
        <div
          className={`dropzone${file ? ' has-file' : ''}`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            const dropped = e.dataTransfer.files?.[0]
            if (dropped) setFile(dropped)
          }}
        >
          {file ? (
            <>
              <div className="filename">{file.name}</div>
              <div>{formatSize(file.size)}</div>
            </>
          ) : (
            'Attach a file (optional)'
          )}
          <input
            ref={inputRef}
            type="file"
            hidden
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </div>
        <label className="field">
          Text
          <textarea
            rows={6}
            maxLength={20000}
            placeholder="Text to share (optional)"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        {text !== '' && (
          <label className="check">
            <input type="checkbox" checked={burn} onChange={(e) => setBurn(e.target.checked)} />
            Text can only be read once
          </label>
        )}
        <label className="field">
          Expires in
          <select value={expireSeconds} onChange={(e) => setExpireSeconds(Number(e.target.value))}>
            <option value={3600}>1 hour</option>
            <option value={43200}>12 hours</option>
            <option value={86400}>1 day</option>
            <option value={604800}>7 days</option>
            <option value={2592000}>30 days</option>
          </select>
        </label>
        <label className="field">
          Access password
          <input
            type="password"
            maxLength={64}
            placeholder="Optional"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <div className="check-row">
          <label className="check">
            <input type="checkbox" checked={e2ee} onChange={(e) => setE2ee(e.target.checked)} />
            End-to-end encryption
          </label>
          <span
            className="hint"
            tabIndex={0}
            aria-label="The server cannot view or recover end-to-end encrypted files"
            data-tip="The server cannot view or recover end-to-end encrypted files"
          >?</span>
        </div>
        {passwordInvalid && <p className="error">Password must be 1-64 ASCII letters, digits or symbols</p>}
        <button
          className="primary"
          onClick={submit}
          disabled={busy || passwordInvalid || (!file && !text)}
        >
          {progress !== null ? `Uploading ${progress}%` : busy ? 'Creating...' : file ? 'Upload' : 'Create link'}
        </button>
        {progress !== null && (
          <div className="progress-track">
            <div className="progress-bar" style={{ width: `${progress}%` }} />
          </div>
        )}
        {error && <p className="error">{error}</p>}
      </div>
    </main>
  )
}
