"use client";

import React, { useState } from "react";
import { MagneticButton, SkeletonHandoff } from "./MotionPrimitives";
import { UserAvatar } from "./UserAvatar";

interface PeerLookupResponse {
  student: {
    student_uid: string;
    name: string;
    target_exam: string;
    avatar_url?: string | null;
    role: "student" | "admin";
    memberSince: string;
    isSelf: boolean;
  };
  overview: {
    totalSessions: number;
    completedSessions: number;
    totalSolved: number;
    totalCorrect: number;
    totalWrong: number;
    overallAccuracy: number;
    avgScorePercent: number;
    totalTimeSec: number;
  };
  bySubject: Array<{
    subject: string;
    attempted: number;
    correct: number;
    wrong: number;
    marks: number;
    accuracy: number;
    timeSec: number;
  }>;
  recentReports: Array<{
    id: number;
    mode: string;
    title: string;
    subjects: string[];
    total_questions: number;
    time_taken_sec: number;
    status: string;
    score: number;
    max_score: number;
    correct_count: number;
    wrong_count: number;
    unattempted_count: number;
    accuracy: number;
    started_at: string;
    completed_at: string | null;
  }>;
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

export function PeerReportLookup({ currentUserUid }: { currentUserUid?: string }) {
  const [uidInput, setUidInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PeerLookupResponse | null>(null);

  async function runLookup(rawUid: string) {
    const trimmed = rawUid.trim();
    if (!trimmed) {
      setError("Enter a Unique Student ID (e.g. JP-100001).");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/students/lookup?uid=${encodeURIComponent(trimmed)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setResult(null);
        setError(data.error || "Unable to find student reports.");
        return;
      }
      setResult(data as PeerLookupResponse);
    } catch {
      setError("Network error while looking up student reports.");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void runLookup(uidInput);
  }

  return (
    <div className="space-y-5">
      <div className="espresso-card rounded-3xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-[#F6EFE6]">
              Check Another Student&apos;s Reports (By Unique ID)
            </h2>
            <p className="text-xs text-[#AB9884] mt-1">
              Enter any student&apos;s Unique Student ID (for example{" "}
              <code className="text-[#F4BE52] font-mono">JP-482910</code>) to view their mock
              scores, subject accuracy, and test history.
            </p>
          </div>
          {currentUserUid && (
            <button
              type="button"
              onClick={() => {
                setUidInput(currentUserUid);
                void runLookup(currentUserUid);
              }}
              className="px-3.5 py-2 rounded-xl bg-[#211811] border border-[#3E2D20] hover:border-[#E5A93C]/60 text-xs font-bold text-[#F4BE52]"
            >
              Preview My ID ({currentUserUid})
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={uidInput}
            onChange={(e) => setUidInput(e.target.value.toUpperCase())}
            placeholder="Enter Unique Student ID (e.g. JP-100001)"
            className="flex-1 px-4 py-2.5 rounded-xl bg-[#120D09] border border-[#3E2D20] focus:border-[#E5A93C] text-sm font-mono font-bold tracking-wider text-[#F6EFE6] placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-[#7B6958] outline-none transition-colors"
          />
          <MagneticButton
            type="submit"
            disabled={loading}
            strength={6}
            className="gradient-btn-brand px-6 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold disabled:opacity-60 shrink-0"
          >
            {loading ? "Checking..." : "View Student Reports"}
          </MagneticButton>
        </form>

        {error && (
          <div className="rounded-xl bg-[#3A1614]/80 border border-[#EF6B63]/50 px-4 py-3 text-xs font-medium text-[#FFD0CD]">
            {error}
          </div>
        )}
      </div>

      {loading && (
        <div className="space-y-3">
          <SkeletonHandoff lines={3} />
          <SkeletonHandoff lines={3} />
        </div>
      )}

      {!loading && result && (
        <div className="space-y-5 animate-handoff-enter">
          {/* Student Banner */}
          <div className="gradient-frame-brand p-[2px] rounded-3xl">
            <div className="soft-blush-card rounded-[22px] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <UserAvatar
                  name={result.student.name}
                  avatarUrl={result.student.avatar_url}
                  size="md"
                  className="ring-1 ring-[#E5A93C]/35 shadow"
                />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-extrabold text-[#F6EFE6]">
                      {result.student.name}
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#241B14] border border-[#E5A93C]/40 font-mono text-xs font-bold text-[#F4BE52]">
                      {result.student.student_uid}
                    </span>
                    {result.student.isSelf && (
                      <span className="px-2 py-0.5 rounded-full bg-[#132920] border border-[#38C993]/40 text-[10px] font-bold text-[#9CF2CF]">
                        Your Profile
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#AB9884] mt-1">
                    {result.student.target_exam} · Joined{" "}
                    {new Date(result.student.memberSince).toLocaleDateString("en-IN", {
                      month: "short",
                      year: "numeric",
                    })}
                  </div>
                </div>
              </div>

              <div className="text-right">
                <div className="text-[11px] uppercase tracking-wider text-[#AB9884] font-semibold">
                  Avg Score
                </div>
                <div className="text-2xl font-extrabold text-[#38C993]">
                  {result.overview.avgScorePercent}%
                </div>
              </div>
            </div>
          </div>

          {/* Overview KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            {[
              {
                label: "Completed Tests",
                value: `${result.overview.completedSessions}`,
                sub: `${result.overview.totalSessions} total started`,
                color: "text-[#F6EFE6]",
              },
              {
                label: "Overall Accuracy",
                value: `${result.overview.overallAccuracy}%`,
                sub: `${result.overview.totalCorrect} right · ${result.overview.totalWrong} wrong`,
                color: "text-[#38C993]",
              },
              {
                label: "Questions Solved",
                value: `${result.overview.totalSolved}`,
                sub: "Attempted questions",
                color: "text-[#F4BE52]",
              },
              {
                label: "Practice Time",
                value: formatDuration(result.overview.totalTimeSec),
                sub: "Logged across tests",
                color: "text-[#F6EFE6]",
              },
            ].map((kpi) => (
              <div key={kpi.label} className="espresso-card rounded-2xl p-4 space-y-1">
                <div className="text-[11px] font-semibold text-[#AB9884]">{kpi.label}</div>
                <div className={`text-xl font-extrabold ${kpi.color}`}>{kpi.value}</div>
                <div className="text-[11px] text-[#8E7C6A]">{kpi.sub}</div>
              </div>
            ))}
          </div>

          {/* Subject Breakdown */}
          <div className="espresso-card rounded-2xl p-5 space-y-4">
            <h4 className="text-sm font-bold text-[#F6EFE6]">Subject-Wise Performance</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {result.bySubject.map((s) => (
                <div
                  key={s.subject}
                  className="rounded-xl bg-[#140E0A] border border-[#2F2117] p-4 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#F6EFE6]">{s.subject}</span>
                    <span className="font-bold text-[#F4BE52]">{s.accuracy}% acc</span>
                  </div>
                  <div className="h-2 rounded-full bg-[#241B14] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#CF6D28] via-[#E5A93C] to-[#F7CA63]"
                      style={{ width: `${Math.min(100, Math.max(0, s.accuracy))}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-[#AB9884]">
                    <span>
                      +{s.correct} / -{s.wrong} ({s.attempted} Qs)
                    </span>
                    <span className="font-semibold text-[#D9C7B4]">
                      {Math.round(s.marks)} marks
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Recent Reports List */}
          <div className="espresso-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-[#F6EFE6]">
                Test History ({result.recentReports.length})
              </h4>
            </div>
            {result.recentReports.length === 0 ? (
              <p className="text-xs text-[#AB9884] py-4 text-center">
                No test reports recorded by this student yet.
              </p>
            ) : (
              <div className="divide-y divide-[#36271C]/70">
                {result.recentReports.map((r) => (
                  <div
                    key={r.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            r.mode === "MOCK"
                              ? "bg-[#E5A93C]/15 text-[#F4BE52]"
                              : "bg-[#CF6D28]/20 text-[#F7A36B]"
                          }`}
                        >
                          {r.mode}
                        </span>
                        <span className="font-semibold text-sm text-[#F6EFE6]">{r.title}</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            r.status === "COMPLETED"
                              ? "bg-[#38C993]/15 text-[#38C993]"
                              : "bg-[#E5A93C]/15 text-[#F4BE52]"
                          }`}
                        >
                          {r.status === "COMPLETED" ? "Completed" : "In Progress"}
                        </span>
                      </div>
                      <div className="text-xs text-[#AB9884]">
                        {r.subjects.join(", ")} · {r.total_questions} Qs ·{" "}
                        {formatDuration(r.time_taken_sec)} ·{" "}
                        {new Date(
                          r.started_at.includes("T")
                            ? r.started_at
                            : r.started_at.replace(" ", "T") + "Z"
                        ).toLocaleString()}
                      </div>
                    </div>

                    {r.status === "COMPLETED" && (
                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                        <div className="text-sm font-extrabold text-[#F6EFE6]">
                          {r.score}/{r.max_score}
                        </div>
                        <div className="text-xs font-semibold text-[#38C993]">
                          {r.accuracy}% acc · +{r.correct_count} / -{r.wrong_count}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
