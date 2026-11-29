'use server'

import prisma from '@/lib/prisma'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import {
  canDeleteAbsence,
  isAdmin,
  newStudentRecord,
  normalizeName,
  shouldBootstrapAdmin,
  shouldReplaceLegacyPassword,
  toPublicStudent,
  visibleAbsences,
} from '@/lib/access'
import { clearSessionCookies, readSessionUserId, writeSessionCookie } from '@/lib/cookies'
import { dummyPasswordHash, hashPassword, isPasswordHash, MIN_PASSWORD_LENGTH, verifyPassword } from '@/lib/password'
import { getSessionSecret } from '@/lib/session'

const GENERIC_LOGIN_ERROR = '名前またはパスワードが間違っています。'
const SERVER_CONFIG_ERROR = 'サーバーのログイン設定が未完了です。管理者に連絡してください。'

function readAdminEnv() {
  const adminName = process.env.ADMIN_NAME?.trim() || undefined
  const adminPassword = process.env.ADMIN_PASSWORD || undefined
  return { adminName, adminPassword }
}

export async function loginAction(formData: FormData) {
  const nameRaw = formData.get('name')
  const passwordRaw = formData.get('password')
  if (typeof nameRaw !== 'string' || typeof passwordRaw !== 'string') {
    return { error: GENERIC_LOGIN_ERROR }
  }
  const name = nameRaw.trim()
  const password = passwordRaw
  if (!name || !password) {
    return { error: GENERIC_LOGIN_ERROR }
  }
  if (!getSessionSecret()) {
    return { error: SERVER_CONFIG_ERROR }
  }

  const normalized = normalizeName(name)
  const students = await prisma.student.findMany({
    select: { id: true, name: true, passwordHash: true, role: true, isNewStudent: true },
  })
  const user = students.find((student) => normalizeName(student.name ?? '') === normalized)
  const { adminName, adminPassword } = readAdminEnv()
  const adminExists = students.some((student) => student.role === 'admin')

  if (!user) {
    if (shouldBootstrapAdmin({
      normalizedName: normalized,
      password,
      adminName,
      adminPassword,
      adminExists,
    })) {
      const created = await prisma.student.create({
        data: {
          name: adminName!.trim(),
          passwordHash: hashPassword(adminPassword!),
          role: 'admin',
          isNewStudent: false,
        },
        select: { id: true, role: true },
      })
      writeSessionCookie(created.id)
      return { success: true as const, role: created.role }
    }
    verifyPassword(password, dummyPasswordHash())
    return { error: GENERIC_LOGIN_ERROR }
  }

  if (shouldReplaceLegacyPassword({
    normalizedName: normalized,
    password,
    storedIsHash: isPasswordHash(user.passwordHash),
    role: user.role,
    adminName,
    adminPassword,
  })) {
    await prisma.student.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(adminPassword!) },
    })
    writeSessionCookie(user.id)
    return { success: true as const, role: user.role }
  }

  const passwordMatches = isPasswordHash(user.passwordHash) && verifyPassword(password, user.passwordHash)
  if (!passwordMatches) {
    if (!isPasswordHash(user.passwordHash)) verifyPassword(password, dummyPasswordHash())
    return { error: GENERIC_LOGIN_ERROR }
  }

  writeSessionCookie(user.id)
  return { success: true as const, role: user.role }
}

export async function logoutAction() {
  clearSessionCookies()
  redirect('/login')
}

export async function getSession() {
  const userId = readSessionUserId()
  if (!userId) return null
  const user = await prisma.student.findUnique({
    where: { id: userId },
    select: { id: true, name: true, role: true, isNewStudent: true },
  })
  if (!user) return null
  return toPublicStudent(user)
}

export async function getActivities() {
  const session = await getSession()
  if (!session) {
    throw new Error('ログインが必要です')
  }

  const activities = await prisma.activity.findMany({
    include: {
      absences: {
        include: {
          student: { select: { id: true, name: true } },
        },
      },
    },
    orderBy: { date: 'asc' },
  })

  return activities.map((activity) => ({
    id: activity.id,
    date: activity.date,
    time_slot: activity.time_slot,
    location: activity.location,
    absences: visibleAbsences(session, activity.absences).map((absence) => ({
      id: absence.id,
      student_id: absence.student_id,
      activity_id: absence.activity_id,
      type: absence.type === 'attendance' ? 'attendance' as const : 'absence' as const,
      reason: absence.reason,
      reason_detail: absence.reason_detail,
      created_at: absence.created_at,
      student: { id: absence.student.id, name: absence.student.name },
    })),
  }))
}

