'use client'

import { useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { formatSize } from '@/lib/format'

export default function Home() {
  const [error, setError] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [expireDays, setExpireDays] = useState(7)
  const [maxDownloads, setMaxDownloads] = useState('')
  const [progress, setProgress] = useState<number | null>(null)
  const [shareUrl, setShareUrl] = useState('')
  const [copied, setCopied] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  function putFile(url: string, body: File): Promise<void> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('PUT', url)
      xhr.setRequestHeader('Content-Type', 'application/octet-stream')
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) setProgress(Math.round((e.loaded / e.total) * 100))
      }
      xhr.onload = () => (xhr.status === 200 ? resolve() : reject(new Error(`上传失败（${xhr.status}）`)))
      xhr.onerror = () => reject(new Error('网络中断，请重新上传'))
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
          expire_days: expireDays,
          max_downloads: maxDownloads ? Number(maxDownloads) : undefined,
        }),
      })
      if (res.status === 401 || res.status === 403) {
        setError('请先登录管理后台')
        return
      }
      if (!res.ok) {
        const detail = await res.json().then((d) => d.detail, () => null)
        throw new Error(typeof detail === 'string' ? detail : `请求失败（${res.status}）`)
      }
      const { key, put_url } = await res.json()
      await putFile(put_url, file)
      setShareUrl(`${location.origin}/f/${key}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : '上传失败')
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
          <h1>上传成功</h1>
          <p className="sub">链接和二维码在有效期内可下载</p>
          <div className="link-row">
            <input type="text" readOnly value={shareUrl} onFocus={(e) => e.target.select()} />
            <button onClick={copyUrl}>{copied ? '已复制' : '复制'}</button>
          </div>
          <div className="qr">
            <QRCodeSVG value={shareUrl} size={160} />
          </div>
          <button
            className="ghost"
            onClick={() => {
              setFile(null)
              setShareUrl('')
            }}
          >
            再传一个
          </button>
        </div>
      </main>
    )
  }

  return (
    <main>
      <div className="card">
        <h1>File Drop</h1>
        <p className="sub">文件仅在有效期内可下载，大文件上传期间请勿关闭页面</p>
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
            '点击选择或拖入文件'
          )}
          <input
            ref={inputRef}
            type="file"
            hidden
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </div>
        <label className="field">
          有效期
          <select value={expireDays} onChange={(e) => setExpireDays(Number(e.target.value))}>
            <option value={1}>1 天</option>
            <option value={7}>7 天</option>
            <option value={30}>30 天</option>
          </select>
        </label>
        <label className="field">
          最大下载次数（留空不限）
          <input
            type="number"
            min={1}
            placeholder="不限"
            value={maxDownloads}
            onChange={(e) => setMaxDownloads(e.target.value)}
          />
        </label>
        <button className="primary" onClick={upload} disabled={!file || progress !== null}>
          {progress === null ? '上传' : `上传中 ${progress}%`}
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
