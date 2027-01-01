import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getPlatformStats } from "@/lib/platform-stats";
import { AdminClient } from "@/components/AdminClient";

export const metadata: Metadata = {
  title: "Admin Console",
};

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const [user, stats] = await Promise.all([getCurrentUser(), getPlatformStats()]);
  if (!user) {
    redirect("/login?next=%2Fadmin");
  }

  if (user.role !== "admin") {
    return (
      <div className="max-w-xl mx-auto py-16">
        <div className="espresso-card rounded-3xl p-8 text-center space-y-4">
          <div className="inline-block px-3 py-1 rounded-full bg-[#3A1614] border border-[#EF6B63]/40 text-xs font-bold text-[#FFD0CD]">
            Restricted Area
          </div>
          <h1 className="text-2xl font-extrabold text-[#F6EFE6]">Admin Access Required</h1>
          <p className="text-sm text-[#B8A592]">
            Signed in as <strong className="text-[#F6EFE6]">{user.email}</strong> ({user.role}).
            Only administrator accounts can access the management console.
          </p>
          <div className="pt-2 flex items-center justify-center gap-3">
            <Link
              href="/dashboard"
              className="gradient-btn-brand px-5 py-2.5 rounded-xl font-bold text-xs"
            >
              Go to Student Overview
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <AdminClient
      currentAdminId={user.id}
      currentAdminEmail={user.email}
      initialStats={stats}
    />
  );
}
