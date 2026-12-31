import type { DbClient } from "@/db";

export async function recordAdminAudit(
  db: DbClient,
  adminId: number,
  action: string,
  entityType: string,
  entityId: string | number | null,
  details?: string | null
): Promise<void> {
  try {
    await db.execute(
      `INSERT INTO admin_audit_logs (admin_id, action, entity_type, entity_id, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        adminId,
        action,
        entityType,
        entityId !== null && entityId !== undefined ? String(entityId) : null,
        details ?? null,
        new Date().toISOString(),
      ]
    );
  } catch (err) {
    console.error("Failed recording admin audit log:", err);
  }
}
