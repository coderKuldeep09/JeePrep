import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { ReportsClient } from "@/components/ReportsClient";

export const metadata: Metadata = {
  title: "Reports & Analytics",
};

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return <ReportsClient />;
}
