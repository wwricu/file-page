'use client'

import { useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'

export default function CreatedShareLink({
  baseUrl,
  withPassword,
}: {
  baseUrl: string
  withPassword: boolean
}) {
  const [shareUrl, setShareUrl] = useState(baseUrl)
  const [encrypted, setEncrypted] = useState(false)
  const [ready, setReady] = useState(false)
  const [copied, setCopied] = useState(false)
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const hash = window.location.hash
    setShareUrl(`${baseUrl}${hash}`)
    setEncrypted(hash.length > 1)
    setReady(true)
    return () => {
      if (copyTimer.current !== null) clearTimeout(copyTimer.current)
    }
  }, [baseUrl])

  async function copyUrl() {
    await navigator.clipboard.writeText(shareUrl)
    setCopied(true)
    if (copyTimer.current !== null) clearTimeout(copyTimer.current)
    copyTimer.current = setTimeout(() => setCopied(false), 2000)
  }

  return (
    <>
      <div className="link-row">
        <input type="text" readOnly value={shareUrl} onFocus={(e) => e.target.select()} />
        <button type="button" onClick={copyUrl} disabled={!ready}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <div className="qr" data-ready={ready}>
        <QRCodeSVG value={shareUrl} size={160} />
      </div>
      {encrypted && (
        <p className="notice">The link carries the decryption key — share the whole link or it cannot be read.</p>
      )}
      {withPassword && <p className="notice">The access password is not part of the link.</p>}
    </>
  )
}
