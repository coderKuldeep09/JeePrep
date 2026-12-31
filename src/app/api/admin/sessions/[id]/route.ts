import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { requireAdminUser } from "@/lib/auth";
import { recordAdminAudit } from "@/lib/admin-audit";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureSeeded();
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const { id } = await context.params;
  const sessionId = Number(id);
  if (!Number.isInteger(sessionId) || sessionId <= 0) {
    return NextResponse.json({ error: "Invalid session ID" }, { status: 400 });
  }

  const db = await getDb();
  const existing = await db.queryOne<{ id: number; title: string; user_id: number }>(
    "SELECT id, title, user_id FROM test_sessions WHERE id = ?",
    [sessionId]
  );
  if (!existing) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }

  await db.execute("DELETE FROM test_sessions WHERE id = ?", [sessionId]);
  await recordAdminAudit(
    db,
    admin.id,
    "DELETE",
    "test_session",
    sessionId,
    `${existing.title} (user_id=${existing.user_id})`
  );

  return NextResponse.json({ ok: true, id: sessionId });
}
