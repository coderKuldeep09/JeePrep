import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { ensureUserStudentUid } from "@/lib/student-id";
import type { User, UserRole } from "@/types";

export const SESSION_COOKIE_NAME = "jee_session";
export const GOOGLE_STATE_COOKIE_NAME = "jee_google_state";
export const DEFAULT_ASPIRANT_EMAIL = "aspirant@jeeprep.in";

declare global {
  // eslint-disable-next-line no-var
  var __jeeAuthSecret: string | undefined;
  // eslint-disable-next-line no-var
  var __jeeGoogleOAuthCache:
    | {
        clientId: string;
        clientSecret: string;
        source: "env" | "db" | "none";
        expiresAt: number;
      }
    | undefined;
}

interface RawUserRow {
  id: number;
  student_uid?: string | null;
  name: string;
  email: string;
  role: string;
  is_active: number | boolean;
  share_reports?: number | boolean | null;
  target_exam: string;
  avatar_url?: string | null;
  created_at: string;
  last_login_at?: string | null;
}

function getSecretFile(): string {
  const isReadOnlyEnv = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
  return isReadOnlyEnv
    ? "/tmp/.auth-secret"
    : path.join(process.cwd(), "data", ".auth-secret");
}

/** Resolve signing secret consistently across server instances via env or database app_settings. */
export async function resolveAuthSecret(): Promise<string> {
  const envSecret = process.env.AUTH_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  if (global.__jeeAuthSecret && global.__jeeAuthSecret.length >= 16) {
    return global.__jeeAuthSecret;
  }

  try {
    const db = await getDb();
    const existing = await db.queryOne<{ value: string }>(
      "SELECT value FROM app_settings WHERE key = ?",
      ["auth_secret"]
    );
    if (existing?.value && existing.value.length >= 16) {
      global.__jeeAuthSecret = existing.value;
      return existing.value;
    }

    const secretFile = getSecretFile();
    let candidate = "";
    if (fs.existsSync(secretFile)) {
      candidate = fs.readFileSync(secretFile, "utf8").trim();
    }
    if (candidate.length < 16) {
      candidate = crypto.randomBytes(32).toString("hex");
    }

    await db.execute(
      "INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO NOTHING",
      ["auth_secret", candidate]
    );
    const stored = await db.queryOne<{ value: string }>(
      "SELECT value FROM app_settings WHERE key = ?",
      ["auth_secret"]
    );
    const finalSecret = stored?.value || candidate;
    global.__jeeAuthSecret = finalSecret;
    return finalSecret;
  } catch {
    const secretFile = getSecretFile();
    const dir = path.dirname(secretFile);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (fs.existsSync(secretFile)) {
      const existingFile = fs.readFileSync(secretFile, "utf8").trim();
      global.__jeeAuthSecret = existingFile;
      return existingFile;
    }
    const secret = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(secretFile, secret, { encoding: "utf8", mode: 0o600 });
    global.__jeeAuthSecret = secret;
    return secret;
  }
}

export interface TokenPayload {
  uid: number;
  email: string;
  role: UserRole;
  exp: number;
}

export function mapUserRow(row: RawUserRow): User {
  return {
    id: Number(row.id),
    student_uid: row.student_uid?.trim() || `JP-${100000 + Number(row.id)}`,
    name: row.name,
    email: row.email,
    role: row.role === "admin" ? "admin" : "student",
    is_active: Boolean(Number(row.is_active ?? 1)),
    share_reports: row.share_reports === undefined || row.share_reports === null ? true : Boolean(Number(row.share_reports)),
    target_exam: row.target_exam,
    avatar_url: row.avatar_url ?? null,
    created_at: row.created_at,
    last_login_at: row.last_login_at ?? null,
  };
}

export type OtpPurpose = "login" | "register";

export interface OtpChallengePayload {
  otpId: number;
  uid: number;
  email: string;
  purpose?: OtpPurpose;
  exp: number;
}

