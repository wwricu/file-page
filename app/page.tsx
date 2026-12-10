'use client'

import { useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { formatSize } from '@/format'

export default function Home() {
  const [authed, setAuthed] = useState<boolean | null>(null)
  const [error, setError] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [expireSeconds, setExpireSeconds] = useState(604800)
  const [maxDownloads, setMaxDownloads] = useState('')
  const [password, setPassword] = useState('')
  const [progress, setProgress] = useState<number | null>(null)
  const [shareUrl, setShareUrl] = useState('')
  const [copied, setCopied] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const passwordInvalid = password !== '' && !/^[\x21-\x7e]{1,64}$/.test(password)

  useEffect(() => {
    fetch('/api/file/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      cache: 'no-store',
    })
      .then((res) => setAuthed(res.status !== 401 && res.status !== 403))
      .catch(() => setAuthed(false))
  }, [])

  function putFile(url: string, body: File): Promise<void> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('PUT', url)
      xhr.setRequestHeader('Content-Type', 'application/octet-stream')
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) setProgress(Math.round((e.loaded / e.total) * 100))
      }
      xhr.onload = () => (xhr.status === 200 ? resolve() : reject(new Error(`Upload failed (${xhr.status})`)))
      xhr.onerror = () => reject(new Error('Network error, please retry'))
      xhr.send(body)
    })
  }

  async function upload() {
    if (!file || progress !== null) return
    setError('')
    setProgress(0)
    try {
      const res = await fetch('/api/file/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: file.name,
          size: file.size,
          expire_seconds: expireSeconds,
          max_downloads: maxDownloads ? Number(maxDownloads) : undefined,
          password: password || undefined,
        }),
      })
      if (res.status === 401 || res.status === 403) {
        setAuthed(false)
        return
      }
      if (!res.ok) {
        const detail = await res.json().then((d) => d.detail, () => null)
        const message = typeof detail === 'string' ? detail : detail?.[0]?.msg
        throw new Error(message ?? `Request failed (${res.status})`)
      }
      const { key, put_url } = await res.json()
      await putFile(put_url, file)
      setShareUrl(`${location.origin}/f/${key}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed')
    } finally {
      setProgress(null)
    }
  }

  async function copyUrl() {
    await navigator.clipboard.writeText(shareUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (authed !== true) {
    return (
      <main>
        <div className="card">
          <h1>File Drop</h1>
          {authed === false && (
            <a className="download signin" href="https://admin.wwr.icu/login">
              Sign in to upload
            </a>
          )}
        </div>
      </main>
    )
  }

  if (shareUrl) {
    return (
      <main>
        <div className="card">
          <h1>Upload complete</h1>
          <div className="link-row">
            <input type="text" readOnly value={shareUrl} onFocus={(e) => e.target.select()} />
            <button onClick={copyUrl}>{copied ? 'Copied' : 'Copy'}</button>
          </div>
          <div className="qr">
            <QRCodeSVG value={shareUrl} size={160} />
          </div>
        </div>
      </main>
    )
  }

  return (
    <main>
      <div className="card">
        <h1>File Drop</h1>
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
            'Click to choose or drop a file'
          )}
          <input
            ref={inputRef}
            type="file"
            hidden
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </div>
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
          Max downloads
          <input
            type="number"
            min={1}
            placeholder="Unlimited"
            value={maxDownloads}
            onChange={(e) => setMaxDownloads(e.target.value)}
          />
        </label>
        <label className="field">
          Password
          <input
            type="password"
            placeholder="Leave empty for no password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {passwordInvalid && <p className="error">Password must be 1-64 ASCII letters, digits or symbols</p>}
        <button className="primary" onClick={upload} disabled={!file || progress !== null}>
          {progress === null ? 'Upload' : `Uploading ${progress}%`}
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
