import { cookies, headers } from "next/headers";
import { getDb } from "@/db";
import { ensureSeeded, hashPassword } from "@/db/seed";
import type { User } from "@/types";

export const DEFAULT_ASPIRANT_EMAIL = "aspirant@jeeprep.in";
export const SESSION_COOKIE_NAME = "jee_session";
export const DEVICE_COOKIE_NAME = "jee_profile_id";
export const DEVICE_HEADER_NAME = "x-jee-profile-id";

const VALID_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;

async function ensureUserByEmail(email: string, name: string): Promise<User> {
  const db = await getDb();

  let user = await db.queryOne<User>(
    "SELECT id, name, email, target_exam, created_at FROM users WHERE email = ?",
    [email]
  );

  if (!user) {
    const now = new Date().toISOString();
    await db.execute(
      `INSERT INTO users (name, email, password_hash, target_exam, created_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (email) DO NOTHING`,
      [name, email, hashPassword("jee2026"), "JEE Main 2026", now]
    );
    user = (await db.queryOne<User>(
      "SELECT id, name, email, target_exam, created_at FROM users WHERE email = ?",
      [email]
    ))!;
  }

  return user;
}

export async function getCurrentUser(): Promise<User> {
  await ensureSeeded();

  let profileId: string | undefined;
  try {
    const cookieStore = await cookies();
    profileId = cookieStore.get(DEVICE_COOKIE_NAME)?.value;
    if (!profileId || !VALID_ID_RE.test(profileId)) {
      const headerStore = await headers();
      const hdr = headerStore.get(DEVICE_HEADER_NAME);
      if (hdr && VALID_ID_RE.test(hdr)) {
        profileId = hdr;
      }
    }
  } catch {
    // Fallback outside request context
  }

  if (profileId && VALID_ID_RE.test(profileId)) {
    const shortTag = profileId.slice(0, 6).toUpperCase();
    return ensureUserByEmail(`student-${profileId}@local.jeeprep`, `Aspirant #${shortTag}`);
  }

  return ensureUserByEmail(DEFAULT_ASPIRANT_EMAIL, "JEE Aspirant");
}

export function createSessionToken(_userId: number, _email: string): string {
  return "";
}

export function setSessionCookieOptions(_req?: Request) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: 0,
    secure: process.env.NODE_ENV === "production",
  };
}
