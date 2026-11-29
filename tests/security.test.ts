import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  canDeleteAbsence,
  canListActivityAbsences,
  isAdmin,
  newStudentRecord,
  normalizeName,
  shouldBootstrapAdmin,
  shouldReplaceLegacyPassword,
  toPublicStudent,
  visibleAbsences,
} from '../src/lib/access.ts'
import { hashPassword, isPasswordHash, MIN_PASSWORD_LENGTH, verifyPassword } from '../src/lib/password.ts'
import { getSessionSecret, sessionCookieOptions, signSessionToken, verifySessionToken } from '../src/lib/session.ts'

const SECRET = 'test-session-secret-that-is-long-enough'
const NOW = 1_700_000_000_000

test('password hash verifies only the same password', () => {
  const hash = hashPassword('correct-horse')
  assert.equal(isPasswordHash(hash), true)
  assert.equal(verifyPassword('correct-horse', hash), true)
  assert.equal(verifyPassword('other-phrase', hash), false)
  assert.equal(verifyPassword('correct-horse', 'plaintext'), false)
  assert.equal(hash.includes('correct-horse'), false)
  assert.equal(MIN_PASSWORD_LENGTH, 8)
})

test('session cookie is httpOnly, signed, and has no role', () => {
  process.env.SESSION_SECRET = SECRET
  const token = signSessionToken('user-1', NOW)
  const payload = JSON.parse(Buffer.from(token.split('.')[0], 'base64url').toString('utf8'))
  assert.equal(payload.sub, 'user-1')
  assert.equal('role' in payload, false)
  assert.equal('name' in payload, false)
  assert.deepEqual(verifySessionToken(token, NOW), { sub: 'user-1' })
  assert.equal(verifySessionToken(token, NOW + 8 * 24 * 60 * 60 * 1000), null)
  assert.equal(verifySessionToken(`${token}x`, NOW), null)
  assert.equal(verifySessionToken(JSON.stringify({ id: 'user-1', role: 'admin' }), NOW), null)
  assert.equal(verifySessionToken('user-1', NOW), null)

  process.env.SESSION_SECRET = 'another-session-secret-value-here'
  assert.equal(verifySessionToken(token, NOW), null)

  const options = sessionCookieOptions('production')
  assert.equal(options.httpOnly, true)
  assert.equal(options.secure, true)
  assert.equal(options.sameSite, 'lax')
  assert.equal(sessionCookieOptions('development').secure, false)
})

test('placeholder or short session secret is rejected', () => {
  process.env.SESSION_SECRET = 'replace-with-a-long-random-string'
  assert.equal(getSessionSecret(), null)
  assert.throws(() => signSessionToken('user-1', NOW))
  process.env.SESSION_SECRET = 'too-short'
  assert.equal(getSessionSecret(), null)
})

test('public student objects omit password fields', () => {
  const student = toPublicStudent({
    id: '1',
    name: '花子',
    role: 'student',
    isNewStudent: false,
    password: 'stored-value',
    passwordHash: 'stored-hash',
  })
  assert.equal('password' in student, false)
  assert.equal('passwordHash' in student, false)
  assert.deepEqual(student, { id: '1', name: '花子', role: 'student', isNewStudent: false })
})

test('new students are always role student', () => {
  const row = newStudentRecord('花子', 'scrypt$salt$hash', true)
  assert.equal(row.role, 'student')
  assert.equal(row.passwordHash, 'scrypt$salt$hash')
})

test('activities and deletions follow the caller role', () => {
  const absences = [
    { student_id: 'a', reason: 'private-a' },
    { student_id: 'b', reason: 'private-b' },
  ]
  assert.deepEqual(visibleAbsences({ id: 'a', role: 'student' }, absences), [absences[0]])
  assert.equal(visibleAbsences({ id: 'a', role: 'admin' }, absences).length, 2)
  assert.equal(canDeleteAbsence({ id: 'a', role: 'student' }, { student_id: 'b' }), false)
  assert.equal(canDeleteAbsence({ id: 'a', role: 'student' }, { student_id: 'a' }), true)
  assert.equal(canDeleteAbsence({ id: 'a', role: 'admin' }, { student_id: 'b' }), true)
  assert.equal(canListActivityAbsences({ role: 'student' }), false)
  assert.equal(canListActivityAbsences({ role: 'admin' }), true)
  assert.equal(isAdmin({ role: 'student' }), false)
  assert.equal(isAdmin({ role: 'admin' }), true)
  assert.equal(isAdmin(null), false)
})

test('admin bootstrap ignores client role and a short shared password', () => {
  const base = {
    normalizedName: normalizeName('管理 者'),
    password: 'long-enough-password',
    adminName: '管理者',
    adminPassword: 'long-enough-password',
    adminExists: false,
  }
  assert.equal(shouldBootstrapAdmin(base), true)
  assert.equal(shouldBootstrapAdmin({ ...base, adminExists: true }), false)
  assert.equal(shouldBootstrapAdmin({ ...base, adminPassword: undefined }), false)
  assert.equal(shouldBootstrapAdmin({ ...base, password: 'short' }), false)
  assert.equal(shouldReplaceLegacyPassword({
    normalizedName: '管理者',
    password: 'long-enough-password',
    storedIsHash: false,
    role: 'admin',
    adminName: '管理者',
    adminPassword: 'long-enough-password',
  }), true)
  assert.equal(shouldReplaceLegacyPassword({
    normalizedName: '生徒',
    password: 'long-enough-password',
    storedIsHash: false,
    role: 'student',
    adminName: '管理者',
    adminPassword: 'long-enough-password',
  }), false)
  assert.equal(shouldReplaceLegacyPassword({
    normalizedName: '管理者',
    password: 'long-enough-password',
    storedIsHash: true,
    role: 'admin',
    adminName: '管理者',
    adminPassword: 'long-enough-password',
  }), false)
})
