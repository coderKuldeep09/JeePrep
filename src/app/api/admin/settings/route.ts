import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import {
  clearGoogleOAuthCache,
  getGoogleRedirectUri,
  requireAdminUser,
  resolveGoogleOAuthConfig,
} from "@/lib/auth";
import { recordAdminAudit } from "@/lib/admin-audit";

const GoogleOAuthSettingsSchema = z.object({
  googleClientId: z.string().trim().max(256).default(""),
  googleClientSecret: z.string().trim().max(256).optional(),
  clear: z.boolean().optional(),
});

function maskSecret(secret: string): string {
  if (!secret) return "";
  if (secret.length <= 8) return "••••••••";
  return `${secret.slice(0, 4)}••••••••${secret.slice(-4)}`;
}

export async function GET(req: Request) {
  await ensureSeeded();
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  clearGoogleOAuthCache();
  const cfg = await resolveGoogleOAuthConfig();

  return NextResponse.json({
    configured: cfg.configured,
    source: cfg.source,
    clientId: cfg.clientId,
    hasSecret: Boolean(cfg.clientSecret),
    secretPreview: maskSecret(cfg.clientSecret),
    redirectUri: getGoogleRedirectUri(req),
  });
}

export async function POST(req: Request) {
  await ensureSeeded();
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = GoogleOAuthSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid OAuth settings payload" }, { status: 400 });
    }

    const db = await getDb();
    const { googleClientId, googleClientSecret, clear } = parsed.data;

    if (clear) {
      await db.execute("DELETE FROM app_settings WHERE key IN (?, ?)", [
        "google_client_id",
        "google_client_secret",
      ]);
      clearGoogleOAuthCache();
      await recordAdminAudit(
        db,
        admin.id,
        "CLEAR",
        "google_oauth",
        null,
        "Cleared DB-stored Google OAuth credentials"
      );
    } else {
      if (!googleClientId) {
        return NextResponse.json({ error: "Google Client ID is required" }, { status: 400 });
      }

      const existingSecretRow = await db.queryOne<{ value: string }>(
        "SELECT value FROM app_settings WHERE key = ?",
        ["google_client_secret"]
      );
      const nextSecret =
        googleClientSecret && googleClientSecret.length > 0
          ? googleClientSecret
          : existingSecretRow?.value?.trim() || process.env.GOOGLE_CLIENT_SECRET?.trim() || "";

      if (!nextSecret) {
        return NextResponse.json(
          { error: "Google Client Secret is required when configuring OAuth" },
          { status: 400 }
        );
      }

      await db.transaction(async (tx) => {
        await tx.execute("DELETE FROM app_settings WHERE key IN (?, ?)", [
          "google_client_id",
          "google_client_secret",
        ]);
        await tx.execute("INSERT INTO app_settings (key, value) VALUES (?, ?)", [
          "google_client_id",
          googleClientId,
        ]);
        await tx.execute("INSERT INTO app_settings (key, value) VALUES (?, ?)", [
          "google_client_secret",
          nextSecret,
        ]);
      });

      clearGoogleOAuthCache();
      await recordAdminAudit(
        db,
        admin.id,
        "UPDATE",
        "google_oauth",
        null,
        "Updated Google OAuth Client ID and Secret"
      );
    }

    const updated = await resolveGoogleOAuthConfig();
    return NextResponse.json({
      configured: updated.configured,
      source: updated.source,
      clientId: updated.clientId,
      hasSecret: Boolean(updated.clientSecret),
      secretPreview: maskSecret(updated.clientSecret),
      redirectUri: getGoogleRedirectUri(req),
    });
  } catch (err) {
    console.error("Save Google OAuth settings error:", err);
    return NextResponse.json({ error: "Failed to save OAuth settings" }, { status: 500 });
  }
}
