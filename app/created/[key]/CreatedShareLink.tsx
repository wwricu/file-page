'use client'

import { useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'

export default function CreatedShareLink({
  baseUrl,
}: {
  baseUrl: string
}) {
  const [shareUrl, setShareUrl] = useState(baseUrl)
  const [ready, setReady] = useState(false)
  const [copied, setCopied] = useState(false)
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    setShareUrl(`${baseUrl}${window.location.hash}`)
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
      <span className="share-url" title={shareUrl}>{shareUrl}</span>
      <button className="primary" type="button" onClick={copyUrl} disabled={!ready}>
        {copied ? 'Copied' : 'Copy link'}
      </button>
      <div className="qr" data-ready={ready}>
        <QRCodeSVG value={shareUrl} size={160} />
      </div>
    </>
  )
}
