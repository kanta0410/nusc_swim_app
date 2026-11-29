import { createHmac, timingSafeEqual } from 'node:crypto'

export const SESSION_COOKIE = 'auth_token'
export const LEGACY_SESSION_COOKIE = 'nusc_session'
export const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000
const PLACEHOLDER_SECRET = 'replace-with-a-long-random-string'

export function getSessionSecret(): string | null {
  const secret = process.env.SESSION_SECRET?.trim()
  if (!secret || secret.length < 32) return null
  if (secret === PLACEHOLDER_SECRET) return null
  return secret
}

export type SessionCookieOptions = {
  httpOnly: true
  secure: boolean
  sameSite: 'lax'
  path: '/'
  maxAge: number
}

export function sessionCookieOptions(nodeEnv: string | undefined = process.env.NODE_ENV): SessionCookieOptions {
  return {
    httpOnly: true,
    secure: nodeEnv === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_MS / 1000,
  }
}

export function signSessionToken(userId: string, now = Date.now()): string {
  const secret = getSessionSecret()
  if (!secret) {
    throw new Error('SESSION_SECRET is not configured')
  }
  const payload = Buffer.from(JSON.stringify({ sub: userId, exp: now + SESSION_MAX_AGE_MS }), 'utf8').toString('base64url')
  const sig = createHmac('sha256', secret).update(payload).digest('base64url')
  return `${payload}.${sig}`
}

export function verifySessionToken(token: string, now = Date.now()): { sub: string } | null {
  const secret = getSessionSecret()
  if (!secret) return null
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [payload, sig] = parts
  if (!payload || !sig) return null
  const expected = createHmac('sha256', secret).update(payload).digest('base64url')
  const actualBuf = Buffer.from(sig)
  const expectedBuf = Buffer.from(expected)
  if (actualBuf.length !== expectedBuf.length || !timingSafeEqual(actualBuf, expectedBuf)) return null
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { sub?: unknown; exp?: unknown }
    if (typeof data.sub !== 'string' || data.sub.length === 0) return null
    if (typeof data.exp !== 'number' || data.exp < now) return null
    return { sub: data.sub }
  } catch {
    return null
  }
}
