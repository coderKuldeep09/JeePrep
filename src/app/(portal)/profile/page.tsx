import type { Metadata } from "next";
import { requireUserOrRedirect } from "@/lib/auth";
import { ProfileClient } from "@/components/ProfileClient";

export const metadata: Metadata = {
  title: "Student Profile",
};

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await requireUserOrRedirect("/profile");
  return <ProfileClient initialUser={user} />;
}
