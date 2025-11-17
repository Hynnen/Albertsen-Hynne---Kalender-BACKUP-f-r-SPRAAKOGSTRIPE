import { randomBytes, createCipheriv, createDecipheriv } from 'crypto'

const keyB64 = process.env.ENCRYPTION_KEY_BASE64
if (!keyB64) throw new Error('Missing ENCRYPTION_KEY_BASE64')
const key = Buffer.from(keyB64, 'base64')
if (key.length !== 32) throw new Error('ENCRYPTION_KEY_BASE64 must decode to 32 bytes')

export function encrypt(text: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const enc = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return Buffer.concat([iv, tag, enc]).toString('base64')
}

export function decrypt(b64: string) {
  const buf = Buffer.from(b64, 'base64')
  const iv = buf.subarray(0,12)
  const tag = buf.subarray(12,28)
  const enc = buf.subarray(28)
  const decipher = createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(tag)
  const dec = Buffer.concat([decipher.update(enc), decipher.final()])
  return dec.toString('utf8')
}
