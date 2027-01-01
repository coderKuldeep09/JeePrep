import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { getCurrentUser } from "@/lib/auth";
import { LandingPage } from "@/components/LandingPage";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let user = null;
  let qCount = 13444;
  let pCount = 192;

  try {
    await ensureSeeded();
    const [resolvedUser, db] = await Promise.all([getCurrentUser(), getDb()]);
    user = resolvedUser;
    const [qCountRow, pCountRow] = await Promise.all([
      db.queryOne<{ c: number | string }>("SELECT COUNT(*) as c FROM questions"),
      db.queryOne<{ c: number | string }>("SELECT COUNT(*) as c FROM pyq_papers"),
    ]);
    qCount = Number(qCountRow?.c ?? qCount);
    pCount = Number(pCountRow?.c ?? pCount);
  } catch (err) {
    console.error("HomePage DB initialization error:", err);
  }

  return <LandingPage qCount={qCount} pCount={pCount} currentUser={user} />;
}
