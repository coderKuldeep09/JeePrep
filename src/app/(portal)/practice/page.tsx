import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getPlatformStats } from "@/lib/platform-stats";
import { SessionBuilder } from "@/components/SessionBuilder";

export const dynamic = "force-dynamic";

export default async function PracticePage() {
  const [user, stats] = await Promise.all([getCurrentUser(), getPlatformStats()]);
  if (!user) redirect("/login");

  return <SessionBuilder mode="PRACTICE" initialStats={stats} />;
}
