import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/db";
import { MagneticLink, VelocityTiltCard } from "@/components/MotionPrimitives";

export const metadata: Metadata = {
  title: "Overview",
};

export const dynamic = "force-dynamic";

function formatDateDisplay(raw: string): string {
  const normalized = raw.includes("T") ? raw : raw.replace(" ", "T") + "Z";
  return new Date(normalized).toLocaleDateString();
}

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const db = await getDb();
  const [qCountRow, pCountRow, recentSessions, statsRow] = await Promise.all([
    db.queryOne<{ c: number | string }>("SELECT COUNT(*) as c FROM questions"),
    db.queryOne<{ c: number | string }>("SELECT COUNT(*) as c FROM pyq_papers"),
    db.queryAll<{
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
       WHERE user_id = ? AND COALESCE(user_deleted, 0) = 0
       ORDER BY id DESC
       LIMIT 5`,
      [user.id]
    ),
    db.queryOne<{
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
       WHERE user_id = ? AND status = 'COMPLETED' AND COALESCE(user_deleted, 0) = 0`,
      [user.id]
    ),
  ]);
  const qCount = Number(qCountRow?.c ?? 0);
  const pCount = Number(pCountRow?.c ?? 0);

  const completedCount = Number(statsRow?.completed_count ?? 0);
  const totalCorrect = Number(statsRow?.total_correct ?? 0);
  const totalWrong = Number(statsRow?.total_wrong ?? 0);
  const totalTime = Number(statsRow?.total_time ?? 0);
  const totalAttempted = totalCorrect + totalWrong;
  const overallAccuracy =
    totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : 0;

  return (
      <div className="space-y-10">
        {/* Clean, Spacious Framed Hero Card */}
        <div className="gradient-frame-brand p-[2px] rounded-[36px] shadow-[0_24px_65px_-18px_rgba(229,169,60,0.22)] animate-reveal">
          <div className="soft-blush-card rounded-[34px] overflow-hidden">
            <div className="px-8 py-10 sm:px-12 sm:py-14 lg:px-16 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-7 space-y-7">
                <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-extrabold tracking-[-0.035em] leading-[1.06] text-[#F6EFE6]">
                  <span className="gradient-text-brand">Smart analysis</span>
                  <br />
                  for JEE Main
                  <br />
                  mastery
                </h1>

                <p className="text-[#B8A592] text-base leading-relaxed max-w-lg">
                  Select subjects, units, chapters, difficulty, and timer — practice at your pace
                  or run zero-repeat NTA mock tests with instant KaTeX solutions.
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <MagneticLink
                    href="/mock-test"
                    className="gradient-btn-brand px-7 py-3.5 rounded-2xl font-extrabold text-sm inline-flex items-center"
                  >
                    Start Mock Test
                  </MagneticLink>
                  <MagneticLink
                    href="/practice"
                    className="bg-[#211811] hover:bg-[#2B2017] border border-[#3E2D20] hover:border-[#E5A93C]/60 text-[#F6EFE6] px-7 py-3.5 rounded-2xl font-bold text-sm shadow-sm transition-colors"
                  >
                    Custom Practice
                  </MagneticLink>
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[#AB9884] pt-1">
                  <span>{qCount.toLocaleString()}+ Solved Questions</span>
                  <span>Unit &amp; Chapter Customizer</span>
                  <span>{pCount} Official PYQs</span>
                </div>
              </div>

              <div className="lg:col-span-5 flex justify-center lg:justify-end">
                <VelocityTiltCard className="w-full max-w-[340px] rounded-[30px] bg-[#120D09] text-[#F6EFE6] p-6 shadow-[0_28px_60px_-15px_rgba(0,0,0,0.85)] border border-[#3E2D20] space-y-5">
                  <div className="flex items-center justify-between text-xs text-[#AB9884]">
                    <span className="font-bold text-[#F6EFE6]">Live CBT Session</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#241B14] border border-[#E5A93C]/30 text-[11px] text-[#F4BE52] font-semibold">
                      +4 / -1
                    </span>
                  </div>

                  <div className="rounded-2xl bg-[#1A130D] border border-[#36271C] p-4">
                    <div className="flex items-end justify-between h-14 gap-1.5">
                      {[38, 65, 52, 88, 70, 95, 60, 82, 92, 54, 78, 86].map((h, i) => (
                        <span
                          key={i}
                          style={{
                            height: `${h}%`,
                            animationDelay: `${i * 150}ms`,
                          }}
                          className={`flex-1 rounded-full animate-bar-breathe ${
                            i % 3 === 0
                              ? "bg-[#E5A93C]"
                              : i % 3 === 1
                              ? "bg-[#CF6D28]"
                              : "bg-[#4A382A]"
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center justify-between mt-3.5 text-xs text-[#AB9884]">
                      <span className="font-mono text-[#F6EFE6]">02:45:19</span>
                      <span className="text-[#F4BE52] font-semibold">Zero-Repeat</span>
                    </div>
                  </div>

                  <div className="bg-[#211811] text-[#F6EFE6] rounded-2xl p-4 border border-[#3E2D20] space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold">Organic · Physical · Math</span>
                      <span className="px-2 py-0.5 rounded-full bg-[#38C993]/15 text-[#38C993] font-bold text-[10px]">
                        Solutions Ready
                      </span>
                    </div>
                    <p className="text-xs text-[#B8A592] leading-relaxed">
                      Unit-wise &amp; chapter-wise practice with instant KaTeX solutions and complete
                      analytics.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
                    <div className="rounded-xl bg-[#1A130D] border border-[#36271C] px-3.5 py-2.5">
                      <div className="text-[#AB9884] text-[11px]">Accuracy</div>
                      <div className="text-[#F6EFE6] font-bold text-sm mt-0.5">{overallAccuracy}%</div>
                    </div>
                    <div className="rounded-xl bg-[#1A130D] border border-[#36271C] px-3.5 py-2.5">
                      <div className="text-[#AB9884] text-[11px]">Solved</div>
                      <div className="text-[#38C993] font-bold text-sm mt-0.5">
                        {totalAttempted} Q
                      </div>
                    </div>
                  </div>
                </VelocityTiltCard>
              </div>
            </div>

            <div className="bg-[#120D09]/95 border-t border-[#36271C] px-8 sm:px-12 py-6 space-y-5">
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-[#AB9884]">
                <span className="font-semibold text-[#F6EFE6]">
                  {completedCount} Sessions · {totalAttempted} Solved · {overallAccuracy}% Accuracy ·{" "}
                  {Math.round(totalTime / 60)}m Logged
                </span>
                <Link
                  href="/reports"
                  className="text-[#F4BE52] hover:underline font-semibold ml-1"
                >
                  Open Reports
                </Link>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { href: "/practice", label: "Practice Studio" },
                  { href: "/mock-test", label: "NTA Mock CBT" },
                  { href: "/reports", label: "Deep Reports" },
                  { href: "/archive", label: `${pCount} PYQ PDFs` },
                ].map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="flex items-center justify-center py-3 px-4 rounded-xl bg-[#1A130D] hover:bg-[#241B14] border border-[#36271C] hover:border-[#E5A93C]/50 transition-all text-[#F6EFE6] font-bold text-sm"
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Recent Activity */}
        <div className="espresso-card rounded-3xl p-7 sm:p-8 animate-reveal-delay-1">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-bold text-[#F6EFE6] text-base">Recent Practice &amp; Mock Records</h2>
            <Link href="/reports" className="text-xs font-semibold text-[#F4BE52] hover:underline">
              Open Full Report Filter &rarr;
            </Link>
          </div>
          {recentSessions.length === 0 ? (
            <div className="text-center py-10 text-sm text-[#AB9884]">
              No sessions recorded yet. Start a Custom Practice or Mock Test above!
            </div>
          ) : (
            <div className="divide-y divide-[#36271C]/80">
              {recentSessions.map((s) => (
                <div
                  key={s.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#1E1610]/60 px-2 rounded-xl transition-colors"
                >
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          s.mode === "MOCK"
                            ? "bg-[#E5A93C]/15 text-[#F4BE52] border border-[#E5A93C]/30"
                            : "bg-[#CF6D28]/20 text-[#F7A36B] border border-[#CF6D28]/35"
                        }`}
                      >
                        {s.mode}
                      </span>
                      <span className="font-semibold text-sm text-[#F6EFE6]">{s.title}</span>
                      {s.status === "IN_PROGRESS" ? (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#E5A93C]/15 text-[#E5A93C]">
                          In Progress
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#38C993]/15 text-[#38C993]">
                          Completed
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#AB9884] mt-1.5">
                      {s.total_questions} Questions · {Math.round(s.time_taken_sec / 60)}m spent ·{" "}
                      {formatDateDisplay(s.started_at)}
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    {s.status === "COMPLETED" && (
                      <div className="text-right">
                        <div className="text-sm font-bold text-[#F6EFE6]">
                          {s.score}/{s.max_score}
                        </div>
                        <div className="text-xs text-[#AB9884]">{s.accuracy}% acc</div>
                      </div>
                    )}
                    {(() => {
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
                        <MagneticLink
                          href={resumeHref}
                          strength={6}
                          className="px-4 py-2 rounded-xl bg-[#241B14] border border-[#3E2D20] hover:border-[#E5A93C]/60 text-[#F6EFE6] text-xs font-bold transition-colors"
                        >
                          {s.status === "COMPLETED" ? "View Solutions" : "Resume"}
                        </MagneticLink>
                      );
                    })()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
  );
}
