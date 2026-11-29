import { db } from "@/lib/db";
import { clearSessionCookies, readSessionUserId, writeSessionCookie } from "@/lib/cookies";

export function setSession(userId: string) {
  writeSessionCookie(userId);
}

export function getSession(): { id: string; name: string; role: string } | null {
  const userId = readSessionUserId();
  if (!userId) return null;
  const student = db.getStudentById(userId);
  if (!student) return null;
  return { id: student.id, name: student.name, role: student.role };
}

export function clearSession() {
  clearSessionCookies();
}
