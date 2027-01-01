import crypto from "node:crypto";
import type { DbClient } from "@/db";
import { createOtpChallengeToken, resolveAuthSecret, type OtpPurpose } from "@/lib/auth";
import { BRAND_NAME } from "@/lib/brand";

const OTP_TTL_MS = 5 * 60 * 1000;

declare global {
  // eslint-disable-next-line no-var
  var __jeeOtpEmailCache:
    | {
        resendApiKey: string;
        fromEmail: string;
        source: "env" | "db" | "none";
        expiresAt: number;
      }
    | undefined;
}

export function clearOtpEmailConfigCache(): void {
  global.__jeeOtpEmailCache = undefined;
}

export async function resolveOtpEmailConfig(): Promise<{
  resendApiKey: string;
  fromEmail: string;
  configured: boolean;
  source: "env" | "db" | "none";
}> {
  const envKey = process.env.RESEND_API_KEY?.trim() || "";
  const envFrom = process.env.OTP_FROM_EMAIL?.trim() || "";
  if (envKey) {
    return {
      resendApiKey: envKey,
      fromEmail: envFrom || `${BRAND_NAME} <onboarding@resend.dev>`,
      configured: true,
      source: "env",
    };
  }

  const cached = global.__jeeOtpEmailCache;
  if (cached && Date.now() < cached.expiresAt) {
    return {
      resendApiKey: cached.resendApiKey,
      fromEmail: cached.fromEmail,
      configured: Boolean(cached.resendApiKey),
      source: cached.source,
    };
  }

  try {
    const { getDb } = await import("@/db");
    const db = await getDb();
    const rows = await db.queryAll<{ key: string; value: string }>(
      "SELECT key, value FROM app_settings WHERE key IN (?, ?)",
      ["otp_resend_api_key", "otp_from_email"]
    );
    const map = new Map(rows.map((r) => [r.key, r.value?.trim() || ""]));
    const dbKey = map.get("otp_resend_api_key") || "";
    const dbFrom = envFrom || map.get("otp_from_email") || `${BRAND_NAME} <onboarding@resend.dev>`;
    const source: "env" | "db" | "none" = dbKey ? "db" : "none";

    global.__jeeOtpEmailCache = {
      resendApiKey: dbKey,
      fromEmail: dbFrom,
      source,
      expiresAt: Date.now() + 60_000,
    };

    return {
      resendApiKey: dbKey,
      fromEmail: dbFrom,
      configured: Boolean(dbKey),
      source,
    };
  } catch {
    return {
      resendApiKey: "",
      fromEmail: `${BRAND_NAME} <onboarding@resend.dev>`,
      configured: false,
      source: "none",
    };
  }
}

export function maskEmailAddress(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return email;
  if (local.length <= 2) {
    return `${local[0] ?? "*"}***@${domain}`;
  }
  return `${local.slice(0, 2)}***${local.slice(-2)}@${domain}`;
}

export function hashOtpCode(otp: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(`otp:${otp.trim()}`).digest("hex");
}

export function verifyOtpHash(otp: string, expectedHex: string, secret: string): boolean {
  const candidate = Buffer.from(hashOtpCode(otp, secret), "hex");
  const expected = Buffer.from(expectedHex, "hex");
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

async function sendOtpViaResend(params: {
  apiKey: string;
  fromEmail: string;
  toEmail: string;
  studentName: string;
  otpCode: string;
  purpose: OtpPurpose;
}): Promise<boolean> {
  const isRegister = params.purpose === "register";
  const heading = isRegister ? `${BRAND_NAME} Account Verification` : `${BRAND_NAME} Login Verification`;
  const actionLine = isRegister
    ? "enter this 6-digit verification code to create your student account:"
    : "enter this 6-digit verification code to complete your student sign-in:";

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: params.fromEmail,
      to: [params.toEmail],
      subject: `${params.otpCode} is your ${BRAND_NAME} verification code`,
      text: `Hi ${params.studentName},\n\nYour ${BRAND_NAME} verification code is: ${params.otpCode}\nThis code expires in 5 minutes.\n\nIf you did not request this, you can safely ignore this email.`,
      html: `<div style="font-family:Inter,Arial,sans-serif;background:#0d0907;color:#f6efe6;padding:28px;border-radius:16px;max-width:480px;margin:0 auto;border:1px solid #36271c;"><h2 style="margin:0 0 8px;color:#f4be52;">${heading}</h2><p style="margin:0 0 18px;color:#b8a592;font-size:14px;">Hi ${params.studentName}, ${actionLine}</p><div style="background:#1a130d;border:1px solid #e5a93c;border-radius:12px;padding:16px;text-align:center;font-size:28px;font-weight:800;letter-spacing:8px;color:#f6efe6;">${params.otpCode}</div><p style="margin:18px 0 0;color:#8e7c6a;font-size:12px;">Valid for 5 minutes. Never share this code with anyone.</p></div>`,
    }),
  });
  return res.ok;
}

