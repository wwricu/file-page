const MAGIC = 'WWRE1:'
const IV_BYTES = 12
const MAGIC_BYTES = new TextEncoder().encode(MAGIC)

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

export async function encryptBytes(key: string, data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await importKey(key), data))
  const out = new Uint8Array(MAGIC_BYTES.length + IV_BYTES + cipher.length)
  out.set(MAGIC_BYTES, 0)
  out.set(iv, MAGIC_BYTES.length)
  out.set(cipher, MAGIC_BYTES.length + IV_BYTES)
  return out
}

export function isEncrypted(data: Uint8Array): boolean {
  return data.length > MAGIC_BYTES.length && MAGIC_BYTES.every((byte, i) => data[i] === byte)
}

export async function decryptBytes(key: string, data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  if (!isEncrypted(data)) throw new Error('Payload is not encrypted')
  const iv = data.slice(MAGIC_BYTES.length, MAGIC_BYTES.length + IV_BYTES)
  const cipher = data.slice(MAGIC_BYTES.length + IV_BYTES)
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await importKey(key), cipher))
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

export function isEncryptedText(content: string): boolean {
  return content.startsWith(MAGIC)
}

export async function decryptText(key: string, content: string): Promise<string> {
  if (!isEncryptedText(content)) throw new Error('Payload is not encrypted')
  const raw = fromB64Url(content.slice(MAGIC.length))
  const iv = raw.slice(0, IV_BYTES)
  const cipher = raw.slice(IV_BYTES)
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await importKey(key), cipher))
}
