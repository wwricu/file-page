'use client'

import { useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { formatSize } from '@/format'

const FILE_EXPIRE_SECONDS = 604800
const TEXT_EXPIRE_SECONDS = 86400

export default function UploadForm() {
  const [error, setError] = useState('')
  const [kind, setKind] = useState<'file' | 'text'>('file')
  const [file, setFile] = useState<File | null>(null)
  const [text, setText] = useState('')
  const [expireSeconds, setExpireSeconds] = useState(FILE_EXPIRE_SECONDS)
  const [maxReads, setMaxReads] = useState('')
  const [password, setPassword] = useState('')
  const [progress, setProgress] = useState<number | null>(null)
  const [shareUrl, setShareUrl] = useState('')
  const [copied, setCopied] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const passwordInvalid = password !== '' && !/^[\x21-\x7e]{1,64}$/.test(password)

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
    return res.json()
  }

  function changeKind(next: 'file' | 'text') {
    setKind(next)
    setExpireSeconds(next === 'file' ? FILE_EXPIRE_SECONDS : TEXT_EXPIRE_SECONDS)
  }

  async function submit() {
    if (progress !== null) return
    setError('')
    const options = {
      expire_seconds: expireSeconds,
      max_reads: maxReads ? Number(maxReads) : undefined,
      password: password || undefined,
    }
    if (kind === 'text') {
      if (!text) return
      try {
        const data = await postJSON('/api/share/text', { content: text, ...options })
        if (data) setShareUrl(`${location.origin}/s/${data.key}`)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Request failed')
      }
      return
    }
    if (!file) return
    setProgress(0)
    try {
      const data = await postJSON('/api/share/upload', { filename: file.name, size: file.size, ...options })
      if (data) {
        await putFile(data.put_url, file)
        setShareUrl(`${location.origin}/s/${data.key}`)
      }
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

  if (shareUrl) {
    return (
      <main>
        <div className="card">
          <h1>{kind === 'text' ? 'Link created' : 'Upload complete'}</h1>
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
        <label className="field">
          Type
          <select value={kind} onChange={(e) => changeKind(e.target.value as 'file' | 'text')}>
            <option value="file">File</option>
            <option value="text">Text</option>
          </select>
        </label>
        {kind === 'file' ? (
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
        ) : (
          <label className="field">
            Text
            <textarea
              rows={8}
              maxLength={20000}
              placeholder="Paste text to share"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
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
          Max reads
          <input
            type="number"
            min={1}
            max={100}
            placeholder="Unlimited"
            value={maxReads}
            onChange={(e) => setMaxReads(e.target.value)}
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
        <button
          className="primary"
          onClick={submit}
          disabled={progress !== null || (kind === 'file' ? !file : !text)}
        >
          {progress !== null ? `Uploading ${progress}%` : kind === 'file' ? 'Upload' : 'Create link'}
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
