const MAGIC = 'WWRE1:'
const FILE_MAGIC = new TextEncoder().encode('WWRE2:')
const FILE_HEADER_BYTES = FILE_MAGIC.length + 4 + 8
const CHUNK_BYTES = 16 * 1024 * 1024
const IV_BYTES = 12
const TAG_BYTES = 16
const RECORD_OVERHEAD = IV_BYTES + TAG_BYTES

function toB64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromB64Url(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export function randomKey(): string {
  return toB64Url(crypto.getRandomValues(new Uint8Array(32)))
}

async function importKey(key: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', fromB64Url(key), 'AES-GCM', false, ['encrypt', 'decrypt'])
}

function chunkAad(index: number): Uint8Array<ArrayBuffer> {
  const aad = new Uint8Array(4)
  new DataView(aad.buffer).setUint32(0, index)
  return aad
}

export function encryptedFileSize(size: number): number {
  return FILE_HEADER_BYTES + size + Math.ceil(size / CHUNK_BYTES) * RECORD_OVERHEAD
}

export async function encryptFile(key: string, file: Blob): Promise<Blob> {
  const cryptoKey = await importKey(key)
  const header = new Uint8Array(FILE_HEADER_BYTES)
  header.set(FILE_MAGIC, 0)
  const view = new DataView(header.buffer)
  view.setUint32(FILE_MAGIC.length, CHUNK_BYTES)
  view.setBigUint64(FILE_MAGIC.length + 4, BigInt(file.size))
  const parts: Blob[] = [new Blob([header])]
  for (let offset = 0, index = 0; offset < file.size; offset += CHUNK_BYTES, index++) {
    const data = new Uint8Array(await file.slice(offset, offset + CHUNK_BYTES).arrayBuffer())
    const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
    const cipher = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: chunkAad(index) },
      cryptoKey,
      data
    )
    parts.push(new Blob([iv, cipher]))
  }
  return new Blob(parts)
}

export async function decryptFile(key: string, res: Response): Promise<Blob> {
  if (res.body === null) throw new Error('Empty response body')
  const reader = res.body.getReader()
  let buffer = new Uint8Array(0)
  async function readExact(length: number): Promise<Uint8Array<ArrayBuffer>> {
    while (buffer.length < length) {
      const { done, value } = await reader.read()
      if (done || value === undefined) throw new Error('Unexpected end of file')
      if (buffer.length === 0) {
        buffer = value
      } else {
        const merged = new Uint8Array(buffer.length + value.length)
        merged.set(buffer)
        merged.set(value, buffer.length)
        buffer = merged
      }
    }
    const out = buffer.slice(0, length) as Uint8Array<ArrayBuffer>
    buffer = buffer.slice(length)
    return out
  }
  try {
    const header = await readExact(FILE_HEADER_BYTES)
    if (!FILE_MAGIC.every((byte, i) => header[i] === byte)) throw new Error('Payload is not encrypted')
    const view = new DataView(header.buffer, header.byteOffset, header.byteLength)
    const chunkSize = view.getUint32(FILE_MAGIC.length)
    if (chunkSize === 0) throw new Error('Invalid chunk size')
    const totalSize = Number(view.getBigUint64(FILE_MAGIC.length + 4))
    if (!Number.isSafeInteger(totalSize) || totalSize < 0) throw new Error('Invalid file size')
    const cryptoKey = await importKey(key)
    const parts: Blob[] = []
    let remaining = totalSize
    for (let index = 0; remaining > 0; index++) {
      const plainLength = Math.min(chunkSize, remaining)
      const record = await readExact(IV_BYTES + plainLength + TAG_BYTES)
      const iv = record.slice(0, IV_BYTES)
      const cipher = record.slice(IV_BYTES)
      const plain = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv, additionalData: chunkAad(index) },
        cryptoKey,
        cipher
      )
      parts.push(new Blob([plain]))
      remaining -= plainLength
    }
    return new Blob(parts)
  } finally {
    await reader.cancel().catch(() => undefined)
  }
}

export async function encryptText(key: string, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const cipher = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv }, await importKey(key), new TextEncoder().encode(text)))
  const out = new Uint8Array(IV_BYTES + cipher.length)
  out.set(iv, 0)
  out.set(cipher, IV_BYTES)
  return MAGIC + toB64Url(out)
}

function isEncryptedText(content: string): boolean {
  return content.startsWith(MAGIC)
}

export async function decryptText(key: string, content: string): Promise<string> {
  if (!isEncryptedText(content)) throw new Error('Payload is not encrypted')
  const raw = fromB64Url(content.slice(MAGIC.length))
  const iv = raw.slice(0, IV_BYTES)
  const cipher = raw.slice(IV_BYTES)
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await importKey(key), cipher))
}
