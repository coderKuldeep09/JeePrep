import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  createOAuthStateToken,
  getGoogleRedirectUri,
  GOOGLE_STATE_COOKIE_NAME,
  isGoogleOAuthConfigured,
  isHttpsRequest,
} from "@/lib/auth";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = url.origin;

  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(`${origin}/login?error=google_not_configured`);
  }

  const clientId = process.env.GOOGLE_CLIENT_ID!.trim();
  const redirectUri = getGoogleRedirectUri(req);
  const nonce = crypto.randomBytes(16).toString("hex");
  const stateToken = await createOAuthStateToken(nonce);

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", stateToken);
  authUrl.searchParams.set("access_type", "online");
  authUrl.searchParams.set("prompt", "select_account");

  const res = NextResponse.redirect(authUrl.toString());
  res.cookies.set(GOOGLE_STATE_COOKIE_NAME, stateToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
    secure: isHttpsRequest(req),
  });
  return res;
}
