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
  const [fileReads, setFileReads] = useState('')
  const [burnText, setBurnText] = useState(false)
  const [password, setPassword] = useState('')
  const [e2ee, setE2ee] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const [shareUrl, setShareUrl] = useState('')
  const [copied, setCopied] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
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

  async function submit() {
    if (progress !== null) return
    if (!file && !text) return
    setError('')
    if (e2ee && file && file.size > E2EE_FILE_LIMIT) {
      setError('E2EE files are limited to 100 MB')
      return
    }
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
        expire_seconds: expireSeconds,
        file_reads: file && fileReads ? Number(fileReads) : undefined,
        text_reads: text && burnText ? 1 : undefined,
        password: password || undefined,
      })
      if (data) {
        if (data.put_url) await putFile(data.put_url, payload!)
        setShareUrl(`${location.origin}/s/${data.key}${key ? `#${key}` : ''}`)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed')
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
            <input type="checkbox" checked={burnText} onChange={(e) => setBurnText(e.target.checked)} />
            Burn the text after one read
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
        {file !== null && (
          <label className="field">
            File reads
            <input
              type="number"
              min={1}
              max={100}
              placeholder="Unlimited"
              value={fileReads}
              onChange={(e) => setFileReads(e.target.value)}
            />
          </label>
        )}
        <label className="field">
          Access password
          <input
            type="password"
            placeholder="Leave empty for no password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <label className="check">
          <input type="checkbox" checked={e2ee} onChange={(e) => setE2ee(e.target.checked)} />
          Encrypt in the browser (E2EE)
        </label>
        {e2ee && <p className="notice">The server only stores ciphertext; the key goes into the link after #.</p>}
        {passwordInvalid && <p className="error">Password must be 1-64 ASCII letters, digits or symbols</p>}
        <button
          className="primary"
          onClick={submit}
          disabled={progress !== null || (!file && !text)}
        >
          {progress !== null ? `Uploading ${progress}%` : file ? 'Upload' : 'Create link'}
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
