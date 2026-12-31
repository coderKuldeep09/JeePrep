import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { getCurrentUser } from "@/lib/auth";
import { LandingPage } from "@/components/LandingPage";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  await ensureSeeded();
  const [user, db] = await Promise.all([getCurrentUser(), getDb()]);
  const qCountRow = await db.queryOne<{ c: number | string }>("SELECT COUNT(*) as c FROM questions");
  const pCountRow = await db.queryOne<{ c: number | string }>("SELECT COUNT(*) as c FROM pyq_papers");
  const qCount = Number(qCountRow?.c ?? 0);
  const pCount = Number(pCountRow?.c ?? 0);

  return <LandingPage qCount={qCount} pCount={pCount} currentUser={user} />;
}
