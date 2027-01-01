import type { Metadata } from "next";
import { requireUserOrRedirect } from "@/lib/auth";
import { getPlatformStats } from "@/lib/platform-stats";
import { ArchiveClient } from "@/components/ArchiveClient";

export const metadata: Metadata = {
  title: "PYQ Archive",
};

export const dynamic = "force-dynamic";

export default async function ArchivePage() {
  const [, stats] = await Promise.all([
    requireUserOrRedirect("/archive"),
    getPlatformStats(),
  ]);
  return <ArchiveClient initialStats={stats} />;
}
