import { timingSafeEqual } from 'node:crypto'

const MIN_PASSWORD_LENGTH = 8

export function normalizeName(name: string): string {
  return name.replace(/\s+/g, '')
}

export function safeEqualString(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  if (left.length !== right.length) return false
  return timingSafeEqual(left, right)
}

export function toPublicStudent<T extends { id: string; name: string; role: string; isNewStudent?: boolean }>(row: T): {
  id: string
  name: string
  role: T['role']
  isNewStudent: boolean
} {
  return {
    id: row.id,
    name: row.name,
    role: row.role,
    isNewStudent: !!row.isNewStudent,
  }
}

export function newStudentRecord(name: string, passwordHash: string, isNewStudent: boolean) {
  return {
    name,
    passwordHash,
    role: 'student' as const,
    isNewStudent,
  }
}

export function isAdmin(session: { role: string } | null | undefined): boolean {
  return session?.role === 'admin'
}

export function visibleAbsences<T extends { student_id: string }>(session: { id: string; role: string }, absences: T[]): T[] {
  if (isAdmin(session)) return absences
  return absences.filter((absence) => absence.student_id === session.id)
}

export function canDeleteAbsence(session: { id: string; role: string }, absence: { student_id: string }): boolean {
  return isAdmin(session) || session.id === absence.student_id
}

export function canListActivityAbsences(session: { role: string }): boolean {
  return isAdmin(session)
}

export function shouldBootstrapAdmin(input: {
  normalizedName: string
  password: string
  adminName: string | undefined
  adminPassword: string | undefined
  adminExists: boolean
}): boolean {
  if (input.adminExists) return false
  if (!input.adminName || !input.adminPassword) return false
  if (input.adminPassword.length < MIN_PASSWORD_LENGTH) return false
  if (input.password.length < MIN_PASSWORD_LENGTH) return false
  if (input.normalizedName !== normalizeName(input.adminName)) return false
  return safeEqualString(input.password, input.adminPassword)
}

export function shouldReplaceLegacyPassword(input: {
  normalizedName: string
  password: string
  storedIsHash: boolean
  role: string
  adminName: string | undefined
  adminPassword: string | undefined
}): boolean {
  if (input.storedIsHash) return false
  if (input.role !== 'admin') return false
  if (!input.adminName || !input.adminPassword) return false
  if (input.adminPassword.length < MIN_PASSWORD_LENGTH) return false
  if (input.password.length < MIN_PASSWORD_LENGTH) return false
  if (input.normalizedName !== normalizeName(input.adminName)) return false
  return safeEqualString(input.password, input.adminPassword)
}
