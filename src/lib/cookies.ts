import { cookies } from 'next/headers'
import { LEGACY_SESSION_COOKIE, SESSION_COOKIE, sessionCookieOptions, signSessionToken, verifySessionToken } from './session'

export function readSessionUserId(): string | null {
  const token = cookies().get(SESSION_COOKIE)?.value
  if (!token) return null
  return verifySessionToken(token)?.sub ?? null
}

export function writeSessionCookie(userId: string) {
  cookies().set(SESSION_COOKIE, signSessionToken(userId), sessionCookieOptions())
}

export function clearSessionCookies() {
  const expired = { ...sessionCookieOptions(), maxAge: 0 }
  cookies().set(SESSION_COOKIE, '', expired)
  cookies().set(LEGACY_SESSION_COOKIE, '', expired)
}
