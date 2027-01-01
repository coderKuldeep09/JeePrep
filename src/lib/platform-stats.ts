import { cache } from "react";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import {
  BASELINE_PLATFORM_STATS,
  type PlatformStats,
} from "./platform-stats-shared";

export { BASELINE_PLATFORM_STATS, type PlatformStats };

declare global {
  // eslint-disable-next-line no-var
  var __jeePlatformStatsCache:
    | { stats: PlatformStats; expiresAt: number }
    | undefined;
}

export function invalidatePlatformStatsCache(): void {
  global.__jeePlatformStatsCache = undefined;
}

/**
 * Centralized source of truth for JEEPrep question-bank, PYQ paper, and note counts.
 * Reused by Homepage, Login, Archive, Session Builders, and Admin so all surfaces stay identical.
 */
export const getPlatformStats = cache(async (): Promise<PlatformStats> => {
  const cached = global.__jeePlatformStatsCache;
  if (cached && Date.now() < cached.expiresAt) {
    return cached.stats;
  }

  try {
    await ensureSeeded();
    const db = await getDb();
    const [qRow, pRow, nRow] = await Promise.all([
      db.queryOne<{ c: number | string }>("SELECT COUNT(*) as c FROM questions"),
      db.queryOne<{ c: number | string }>("SELECT COUNT(*) as c FROM pyq_papers"),
      db.queryOne<{ c: number | string }>("SELECT COUNT(*) as c FROM study_notes"),
    ]);

    const stats: PlatformStats = {
      totalQuestions: Number(qRow?.c ?? BASELINE_PLATFORM_STATS.totalQuestions),
      totalPapers: Number(pRow?.c ?? BASELINE_PLATFORM_STATS.totalPapers),
      totalNotes: Number(nRow?.c ?? BASELINE_PLATFORM_STATS.totalNotes),
    };

    global.__jeePlatformStatsCache = {
      stats,
      expiresAt: Date.now() + 15_000,
    };

    return stats;
  } catch (err) {
    console.error("getPlatformStats fallback:", err);
    return BASELINE_PLATFORM_STATS;
  }
});