export interface IssuedOtpChallenge {
  purpose: OtpPurpose;
  challengeToken: string;
  maskedEmail: string;
  expiresInSec: number;
  deliveryMode: "email" | "preview";
  previewCode?: string;
}

async function deliverAndBuildChallenge(params: {
  otpId: number;
  userId: number;
  name: string;
  email: string;
  otpCode: string;
  expiresAtMs: number;
  purpose: OtpPurpose;
}): Promise<IssuedOtpChallenge> {
  const emailConfig = await resolveOtpEmailConfig();
  let emailDelivered = false;

  if (emailConfig.configured && emailConfig.resendApiKey) {
    try {
      emailDelivered = await sendOtpViaResend({
        apiKey: emailConfig.resendApiKey,
        fromEmail: emailConfig.fromEmail,
        toEmail: params.email,
        studentName: params.name,
        otpCode: params.otpCode,
        purpose: params.purpose,
      });
    } catch (err) {
      console.error("Resend OTP delivery error:", err);
      emailDelivered = false;
    }
  }

  const challengeToken = await createOtpChallengeToken(
    params.otpId,
    params.userId,
    params.email,
    params.expiresAtMs,
    params.purpose
  );

  return {
    purpose: params.purpose,
    challengeToken,
    maskedEmail: maskEmailAddress(params.email),
    expiresInSec: Math.round(OTP_TTL_MS / 1000),
    deliveryMode: emailDelivered ? "email" : "preview",
    ...(emailDelivered ? {} : { previewCode: params.otpCode }),
  };
}

export async function issueStudentLoginOtp(
  db: DbClient,
  user: { id: number; name: string; email: string }
): Promise<IssuedOtpChallenge> {
  const secret = await resolveAuthSecret();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAtMs = nowMs + OTP_TTL_MS;
  const expiresAtIso = new Date(expiresAtMs).toISOString();

  await db.execute(
    "UPDATE login_otps SET consumed_at = ? WHERE user_id = ? AND consumed_at IS NULL",
    [nowIso, user.id]
  );

  const otpCode = String(crypto.randomInt(100000, 1000000));
  const otpHash = hashOtpCode(otpCode, secret);

  const otpId = await db.insertAndGetId(
    "INSERT INTO login_otps (user_id, email, otp_hash, attempts, expires_at, created_at) VALUES (?, ?, ?, 0, ?, ?)",
    [user.id, user.email, otpHash, expiresAtIso, nowIso]
  );

  return deliverAndBuildChallenge({
    otpId,
    userId: user.id,
    name: user.name,
    email: user.email,
    otpCode,
    expiresAtMs,
    purpose: "login",
  });
}

export async function issueRegistrationOtp(
  db: DbClient,
  input: {
    name: string;
    email: string;
    passwordHash: string;
    targetExam: string;
  }
): Promise<IssuedOtpChallenge> {
  const secret = await resolveAuthSecret();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAtMs = nowMs + OTP_TTL_MS;
  const expiresAtIso = new Date(expiresAtMs).toISOString();

  await db.execute(
    "UPDATE signup_otps SET consumed_at = ? WHERE email = ? AND consumed_at IS NULL",
    [nowIso, input.email]
  );

  const otpCode = String(crypto.randomInt(100000, 1000000));
  const otpHash = hashOtpCode(otpCode, secret);

  const otpId = await db.insertAndGetId(
    "INSERT INTO signup_otps (name, email, password_hash, target_exam, otp_hash, attempts, expires_at, created_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?)",
    [input.name, input.email, input.passwordHash, input.targetExam, otpHash, expiresAtIso, nowIso]
  );

  return deliverAndBuildChallenge({
    otpId,
    userId: 0,
    name: input.name,
    email: input.email,
    otpCode,
    expiresAtMs,
    purpose: "register",
  });
}