export async function createOtpChallengeToken(
  otpId: number,
  userId: number,
  email: string,
  expiresAtMs: number,
  purpose: OtpPurpose = "login"
): Promise<string> {
  const secret = await resolveAuthSecret();
  const payload: OtpChallengePayload = {
    otpId,
    uid: userId,
    email,
    purpose,
    exp: expiresAtMs,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export async function verifyOtpChallengeToken(token: string): Promise<OtpChallengePayload | null> {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const secret = await resolveAuthSecret();
  const expectedSig = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as OtpChallengePayload;
    const purpose: OtpPurpose = parsed.purpose === "register" ? "register" : "login";
    if (!parsed.otpId || !parsed.email || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    if (purpose === "login" && !parsed.uid) {
      return null;
    }
    return { ...parsed, purpose };
  } catch {
    return null;
  }
}

export async function createSessionToken(
  userId: number,
  email: string,
  role: UserRole = "student"
): Promise<string> {
  const secret = await resolveAuthSecret();
  const payload: TokenPayload = {
    uid: userId,
    email,
    role,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", secret)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export async function verifySessionToken(token: string): Promise<TokenPayload | null> {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const secret = await resolveAuthSecret();
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as TokenPayload;
    if (!parsed.uid || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function sanitizeNextPath(nextPath?: string | null): string | null {
  if (!nextPath) return null;
  const trimmed = nextPath.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  return trimmed;
}

export async function createOAuthStateToken(
  nonce: string,
  nextPath?: string | null
): Promise<string> {
  const secret = await resolveAuthSecret();
  const safeNext = sanitizeNextPath(nextPath);
  const payload = {
    nonce,
    next: safeNext ?? undefined,
    exp: Date.now() + 10 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", secret)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export async function verifyOAuthStatePayload(
  token: string
): Promise<{ valid: boolean; nextPath: string | null }> {
  const parts = token.split(".");
  if (parts.length !== 2) return { valid: false, nextPath: null };
  const [encoded, sig] = parts;
  const secret = await resolveAuthSecret();
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(encoded)
    .digest("base64url");
  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length) return { valid: false, nextPath: null };
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return { valid: false, nextPath: null };

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as {
      nonce?: string;
      next?: string;
      exp?: number;
    };
    const valid = Boolean(parsed.nonce && parsed.exp && Date.now() <= parsed.exp);
    return {
      valid,
      nextPath: valid ? sanitizeNextPath(parsed.next) : null,
    };
  } catch {
    return { valid: false, nextPath: null };
  }
}

export async function verifyOAuthStateToken(token: string): Promise<boolean> {
  const res = await verifyOAuthStatePayload(token);
  return res.valid;
}

export function clearGoogleOAuthCache(): void {
  global.__jeeGoogleOAuthCache = undefined;
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

/** Resolve Google OAuth credentials from environment variables first, falling back to DB app_settings. */
export async function resolveGoogleOAuthConfig(): Promise<{
  clientId: string;
  clientSecret: string;
  configured: boolean;
  source: "env" | "db" | "none";
}> {
  const envId = process.env.GOOGLE_CLIENT_ID?.trim() || "";
  const envSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || "";
  if (envId && envSecret) {
    return { clientId: envId, clientSecret: envSecret, configured: true, source: "env" };
  }

  const cached = global.__jeeGoogleOAuthCache;
  if (cached && Date.now() < cached.expiresAt) {
    return {
      clientId: cached.clientId,
      clientSecret: cached.clientSecret,
      configured: Boolean(cached.clientId && cached.clientSecret),
      source: cached.source,
    };
  }

  try {
    const db = await getDb();
    const rows = await db.queryAll<{ key: string; value: string }>(
      "SELECT key, value FROM app_settings WHERE key IN (?, ?)",
      ["google_client_id", "google_client_secret"]
    );
    const map = new Map(rows.map((r) => [r.key, r.value?.trim() || ""]));
    const clientId = envId || map.get("google_client_id") || "";
    const clientSecret = envSecret || map.get("google_client_secret") || "";
    const source: "env" | "db" | "none" =
      clientId && clientSecret ? "db" : "none";

    global.__jeeGoogleOAuthCache = {
      clientId,
      clientSecret,
      source,
      expiresAt: Date.now() + 60_000,
    };

    return {
      clientId,
      clientSecret,
      configured: Boolean(clientId && clientSecret),
      source,
    };
  } catch {
    return { clientId: "", clientSecret: "", configured: false, source: "none" };
  }
}

export function getRequestOrigin(req: Request): string {
  const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https";
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`;
  }
  return new URL(req.url).origin;
}

export function getGoogleRedirectUri(req: Request): string {
  if (process.env.GOOGLE_REDIRECT_URI?.trim()) {
    return process.env.GOOGLE_REDIRECT_URI.trim();
  }
  return `${getRequestOrigin(req)}/api/auth/google/callback`;
}

export const getCurrentUser = cache(async (): Promise<User | null> => {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;

    const payload = await verifySessionToken(token);
    if (!payload) return null;

    const db = await getDb();
    let row = await db.queryOne<RawUserRow>(
      "SELECT id, student_uid, name, email, role, is_active, share_reports, target_exam, avatar_url, created_at, last_login_at FROM users WHERE id = ?",
      [payload.uid]
    );

    if (!row) {
      await ensureSeeded();
      row = await db.queryOne<RawUserRow>(
        "SELECT id, student_uid, name, email, role, is_active, share_reports, target_exam, avatar_url, created_at, last_login_at FROM users WHERE id = ?",
        [payload.uid]
      );
    }

    if (!row) return null;
    if (!row.student_uid || !row.student_uid.trim()) {
      row.student_uid = await ensureUserStudentUid(db, row.id);
    }
    const mapped = mapUserRow(row);
    if (!mapped.is_active) return null;
    return mapped;
  } catch (err) {
    console.error("getCurrentUser error:", err);
    return null;
  }
});

export async function requireAdminUser(): Promise<User | null> {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") return null;
  return user;
}

export async function redirectToLogin(fallbackPath?: string): Promise<never> {
  try {
    const hdrs = await headers();
    const headerNext = sanitizeNextPath(hdrs.get("x-next-path"));
    const nextPath = headerNext ?? sanitizeNextPath(fallbackPath);
    if (nextPath && nextPath !== "/login") {
      redirect(`/login?next=${encodeURIComponent(nextPath)}`);
    }
  } catch (err) {
    // Re-throw Next.js redirect control-flow errors; fall through only on header read failure
    if (err && typeof err === "object" && "digest" in err) {
      throw err;
    }
  }
  const safeFallback = sanitizeNextPath(fallbackPath);
  redirect(
    safeFallback && safeFallback !== "/login"
      ? `/login?next=${encodeURIComponent(safeFallback)}`
      : "/login"
  );
}

export async function requireUserOrRedirect(fallbackPath?: string): Promise<User> {
  const user = await getCurrentUser();
  if (!user) {
    return redirectToLogin(fallbackPath);
  }
  return user;
}

export function isHttpsRequest(req?: Request): boolean {
  if (!req) return Boolean(process.env.VERCEL);
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0].trim() === "https";
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function setSessionCookieOptions(req?: Request) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
    secure: isHttpsRequest(req),
  };
}
