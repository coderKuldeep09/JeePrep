import type { Metadata } from "next";
import { requireUserOrRedirect } from "@/lib/auth";
import { getPlatformStats } from "@/lib/platform-stats";
import { SessionBuilder } from "@/components/SessionBuilder";

export const metadata: Metadata = {
  title: "Practice Studio",
};

export const dynamic = "force-dynamic";

export default async function PracticePage() {
  const [, stats] = await Promise.all([
    requireUserOrRedirect("/practice"),
    getPlatformStats(),
  ]);

  return <SessionBuilder mode="PRACTICE" initialStats={stats} />;
}
