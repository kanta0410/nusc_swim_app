import { Student, Activity, Absence, Role } from "@/types";
import { normalizeName, toPublicStudent } from "@/lib/access";
import { hashPassword, isPasswordHash, verifyPassword } from "@/lib/password";

type StudentRecord = {
  id: string;
  name: string;
  passwordHash: string;
  role: Role;
  isNewStudent: boolean;
};

const UNUSABLE_PASSWORD = "unusable";

// Simple in-memory store (in production, replace with a real DB)
let students: StudentRecord[] = [
  { id: "1", name: "管理者太郎", passwordHash: UNUSABLE_PASSWORD, role: "admin", isNewStudent: false },
  { id: "2", name: "山田花子", passwordHash: UNUSABLE_PASSWORD, role: "student", isNewStudent: false },
  { id: "3", name: "佐藤次郎", passwordHash: UNUSABLE_PASSWORD, role: "student", isNewStudent: false },
  { id: "4", name: "鈴木三郎", passwordHash: UNUSABLE_PASSWORD, role: "student", isNewStudent: false },
  { id: "5", name: "田中四郎", passwordHash: UNUSABLE_PASSWORD, role: "student", isNewStudent: false },
];

let activities: Activity[] = [
  {
    id: "1",
    date: "2026-03-15",
    time_slot: "2時間",
    location: "テニスコート",
    created_at: new Date().toISOString(),
  },
  {
    id: "2",
    date: "2026-03-18",
    time_slot: "3時間",
    location: "音楽室",
    created_at: new Date().toISOString(),
  },
  {
    id: "3",
    date: "2026-03-22",
    time_slot: "2時間",
    location: "体育館",
    created_at: new Date().toISOString(),
  },
];

let absences: Absence[] = [
  {
    id: "1",
    student_id: "2",
    activity_id: "1",
    type: "absence",
    reason: "授業",
    reason_detail: "",
    created_at: new Date().toISOString(),
  },
  {
    id: "2",
    student_id: "3",
    activity_id: "1",
    type: "absence",
    reason: "体調不良",
    reason_detail: "風邪を引いてしまいました",
    created_at: new Date().toISOString(),
  },
];

let nextStudentId = 6;
let nextActivityId = 4;
let nextAbsenceId = 3;

function publicStudent(student: StudentRecord): Student {
  return toPublicStudent(student);
}

function findByName(name: string): StudentRecord | undefined {
  const normalized = normalizeName(name);
  return students.find((student) => normalizeName(student.name) === normalized);
}

export const db = {
  // Students
  getStudents: (): Student[] => students.map(publicStudent),
  getStudentByName: (name: string): Student | undefined => {
    const student = findByName(name);
    return student ? publicStudent(student) : undefined;
  },
  getStudentById: (id: string): Student | undefined => {
    const student = students.find((s) => s.id === id);
    return student ? publicStudent(student) : undefined;
  },
  getAuthRecord: (name: string) => {
    const student = findByName(name);
    if (!student) return null;
    return {
      id: student.id,
      name: student.name,
      role: student.role,
      storedIsHash: isPasswordHash(student.passwordHash),
    };
  },
  authenticate: (name: string, password: string): Student | null => {
    const student = findByName(name);
    if (!student || !isPasswordHash(student.passwordHash)) return null;
    if (!verifyPassword(password, student.passwordHash)) return null;
    return publicStudent(student);
  },
  setPassword: (id: string, password: string): Student | null => {
    const student = students.find((s) => s.id === id);
    if (!student) return null;
    student.passwordHash = hashPassword(password);
    return publicStudent(student);
  },
  createBootstrapAdmin: (name: string, password: string): Student => {
    const student: StudentRecord = {
      id: String(nextStudentId++),
      name,
      passwordHash: hashPassword(password),
      role: "admin",
      isNewStudent: false,
    };
    students.push(student);
    return publicStudent(student);
  },
  addStudent: (name: string, password: string, isNewStudent: boolean = false): Student => {
    const student: StudentRecord = {
      id: String(nextStudentId++),
      name,
      passwordHash: hashPassword(password),
      role: "student",
      isNewStudent,
    };
    students.push(student);
    return publicStudent(student);
  },

  // Activities
  getActivities: () => activities,
  getActivityById: (id: string) =>
    activities.find((a) => a.id === id),
  getActivityByDate: (date: string) =>
    activities.find((a) => a.date === date),
  addActivity: (
    date: string,
    time_slot: string,
    location: string
  ): Activity => {
    const activity: Activity = {
      id: String(nextActivityId++),
      date,
      time_slot,
      location,
      created_at: new Date().toISOString(),
    };
    activities.push(activity);
    return activity;
  },
  deleteActivity: (id: string) => {
    activities = activities.filter((a) => a.id !== id);
    absences = absences.filter((ab) => ab.activity_id !== id);
  },

  // Absences
  getAbsences: () => absences,
  getAbsenceById: (id: string) => absences.find((a) => a.id === id),
  getAbsencesByActivity: (activity_id: string) =>
    absences.filter((a) => a.activity_id === activity_id),
  getAbsenceByStudentAndActivity: (
    student_id: string,
    activity_id: string
  ) =>
    absences.find(
      (a) => a.student_id === student_id && a.activity_id === activity_id
    ),
  addAbsence: (
    student_id: string,
    activity_id: string,
    reason: Absence["reason"],
    reason_detail: string,
    type: Absence["type"] = "absence"
  ): Absence => {
    const absence: Absence = {
      id: String(nextAbsenceId++),
      student_id,
      activity_id,
      type,
      reason,
      reason_detail,
      created_at: new Date().toISOString(),
    };
    absences.push(absence);
    return absence;
  },
  deleteAbsence: (id: string) => {
    absences = absences.filter((a) => a.id !== id);
  },
};
