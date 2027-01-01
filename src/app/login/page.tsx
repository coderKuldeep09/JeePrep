import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser, resolveGoogleOAuthConfig } from "@/lib/auth";
import { BRAND_NAME } from "@/lib/brand";
import { BASELINE_PLATFORM_STATS, getPlatformStats } from "@/lib/platform-stats";
import { LoginClient } from "@/components/LoginClient";

export const metadata: Metadata = {
  title: "Sign In",
  description: `Sign in or create your ${BRAND_NAME} student account for JEE Main PYQ practice, mock tests, and analytics.`,
};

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

  const [googleOAuth, stats] = await Promise.all([
    resolveGoogleOAuthConfig(),
    getPlatformStats().catch(() => BASELINE_PLATFORM_STATS),
  ]);

  return (
    <LoginClient
      googleConfigured={googleOAuth.configured}
      initialTab={query.tab === "register" ? "register" : "login"}
      oauthError={query.error ?? null}
      nextPath={safeNext}
      qCount={stats.totalQuestions}
      pCount={stats.totalPapers}
    />
  );
}