export async function addActivity(formData: FormData) {
  const session = await getSession()
  if (!isAdmin(session)) {
    return { error: '権限がありません' }
  }

  const dateObj = new Date(formData.get('date') as string)
  const time_slot = formData.get('time_slot') as string
  const location = formData.get('location') as string

  if (!dateObj || Number.isNaN(dateObj.getTime()) || !time_slot || !location) {
    return { error: '入力が不足しています。' }
  }

  await prisma.activity.create({
    data: {
      date: dateObj,
      time_slot,
      location,
    },
  })
  revalidatePath('/admin')
  return { success: true as const }
}

export async function registerStudent(formData: FormData) {
  const session = await getSession()
  if (!isAdmin(session)) {
    return { error: '権限がありません' }
  }

  const nameRaw = formData.get('name')
  const passwordRaw = formData.get('password')
  if (typeof nameRaw !== 'string' || !nameRaw.trim()) {
    return { error: '名前を入力してください。' }
  }
  if (typeof passwordRaw !== 'string' || passwordRaw.length < MIN_PASSWORD_LENGTH) {
    return { error: 'パスワードは8文字以上にしてください。' }
  }

  await prisma.student.create({
    data: newStudentRecord(nameRaw.trim(), hashPassword(passwordRaw), formData.get('isNewStudent') === 'true'),
  })
  revalidatePath('/admin')
  return { success: true as const }
}

export async function setStudentPassword(formData: FormData) {
  const session = await getSession()
  if (!isAdmin(session)) {
    return { error: '権限がありません' }
  }

  const id = formData.get('student_id')
  const passwordRaw = formData.get('password')
  if (typeof id !== 'string' || !id) {
    return { error: '対象の生徒が見つかりません。' }
  }
  if (typeof passwordRaw !== 'string' || passwordRaw.length < MIN_PASSWORD_LENGTH) {
    return { error: 'パスワードは8文字以上にしてください。' }
  }

  const existing = await prisma.student.findUnique({ where: { id }, select: { id: true } })
  if (!existing) {
    return { error: '対象の生徒が見つかりません。' }
  }

  await prisma.student.update({
    where: { id },
    data: { passwordHash: hashPassword(passwordRaw) },
  })
  revalidatePath('/admin')
  return { success: true as const }
}

export async function getStudents() {
  const session = await getSession()
  if (!isAdmin(session)) {
    throw new Error('権限がありません')
  }

  const students = await prisma.student.findMany({
    select: { id: true, name: true, role: true, isNewStudent: true },
  })
  return students.map((student) => toPublicStudent(student))
}

export async function addAbsence(formData: FormData) {
  const session = await getSession()
  if (!session) return { error: 'ログインが必要です' }

  const activity_id = formData.get('activity_id') as string
  const reason = formData.get('reason') as string
  const reason_detail = formData.get('reason_detail') as string || null
  const type = (formData.get('type') as string) || 'absence'

  if (!activity_id || !reason) {
    return { error: '入力内容が不足しています' }
  }

  const existing = await prisma.absence.findFirst({
    where: {
      student_id: session.id,
      activity_id,
    },
  })

  if (existing) {
    return { error: 'すでにこの活動への連絡を登録済みです' }
  }

  await prisma.absence.create({
    data: {
      student_id: session.id,
      activity_id,
      reason,
      reason_detail,
      type,
    },
  })

  revalidatePath('/student')
  return { success: true as const }
}

export async function deleteAbsence(absenceId: string) {
  const session = await getSession()
  if (!session) return { error: 'ログインが必要です' }

  const existing = await prisma.absence.findUnique({ where: { id: absenceId } })
  if (!existing || !canDeleteAbsence(session, existing)) return { error: '権限がありません' }

  await prisma.absence.delete({ where: { id: absenceId } })
  revalidatePath('/student')
  return { success: true as const }
}
