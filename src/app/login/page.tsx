import { redirect } from "next/navigation";
import { getCurrentUser, resolveGoogleOAuthConfig } from "@/lib/auth";
import { LoginClient } from "@/components/LoginClient";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; error?: string; next?: string }>;
}) {
  let user = null;
  try {
    user = await getCurrentUser();
  } catch (err) {
    console.error("LoginPage auth error:", err);
  }

  const query = await searchParams;
  const safeNext =
    query.next && query.next.startsWith("/") && !query.next.startsWith("//")
      ? query.next
      : null;

  if (user) {
    redirect(safeNext || (user.role === "admin" ? "/admin" : "/dashboard"));
  }

  const googleOAuth = await resolveGoogleOAuthConfig();

  return (
    <LoginClient
      googleConfigured={googleOAuth.configured}
      initialTab={query.tab === "register" ? "register" : "login"}
      oauthError={query.error ?? null}
      nextPath={safeNext}
    />
  );
}
