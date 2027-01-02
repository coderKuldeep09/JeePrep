import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { ensureSeeded, hashPassword } from "@/db/seed";
import { mapUserRow, requireAdminUser } from "@/lib/auth";
import { recordAdminAudit } from "@/lib/admin-audit";

const UpdateUserSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  role: z.enum(["student", "admin"]).optional(),
  is_active: z.boolean().optional(),
  target_exam: z.string().trim().min(2).max(50).optional(),
  new_password: z.string().min(6).max(100).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureSeeded();
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const { id } = await context.params;
  const targetId = Number(id);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    return NextResponse.json({ error: "Invalid user ID" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = UpdateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid user update payload" },
        { status: 400 }
      );
    }

    const patch = parsed.data;
    if (targetId === admin.id) {
      if (patch.role === "student") {
        return NextResponse.json(
          { error: "You cannot demote your own currently active admin account" },
          { status: 400 }
        );
      }
      if (patch.is_active === false) {
        return NextResponse.json(
          { error: "You cannot deactivate your own currently active admin account" },
          { status: 400 }
        );
      }
    }

    const db = await getDb();
    const existing = await db.queryOne<{
      id: number;
      student_uid: string | null;
      name: string;
      email: string;
      role: string;
      is_active: number | boolean;
      share_reports: number | boolean;
      target_exam: string;
      avatar_url: string | null;
      created_at: string;
      last_login_at: string | null;
    }>(
      "SELECT id, student_uid, name, email, role, is_active, share_reports, target_exam, avatar_url, created_at, last_login_at FROM users WHERE id = ?",
      [targetId]
    );
    if (!existing) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const sets: string[] = [];
    const params: Array<string | number> = [];

    if (patch.name !== undefined) {
      sets.push("name = ?");
      params.push(patch.name);
    }
    if (patch.role !== undefined) {
      sets.push("role = ?");
      params.push(patch.role);
    }
    if (patch.is_active !== undefined) {
      sets.push("is_active = ?");
      params.push(patch.is_active ? 1 : 0);
    }
    if (patch.target_exam !== undefined) {
      sets.push("target_exam = ?");
      params.push(patch.target_exam);
    }
    if (patch.new_password !== undefined) {
      sets.push("password_hash = ?");
      params.push(hashPassword(patch.new_password));
    }

    if (sets.length > 0) {
      await db.execute(`UPDATE users SET ${sets.join(", ")} WHERE id = ?`, [...params, targetId]);
    }

    const updated = (await db.queryOne<{
      id: number;
      student_uid: string | null;
      name: string;
      email: string;
      role: string;
      is_active: number | boolean;
      share_reports: number | boolean;
      target_exam: string;
      avatar_url: string | null;
      created_at: string;
      last_login_at: string | null;
    }>(
      "SELECT id, student_uid, name, email, role, is_active, share_reports, target_exam, avatar_url, created_at, last_login_at FROM users WHERE id = ?",
      [targetId]
    ))!;

    await recordAdminAudit(
      db,
      admin.id,
      "UPDATE",
      "user",
      targetId,
      `${existing.email}${patch.role ? ` role=${patch.role}` : ""}${
        patch.is_active !== undefined ? ` active=${patch.is_active}` : ""
      }${patch.new_password ? " password_reset" : ""}`
    );

    return NextResponse.json({ user: mapUserRow(updated) });
  } catch (err) {
    console.error("Admin update user error:", err);
    return NextResponse.json({ error: "Failed to update user" }, { status: 500 });
  }
}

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
  const targetId = Number(id);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    return NextResponse.json({ error: "Invalid user ID" }, { status: 400 });
  }

  if (targetId === admin.id) {
    return NextResponse.json(
      { error: "You cannot delete your own active admin account" },
      { status: 400 }
    );
  }

  const db = await getDb();
  const existing = await db.queryOne<{ id: number; email: string }>(
    "SELECT id, email FROM users WHERE id = ?",
    [targetId]
  );
  if (!existing) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  await db.execute("DELETE FROM users WHERE id = ?", [targetId]);
  await recordAdminAudit(db, admin.id, "DELETE", "user", targetId, existing.email);

  return NextResponse.json({ ok: true, id: targetId });
}
