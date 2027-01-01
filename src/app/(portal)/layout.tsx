import { requireUserOrRedirect } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { ExamLockProvider } from "@/components/ExamLockContext";

export const dynamic = "force-dynamic";

export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUserOrRedirect();
  return (
    <ExamLockProvider>
      <AppShell user={user}>{children}</AppShell>
    </ExamLockProvider>
  );
}
