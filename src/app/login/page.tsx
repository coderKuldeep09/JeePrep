import { redirect } from "next/navigation";
import { getCurrentUser, isGoogleOAuthConfigured } from "@/lib/auth";
import { LoginClient } from "@/components/LoginClient";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; error?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) redirect("/");

  const params = await searchParams;
  const initialTab = params.tab === "register" ? "register" : "login";

  return (
    <LoginClient
      googleConfigured={isGoogleOAuthConfigured()}
      initialTab={initialTab}
      oauthError={params.error ?? null}
    />
  );
}
