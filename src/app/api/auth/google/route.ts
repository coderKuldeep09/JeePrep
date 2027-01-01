import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  createOAuthStateToken,
  getGoogleRedirectUri,
  getRequestOrigin,
  GOOGLE_STATE_COOKIE_NAME,
  isHttpsRequest,
  resolveGoogleOAuthConfig,
  sanitizeNextPath,
} from "@/lib/auth";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = getRequestOrigin(req);
  const safeNext = sanitizeNextPath(url.searchParams.get("next"));

  const oauthConfig = await resolveGoogleOAuthConfig();
  if (!oauthConfig.configured) {
    const nextSuffix = safeNext ? `&next=${encodeURIComponent(safeNext)}` : "";
    return NextResponse.redirect(`${origin}/login?error=google_not_configured${nextSuffix}`);
  }

  const redirectUri = getGoogleRedirectUri(req);
  const nonce = crypto.randomBytes(16).toString("hex");
  const stateToken = await createOAuthStateToken(nonce, safeNext);

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", oauthConfig.clientId);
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
