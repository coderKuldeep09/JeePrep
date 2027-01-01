import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cache } from "react";
import { cookies } from "next/headers";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import type { User, UserRole } from "@/types";

export const SESSION_COOKIE_NAME = "jee_session";
export const GOOGLE_STATE_COOKIE_NAME = "jee_google_state";
export const DEFAULT_ASPIRANT_EMAIL = "aspirant@jeeprep.in";

declare global {
  // eslint-disable-next-line no-var
  var __jeeAuthSecret: string | undefined;
}

interface RawUserRow {
  id: number;
  name: string;
  email: string;
  role: string;
  is_active: number | boolean;
  target_exam: string;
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
    name: row.name,
    email: row.email,
    role: row.role === "admin" ? "admin" : "student",
    is_active: Boolean(Number(row.is_active ?? 1)),
    target_exam: row.target_exam,
    created_at: row.created_at,
    last_login_at: row.last_login_at ?? null,
  };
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

export async function createOAuthStateToken(nonce: string): Promise<string> {
  const secret = await resolveAuthSecret();
  const payload = { nonce, exp: Date.now() + 10 * 60 * 1000 };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", secret)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export async function verifyOAuthStateToken(token: string): Promise<boolean> {
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  const secret = await resolveAuthSecret();
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(encoded)
    .digest("base64url");
  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as {
      nonce?: string;
      exp?: number;
    };
    return Boolean(parsed.nonce && parsed.exp && Date.now() <= parsed.exp);
  } catch {
    return false;
  }
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

export function getGoogleRedirectUri(req: Request): string {
  if (process.env.GOOGLE_REDIRECT_URI?.trim()) {
    return process.env.GOOGLE_REDIRECT_URI.trim();
  }
  const forwardedHost = req.headers.get("x-forwarded-host");
  const forwardedProto = req.headers.get("x-forwarded-proto") || "https";
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}/api/auth/google/callback`;
  }
  const url = new URL(req.url);
  return `${url.origin}/api/auth/google/callback`;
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
      "SELECT id, name, email, role, is_active, target_exam, created_at, last_login_at FROM users WHERE id = ?",
      [payload.uid]
    );

    if (!row) {
      await ensureSeeded();
      row = await db.queryOne<RawUserRow>(
        "SELECT id, name, email, role, is_active, target_exam, created_at, last_login_at FROM users WHERE id = ?",
        [payload.uid]
      );
    }

    if (!row) return null;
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
