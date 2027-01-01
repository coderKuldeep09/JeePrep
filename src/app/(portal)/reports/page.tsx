import type { Metadata } from "next";
import { requireUserOrRedirect } from "@/lib/auth";
import { ReportsClient } from "@/components/ReportsClient";

export const metadata: Metadata = {
  title: "Reports & Analytics",
};

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  await requireUserOrRedirect("/reports");

  return <ReportsClient />;
}
