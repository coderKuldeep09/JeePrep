import Link from "next/link";
import { ArrowRight, BarChart3, BookOpen, FileText, Layers } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/db";

export const dynamic = "force-dynamic";

function formatDateDisplay(raw: string): string {
  const normalized = raw.includes("T") ? raw : raw.replace(" ", "T") + "Z";
  return new Date(normalized).toLocaleDateString();
}

export default async function DashboardPage() {
  const user = await getCurrentUser();
  const db = await getDb();
  const qCountRow = await db.queryOne<{ c: number | string }>("SELECT COUNT(*) as c FROM questions");
  const pCountRow = await db.queryOne<{ c: number | string }>("SELECT COUNT(*) as c FROM pyq_papers");
  const qCount = Number(qCountRow?.c ?? 0);
  const pCount = Number(pCountRow?.c ?? 0);

  const recentSessions = await db.queryAll<{
    id: number;
    mode: string;
    title: string;
    total_questions: number;
    score: number;
    max_score: number;
    accuracy: number;
    status: string;
    time_taken_sec: number;
    started_at: string;
    chapters_json: string;
  }>(
    `SELECT id, mode, title, total_questions, score, max_score, accuracy, status, time_taken_sec, started_at, chapters_json
     FROM test_sessions
     WHERE user_id = ?
     ORDER BY id DESC
     LIMIT 8`,
    [user.id]
  );

  const statsRow = await db.queryOne<{
    completed_count: number | string;
    total_correct: number | string;
    total_wrong: number | string;
    total_time: number | string;
  }>(
    `SELECT
      COUNT(*) as completed_count,
      COALESCE(SUM(correct_count), 0) as total_correct,
      COALESCE(SUM(wrong_count), 0) as total_wrong,
      COALESCE(SUM(time_taken_sec), 0) as total_time
     FROM test_sessions
     WHERE user_id = ? AND status = 'COMPLETED'`,
    [user.id]
  );

  const completedCount = Number(statsRow?.completed_count ?? 0);
  const totalCorrect = Number(statsRow?.total_correct ?? 0);
  const totalWrong = Number(statsRow?.total_wrong ?? 0);
  const totalTime = Number(statsRow?.total_time ?? 0);
  const totalAttempted = totalCorrect + totalWrong;
  const overallAccuracy =
    totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : 0;

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 pb-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">Overview</h1>
          <p className="text-sm text-zinc-500">
            {qCount.toLocaleString()}+ solved PYQs and {pCount} official shift papers ready for
            practice.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/practice" className="btn-secondary px-4 py-2 rounded-lg text-xs">
            Custom Practice
          </Link>
          <Link
            href="/mock-test"
            className="btn-primary px-4 py-2 rounded-lg text-xs inline-flex items-center gap-1.5"
          >
            <span>Start Mock Test</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Sessions Completed", value: String(completedCount) },
          { label: "Questions Attempted", value: String(totalAttempted) },
          { label: "Overall Accuracy", value: `${overallAccuracy}%` },
          { label: "Time Logged", value: `${Math.round(totalTime / 60)}m` },
        ].map((stat) => (
          <div key={stat.label} className="surface-card rounded-xl p-4 sm:p-5">
            <div className="text-xs font-medium text-zinc-500">{stat.label}</div>
            <div className="text-2xl font-bold font-mono text-zinc-950 mt-1">{stat.value}</div>
          </div>
        ))}
      </div>

      {/* Quick Launch Modules */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            href: "/practice",
            icon: BookOpen,
            title: "Practice Studio",
            sub: "Chapter & unit drills with solutions",
          },
          {
            href: "/mock-test",
            icon: Layers,
            title: "NTA Mock CBT",
            sub: "Zero-repeat timed mock engine",
          },
          {
            href: "/archive",
            icon: FileText,
            title: `${pCount} Official PDFs`,
            sub: "Split-screen shift paper + OMR",
          },
          {
            href: "/reports",
            icon: BarChart3,
            title: "Deep Reports",
            sub: "Filterable accuracy & weak chapters",
          },
        ].map((tile) => {
          const Icon = tile.icon;
          return (
            <Link
              key={tile.href}
              href={tile.href}
              className="surface-card surface-card-interactive rounded-xl p-4 flex items-start gap-3"
            >
              <div className="w-8 h-8 rounded-lg bg-zinc-100 border border-zinc-200 flex items-center justify-center text-zinc-700 shrink-0 mt-0.5">
                <Icon className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-zinc-950">{tile.title}</div>
                <div className="text-xs text-zinc-500 mt-0.5">{tile.sub}</div>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Recent Activity */}
      <div className="surface-card rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between bg-zinc-50/50">
          <h2 className="font-semibold text-zinc-950 text-sm">Recent Practice &amp; Mock Records</h2>
          <Link
            href="/reports"
            className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
          >
            View all reports →
          </Link>
        </div>

        {recentSessions.length === 0 ? (
          <div className="text-center py-12 px-4 space-y-2">
            <p className="text-sm font-medium text-zinc-900">No sessions recorded yet</p>
            <p className="text-xs text-zinc-500">
              Start a Custom Practice drill or NTA Mock Test to track your accuracy here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200">
            {recentSessions.map((s) => {
              let resumeHref = `/session/${s.id}`;
              if (s.status === "IN_PROGRESS") {
                try {
                  const meta = JSON.parse(s.chapters_json);
                  if (meta && typeof meta === "object" && !Array.isArray(meta) && meta.paperId) {
                    resumeHref = `/papers/${meta.paperId}?sessionId=${s.id}`;
                  }
                } catch {
                  // fallback
                }
              }

              return (
                <div
                  key={s.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-zinc-50/80 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-medium border ${
                          s.mode === "MOCK"
                            ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                            : "bg-zinc-100 text-zinc-700 border-zinc-200"
                        }`}
                      >
                        {s.mode}
                      </span>
                      <span className="font-medium text-sm text-zinc-950 truncate">{s.title}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          s.status === "IN_PROGRESS"
                            ? "bg-amber-50 text-amber-700 border border-amber-200"
                            : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        }`}
                      >
                        {s.status === "IN_PROGRESS" ? "In Progress" : "Completed"}
                      </span>
                    </div>
                    <div className="text-xs text-zinc-500">
                      {s.total_questions} Questions · {Math.round(s.time_taken_sec / 60)}m spent ·{" "}
                      {formatDateDisplay(s.started_at)}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    {s.status === "COMPLETED" && (
                      <div className="text-right font-mono">
                        <div className="text-sm font-semibold text-zinc-950">
                          {s.score}/{s.max_score}
                        </div>
                        <div className="text-[11px] text-zinc-500">{s.accuracy}% acc</div>
                      </div>
                    )}
                    <Link
                      href={resumeHref}
                      className="btn-secondary px-3 py-1.5 rounded-lg text-xs"
                    >
                      {s.status === "COMPLETED" ? "View Solutions" : "Resume"}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
