import { NextResponse, type NextRequest } from "next/server";

const DEVICE_COOKIE_NAME = "jee_profile_id";
const DEVICE_HEADER_NAME = "x-jee-profile-id";
const VALID_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;

function isHttpsRequest(req: NextRequest): boolean {
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0].trim() === "https";
  return req.nextUrl.protocol === "https:";
}

export function middleware(req: NextRequest) {
  const existing = req.cookies.get(DEVICE_COOKIE_NAME)?.value;
  const hasValid = Boolean(existing && VALID_ID_RE.test(existing));
  const profileId = hasValid ? existing! : crypto.randomUUID();

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set(DEVICE_HEADER_NAME, profileId);

  const res = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  if (!hasValid) {
    res.cookies.set(DEVICE_COOKIE_NAME, profileId, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      secure: isHttpsRequest(req),
    });
  }

  return res;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
