import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getPlatformStats } from "@/lib/platform-stats";
import { ArchiveClient } from "@/components/ArchiveClient";

export const metadata: Metadata = {
  title: "PYQ Archive",
};

export const dynamic = "force-dynamic";

export default async function ArchivePage() {
  const [user, stats] = await Promise.all([getCurrentUser(), getPlatformStats()]);
  if (!user) redirect("/login");
  return <ArchiveClient initialStats={stats} />;
}
