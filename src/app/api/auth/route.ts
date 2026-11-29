import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { setSession, clearSession } from "@/lib/auth";
import { normalizeName, shouldBootstrapAdmin, shouldReplaceLegacyPassword } from "@/lib/access";
import { getSessionSecret } from "@/lib/session";
import { dummyPasswordHash, verifyPassword } from "@/lib/password";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { action, name, password } = body ?? {};

  if (action === "logout") {
    clearSession();
    return NextResponse.json({ ok: true });
  }

  if (typeof name !== "string" || typeof password !== "string" || !name.trim() || !password) {
    return NextResponse.json(
      { error: "名前またはパスワードが間違っています" },
      { status: 401 }
    );
  }

  if (!getSessionSecret()) {
    return NextResponse.json(
      { error: "サーバーのログイン設定が未完了です" },
      { status: 500 }
    );
  }

  const adminName = process.env.ADMIN_NAME?.trim() || undefined;
  const adminPassword = process.env.ADMIN_PASSWORD || undefined;
  let student = db.authenticate(name, password);

  if (!student) {
    const record = db.getAuthRecord(name);
    const adminExists = db.getStudents().some((item) => item.role === "admin");
    if (!record && shouldBootstrapAdmin({
      normalizedName: normalizeName(name),
      password,
      adminName,
      adminPassword,
      adminExists,
    })) {
      student = db.createBootstrapAdmin(adminName!, adminPassword!);
    } else if (record && shouldReplaceLegacyPassword({
      normalizedName: normalizeName(record.name),
      password,
      storedIsHash: record.storedIsHash,
      role: record.role,
      adminName,
      adminPassword,
    })) {
      student = db.setPassword(record.id, adminPassword!);
    } else {
      verifyPassword(password, dummyPasswordHash());
    }
  }

  if (!student) {
    return NextResponse.json(
      { error: "名前またはパスワードが間違っています" },
      { status: 401 }
    );
  }

  setSession(student.id);
  return NextResponse.json({ ok: true, role: student.role, name: student.name });
}
