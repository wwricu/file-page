'use client'

import { useRef, useState } from 'react'
import { formatSize } from '@/format'
import { encryptedFileSize, encryptFile, encryptText, randomKey } from '@/crypto'

const MAX_FILE_SIZE = 5 * 1024 * 1024 * 1024

export default function UploadForm() {
  const [error, setError] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [text, setText] = useState('')
  const [expireValue, setExpireValue] = useState('1')
  const [expireUnit, setExpireUnit] = useState<number | 'never'>(3600)
  const [password, setPassword] = useState('')
  const [deleteOnRead, setDeleteOnRead] = useState(false)
  const [e2ee, setE2ee] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const expireSeconds = expireUnit === 'never' ? null : Number(expireValue) * expireUnit
  const expireInvalid = expireUnit !== 'never' && (!/^[1-9]\d*$/.test(expireValue) || Number(expireValue) * expireUnit > 30 * 86400)
  const passwordInvalid = password !== '' && !/^[\x21-\x7e]{1,64}$/.test(password)

  function putFile(url: string, body: Blob): Promise<void> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('PUT', url)
      xhr.setRequestHeader('Content-Type', 'application/octet-stream')
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) setProgress(Math.round((e.loaded / e.total) * 100))
      }
      xhr.onload = () => (xhr.status === 200 ? resolve() : reject(new Error(`Upload failed (${xhr.status})`)))
      xhr.onerror = () => reject(new Error('Network error. Please try again.'))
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
    if (expireInvalid || passwordInvalid) return
    setError('')
    if (file && (e2ee ? encryptedFileSize(file.size) : file.size) > MAX_FILE_SIZE) {
      setError('Files can be up to 5 GB')
      return
    }
    setBusy(true)
    try {
      let content: string | undefined = text || undefined
      let payload: Blob | null = file
      let key = ''
      if (e2ee) {
        key = randomKey()
        if (text) content = await encryptText(key, text)
        if (file) payload = await encryptFile(key, file)
      }
      const data = await postJSON('/api/share/create', {
        ...(file ? { filename: file.name, size: payload!.size } : {}),
        ...(content ? { content } : {}),
        ...(text ? { delete_on_read: deleteOnRead } : {}),
        ...(e2ee ? { encrypted: true } : {}),
        expire_seconds: expireSeconds,
        password: password || undefined,
      })
      if (data) {
        if (data.put_url) {
          setProgress(0)
          await putFile(data.put_url, payload!)
        }
        location.assign(`/created/${encodeURIComponent(data.key)}${key ? `#${key}` : ''}`)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  return (
    <main>
      <div className="card upload-card">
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
            'Drop a file or click to browse'
          )}
          <input
            ref={inputRef}
            type="file"
            hidden
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </div>
        <label className="field">
          <textarea
            rows={6}
            maxLength={20000}
            placeholder="Type or paste text (optional)"
            aria-label="Text to share"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        {text !== '' && (
          <label className="check">
            <input type="checkbox" checked={deleteOnRead} onChange={(e) => setDeleteOnRead(e.target.checked)} />
            Delete text once read
          </label>
        )}
        <div className="field">
          Expires in
          <div className="expire-row">
            {expireUnit !== 'never' && (
              <input
                type="number"
                min={1}
                step={1}
                value={expireValue}
                onChange={(e) => setExpireValue(e.target.value)}
              />
            )}
            <div className="unit-toggle" role="group" aria-label="Expiry unit">
              <button
                type="button"
                className={expireUnit === 3600 ? 'active' : ''}
                onClick={() => setExpireUnit(3600)}
              >
                hours
              </button>
              <button
                type="button"
                className={expireUnit === 86400 ? 'active' : ''}
                onClick={() => setExpireUnit(86400)}
              >
                days
              </button>
              <button
                type="button"
                className={expireUnit === 'never' ? 'active' : ''}
                onClick={() => setExpireUnit('never')}
              >
                never
              </button>
            </div>
          </div>
        </div>
        {expireInvalid && <p className="error">Enter a whole number (max 30 days)</p>}
        <label className="field">
          <input
            type="password"
            maxLength={64}
            placeholder="Password (optional)"
            aria-label="Password"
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
            aria-label="Encrypted in your browser. The server can't read it."
            data-tip="Encrypted in your browser. The server can't read it."
          >?</span>
        </div>
        {passwordInvalid && <p className="error">Password must be 1-64 characters with no spaces</p>}
        <button
          className="primary"
          onClick={submit}
          disabled={busy || expireInvalid || passwordInvalid || (!file && !text)}
        >
          {progress !== null ? `Uploading ${progress}%` : busy ? 'Sharing...' : 'Share'}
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
