import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getDb } from "@/db";
import { ensureSeeded, hashPassword } from "@/db/seed";
import {
  createSessionToken,
  getGoogleRedirectUri,
  GOOGLE_STATE_COOKIE_NAME,
  isGoogleOAuthConfigured,
  SESSION_COOKIE_NAME,
  setSessionCookieOptions,
  verifyOAuthStateToken,
} from "@/lib/auth";
import type { User } from "@/types";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = url.origin;

  const failRedirect = (reason: string) => {
    const res = NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(reason)}`);
    res.cookies.set(GOOGLE_STATE_COOKIE_NAME, "", { httpOnly: true, path: "/", maxAge: 0 });
    return res;
  };

  if (!isGoogleOAuthConfigured()) {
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

  if (!code || !state || !storedState || state !== storedState || !verifyOAuthStateToken(state)) {
    return failRedirect("google_state_invalid");
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
        client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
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
    };

    if (!profile.email || profile.email_verified === false) {
      return failRedirect("google_email_unverified");
    }

    const email = profile.email.trim().toLowerCase();
    const displayName = (profile.name || email.split("@")[0] || "JEE Aspirant").trim().slice(0, 80);

    await ensureSeeded();
    const db = await getDb();

    let user = await db.queryOne<User>(
      "SELECT id, name, email, target_exam, created_at FROM users WHERE email = ?",
      [email]
    );

    if (!user) {
      const now = new Date().toISOString();
      const randomPassword = crypto.randomBytes(32).toString("hex");
      const userId = await db.insertAndGetId(
        "INSERT INTO users (name, email, password_hash, target_exam, created_at) VALUES (?, ?, ?, ?, ?)",
        [displayName, email, hashPassword(randomPassword), "JEE Main 2026", now]
      );
      user = (await db.queryOne<User>(
        "SELECT id, name, email, target_exam, created_at FROM users WHERE id = ?",
        [userId]
      ))!;
    }

    const sessionToken = createSessionToken(user.id, user.email);
    const res = NextResponse.redirect(`${origin}/`);
    res.cookies.set(GOOGLE_STATE_COOKIE_NAME, "", { httpOnly: true, path: "/", maxAge: 0 });
    res.cookies.set(SESSION_COOKIE_NAME, sessionToken, setSessionCookieOptions(req));
    return res;
  } catch (err) {
    console.error("Google OAuth callback error:", err);
    return failRedirect("google_callback_error");
  }
}
