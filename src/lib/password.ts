import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

export const MIN_PASSWORD_LENGTH = 8
const KEY_LEN = 64

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(password, salt, KEY_LEN)
  return `scrypt$${salt}$${derived.toString('hex')}`
}

export function isPasswordHash(stored: string): boolean {
  const parts = stored.split('$')
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false
  const [, salt, hash] = parts
  return /^[0-9a-f]+$/i.test(salt) && salt.length >= 16 && /^[0-9a-f]+$/i.test(hash) && hash.length === KEY_LEN * 2
}

export function verifyPassword(password: string, stored: string): boolean {
  if (!isPasswordHash(stored)) return false
  const [, salt, hash] = stored.split('$')
  const derived = scryptSync(password, salt, KEY_LEN)
  const actual = Buffer.from(hash, 'hex')
  if (actual.length !== derived.length) return false
  return timingSafeEqual(actual, derived)
}

let dummyHash: string | null = null

export function dummyPasswordHash(): string {
  if (!dummyHash) dummyHash = hashPassword(randomBytes(32).toString('hex'))
  return dummyHash
}
