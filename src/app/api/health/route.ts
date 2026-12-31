import { NextResponse } from "next/server";
import { getDb } from "@/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const hasPostgresEnv = Boolean(
    process.env.DATABASE_URL_POOLED ||
      process.env.DATABASE_URL ||
      process.env.POSTGRES_URL ||
      process.env.POSTGRES_PRISMA_URL
  );
  const hasAuthSecret = Boolean(process.env.AUTH_SECRET && process.env.AUTH_SECRET.length >= 16);

  try {
    const db = await getDb();
    const qRow = await db.queryOne<{ c: number | string }>("SELECT COUNT(*) as c FROM questions");
    const uRow = await db.queryOne<{ c: number | string }>("SELECT COUNT(*) as c FROM users");
    return NextResponse.json({
      ok: true,
      nodeVersion: process.version,
      dbMode: db.isPostgres ? "postgres" : "sqlite",
      hasPostgresEnv,
      hasAuthSecret,
      questionsCount: Number(qRow?.c ?? 0),
      usersCount: Number(uRow?.c ?? 0),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const code =
      err && typeof err === "object" && "code" in err ? String((err as { code?: unknown }).code) : undefined;
    console.error("Healthcheck DB error:", err);
    return NextResponse.json(
      {
        ok: false,
        nodeVersion: process.version,
        hasPostgresEnv,
        hasAuthSecret,
        errorCode: code ?? null,
        errorMessage: msg.replace(/postgres(?:ql)?:\/\/[^\s]+/gi, "[redacted]"),
      },
      { status: 500 }
    );
  }
}
