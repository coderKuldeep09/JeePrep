import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { SessionBuilder } from "@/components/SessionBuilder";

export const dynamic = "force-dynamic";

export default async function PracticePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return <SessionBuilder mode="PRACTICE" />;
}
