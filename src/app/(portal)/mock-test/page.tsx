import type { Metadata } from "next";
import { requireUserOrRedirect } from "@/lib/auth";
import { getPlatformStats } from "@/lib/platform-stats";
import { SessionBuilder } from "@/components/SessionBuilder";

export const metadata: Metadata = {
  title: "Mock Tests",
};

export const dynamic = "force-dynamic";

export default async function MockTestPage() {
  const [, stats] = await Promise.all([
    requireUserOrRedirect("/mock-test"),
    getPlatformStats(),
  ]);

  return <SessionBuilder mode="MOCK" initialStats={stats} />;
}
