import { requireUserOrRedirect } from "@/lib/auth";
import { SessionRunner } from "@/components/SessionRunner";

export default async function SessionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  await requireUserOrRedirect(`/session/${id}`);

  const sessionId = Number(id);

  return <SessionRunner sessionId={sessionId} />;
}
