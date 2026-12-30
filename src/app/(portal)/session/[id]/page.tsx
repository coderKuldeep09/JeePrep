import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { SessionRunner } from "@/components/SessionRunner";

export default async function SessionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { id } = await params;
  const sessionId = Number(id);

  return <SessionRunner sessionId={sessionId} />;
}
