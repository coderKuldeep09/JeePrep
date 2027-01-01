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
import { clearOtpEmailConfigCache, resolveOtpEmailConfig } from "@/lib/otp-email";
import { recordAdminAudit } from "@/lib/admin-audit";

const SettingsSchema = z.object({
  section: z.enum(["google_oauth", "otp_email"]).optional(),
  googleClientId: z.string().trim().max(256).default(""),
  googleClientSecret: z.string().trim().max(256).optional(),
  resendApiKey: z.string().trim().max(256).optional(),
  otpFromEmail: z.string().trim().max(160).optional(),
  clear: z.boolean().optional(),
});

function maskSecret(secret: string): string {
  if (!secret) return "";
  if (secret.length <= 8) return "••••••••";
  return `${secret.slice(0, 4)}••••••••${secret.slice(-4)}`;
}

async function buildSettingsPayload(req: Request) {
  clearGoogleOAuthCache();
  clearOtpEmailConfigCache();
  const [cfg, otpCfg] = await Promise.all([
    resolveGoogleOAuthConfig(),
    resolveOtpEmailConfig(),
  ]);

  return {
    configured: cfg.configured,
    source: cfg.source,
    clientId: cfg.clientId,
    hasSecret: Boolean(cfg.clientSecret),
    secretPreview: maskSecret(cfg.clientSecret),
    redirectUri: getGoogleRedirectUri(req),
    otpEmail: {
      configured: otpCfg.configured,
      source: otpCfg.source,
      fromEmail: otpCfg.fromEmail,
      hasApiKey: Boolean(otpCfg.resendApiKey),
      apiKeyPreview: maskSecret(otpCfg.resendApiKey),
    },
  };
}

export async function GET(req: Request) {
  await ensureSeeded();
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  return NextResponse.json(await buildSettingsPayload(req));
}

export async function POST(req: Request) {
  await ensureSeeded();
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = SettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid settings payload" }, { status: 400 });
    }

    const db = await getDb();
    const {
      section = "google_oauth",
      googleClientId,
      googleClientSecret,
      resendApiKey,
      otpFromEmail,
      clear,
    } = parsed.data;

    if (section === "otp_email") {
      if (clear) {
        await db.execute("DELETE FROM app_settings WHERE key IN (?, ?)", [
          "otp_resend_api_key",
          "otp_from_email",
        ]);
        clearOtpEmailConfigCache();
        await recordAdminAudit(
          db,
          admin.id,
          "CLEAR",
          "otp_email",
          null,
          "Cleared DB-stored Resend OTP email configuration"
        );
      } else {
        const existingKeyRow = await db.queryOne<{ value: string }>(
          "SELECT value FROM app_settings WHERE key = ?",
          ["otp_resend_api_key"]
        );
        const nextKey =
          resendApiKey && resendApiKey.length > 0
            ? resendApiKey
            : existingKeyRow?.value?.trim() || process.env.RESEND_API_KEY?.trim() || "";

        if (!nextKey) {
          return NextResponse.json(
            { error: "Resend API Key is required to enable email OTP delivery" },
            { status: 400 }
          );
        }

        const nextFrom = otpFromEmail?.trim() || "JEEPrep <onboarding@resend.dev>";

        await db.transaction(async (tx) => {
          await tx.execute("DELETE FROM app_settings WHERE key IN (?, ?)", [
            "otp_resend_api_key",
            "otp_from_email",
          ]);
          await tx.execute("INSERT INTO app_settings (key, value) VALUES (?, ?)", [
            "otp_resend_api_key",
            nextKey,
          ]);
          await tx.execute("INSERT INTO app_settings (key, value) VALUES (?, ?)", [
            "otp_from_email",
            nextFrom,
          ]);
        });

        clearOtpEmailConfigCache();
        await recordAdminAudit(
          db,
          admin.id,
          "UPDATE",
          "otp_email",
          null,
          `Updated Student OTP email delivery settings (${nextFrom})`
        );
      }

      return NextResponse.json(await buildSettingsPayload(req));
    }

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

    return NextResponse.json(await buildSettingsPayload(req));
  } catch (err) {
    console.error("Save settings error:", err);
    return NextResponse.json({ error: "Failed to save settings" }, { status: 500 });
  }
}
