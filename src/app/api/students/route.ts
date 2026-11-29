import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { MIN_PASSWORD_LENGTH } from "@/lib/password";

export async function GET() {
  const session = getSession();
  if (!session || session.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const students = db.getStudents().filter((s) => s.role === "student");
  return NextResponse.json(students);
}

export async function POST(req: NextRequest) {
  const session = getSession();
  if (!session || session.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { name, password } = await req.json();
  if (!name?.trim()) {
    return NextResponse.json({ error: "名前を入力してください" }, { status: 400 });
  }
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json({ error: "パスワードは8文字以上にしてください" }, { status: 400 });
  }
  const existing = db.getStudentByName(name.trim());
  if (existing) {
    return NextResponse.json({ error: "同じ名前の生徒が既に存在します" }, { status: 400 });
  }
  const student = db.addStudent(name.trim(), password);
  return NextResponse.json(student);
}
