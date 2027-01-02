import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getDb } from "@/db";
import { ensureSeeded, hashPassword } from "@/db/seed";
import { recordUserLogin } from "@/lib/login-audit";
import { ensureUserStudentUid, generateUniqueStudentUid } from "@/lib/student-id";
import {
  createSessionToken,
  getGoogleRedirectUri,
  getRequestOrigin,
  GOOGLE_STATE_COOKIE_NAME,
  mapUserRow,
  resolveGoogleOAuthConfig,
  SESSION_COOKIE_NAME,
  setSessionCookieOptions,
  verifyOAuthStatePayload,
} from "@/lib/auth";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = getRequestOrigin(req);

  const failRedirect = (reason: string) => {
    const res = NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(reason)}`);
    res.cookies.set(GOOGLE_STATE_COOKIE_NAME, "", { httpOnly: true, path: "/", maxAge: 0 });
    return res;
  };

  const oauthConfig = await resolveGoogleOAuthConfig();
  if (!oauthConfig.configured) {
    return failRedirect("google_not_configured");
  }

  const oauthError = url.searchParams.get("error");
  if (oauthError) {
    return failRedirect("google_cancelled");
  }

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookieStore = await cookies();
  const storedState = cookieStore.get(GOOGLE_STATE_COOKIE_NAME)?.value;

  const statePayload =
    code && state && storedState && state === storedState
      ? await verifyOAuthStatePayload(state)
      : { valid: false, nextPath: null };

  if (!statePayload.valid || !code) {
    return failRedirect("google_state_invalid");
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: oauthConfig.clientId,
        client_secret: oauthConfig.clientSecret,
        redirect_uri: getGoogleRedirectUri(req),
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      return failRedirect("google_token_failed");
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return failRedirect("google_token_failed");
    }

    const userInfoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (!userInfoRes.ok) {
      return failRedirect("google_profile_failed");
    }

    const profile = (await userInfoRes.json()) as {
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    if (!profile.email || profile.email_verified === false) {
      return failRedirect("google_email_unverified");
    }

    const email = profile.email.trim().toLowerCase();
    const displayName = (profile.name || email.split("@")[0] || "JEE Aspirant").trim().slice(0, 80);
    const googlePicture =
      typeof profile.picture === "string" &&
      profile.picture.startsWith("https://") &&
      profile.picture.length <= 500
        ? profile.picture
        : null;

    await ensureSeeded();
    const db = await getDb();
    const now = new Date().toISOString();

    let row = await db.queryOne<{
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
      "SELECT id, student_uid, name, email, role, is_active, share_reports, target_exam, avatar_url, created_at, last_login_at FROM users WHERE email = ?",
      [email]
    );

    if (!row) {
      const randomPassword = crypto.randomBytes(32).toString("hex");
      const studentUid = await generateUniqueStudentUid(db);
      const userId = await db.insertAndGetId(
        "INSERT INTO users (student_uid, name, email, password_hash, role, is_active, share_reports, target_exam, avatar_url, created_at, last_login_at) VALUES (?, ?, ?, ?, 'student', 1, 1, ?, ?, ?, ?)",
        [studentUid, displayName, email, hashPassword(randomPassword), "JEE Main 2027", googlePicture, now, now]
      );
      row = (await db.queryOne<{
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
        [userId]
      ))!;
    } else {
      if (!Boolean(Number(row.is_active ?? 1))) {
        return failRedirect("account_deactivated");
      }
      if (!row.student_uid || !row.student_uid.trim()) {
        row.student_uid = await ensureUserStudentUid(db, row.id);
      }
      const nextName =
        !row.name?.trim() || row.name === "JEE Aspirant" ? displayName : row.name;
      const nextAvatar = !row.avatar_url && googlePicture ? googlePicture : row.avatar_url;
      await db.execute(
        "UPDATE users SET last_login_at = ?, name = ?, avatar_url = ? WHERE id = ?",
        [now, nextName, nextAvatar, row.id]
      );
      row.name = nextName;
      row.avatar_url = nextAvatar;
    }

    await recordUserLogin(db, row.id, "google", req, now);

    const user = mapUserRow({ ...row, last_login_at: now });
    const sessionToken = await createSessionToken(user.id, user.email, user.role);
    const dest = statePayload.nextPath || (user.role === "admin" ? "/admin" : "/dashboard");
    const res = NextResponse.redirect(`${origin}${dest}`);
    res.cookies.set(GOOGLE_STATE_COOKIE_NAME, "", { httpOnly: true, path: "/", maxAge: 0 });
    res.cookies.set(SESSION_COOKIE_NAME, sessionToken, setSessionCookieOptions(req));
    return res;
  } catch (err) {
    console.error("Google OAuth callback error:", err);
    return failRedirect("google_callback_error");
  }
}
