import { getCurrentUser } from "@/lib/auth";
import { BASELINE_PLATFORM_STATS, getPlatformStats } from "@/lib/platform-stats";
import { LandingPage } from "@/components/LandingPage";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let user = null;
  let stats = BASELINE_PLATFORM_STATS;

  try {
    const [resolvedUser, resolvedStats] = await Promise.all([
      getCurrentUser(),
      getPlatformStats(),
    ]);
    user = resolvedUser;
    stats = resolvedStats;
  } catch (err) {
    console.error("HomePage stats/auth error:", err);
  }

  return (
    <LandingPage
      qCount={stats.totalQuestions}
      pCount={stats.totalPapers}
      currentUser={user}
    />
  );
}
