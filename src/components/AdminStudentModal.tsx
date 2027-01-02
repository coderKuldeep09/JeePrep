"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { UserAvatar } from "./UserAvatar";

interface StudentDetailResponse {
  student: {
    id: number;
    student_uid?: string;
    name: string;
    email: string;
    role: string;
    is_active: boolean;
    target_exam: string;
    avatar_url?: string | null;
    created_at: string;
    last_login_at: string | null;
  };
  summary: {
    totalSessions: number;
    completedSessions: number;
    inProgressSessions: number;
    deletedByStudentCount: number;
    overallAccuracy: number;
    totalScore: number;
    totalMaxScore: number;
    totalCorrect: number;
    totalWrong: number;
    totalUnattempted: number;
    totalTimeSec: number;
    bookmarksCount: number;
    loginCount: number;
  };
  subjectBreakdown: Array<{
    subject: string;
    total: number;
    attempted: number;
    correct: number;
    wrong: number;
    accuracy: number;
    timeSec: number;
  }>;
  loginHistory: Array<{
    id: number;
    method: string;
    ip_address: string | null;
    user_agent: string | null;
    logged_in_at: string;
  }>;
  reports: Array<{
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
    user_deleted: boolean;
    user_deleted_at: string | null;
  }>;
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return rem > 0 ? `${m}m ${rem}s` : `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

export function AdminStudentModal({
  studentId,
  onClose,
  onInspectSession,
}: {
  studentId: number | null;
  onClose: () => void;
  onInspectSession: (sessionId: number) => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [data, setData] = useState<StudentDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [innerTab, setInnerTab] = useState<"reports" | "logins" | "subjects">("reports");

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!studentId) return;
    const count = Number(document.body.dataset.modalLockCount || "0") + 1;
    document.body.dataset.modalLockCount = String(count);
    document.body.style.overflow = "hidden";

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      const next = Math.max(0, Number(document.body.dataset.modalLockCount || "1") - 1);
      document.body.dataset.modalLockCount = String(next);
      if (next === 0) {
        document.body.style.overflow = "";
      }
      window.removeEventListener("keydown", onKey);
    };
  }, [studentId, onClose]);

  useEffect(() => {
    if (!studentId) {
      setData(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    setInnerTab("reports");

    fetch(`/api/admin/students/${studentId}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed loading student details");
        return json as StudentDetailResponse;
      })
      .then((json) => {
        if (!cancelled) setData(json);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed loading student");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [studentId]);

  if (!studentId || !mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[80] bg-[#0D0907] overflow-y-auto overscroll-y-contain">
      {/* Sticky Full-Width Top Header with Top-Right Close */}
      <div className="sticky top-0 z-10 bg-[#17110C]/95 backdrop-blur-md border-b border-[#36271C] px-4 sm:px-8 py-4">
        <div className="max-w-6xl mx-auto space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <UserAvatar
                name={data ? data.student.name : `Student ${studentId}`}
                avatarUrl={data?.student.avatar_url}
                size="md"
                className="ring-1 ring-[#E5A93C]/35"
              />
              <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#F4BE52]">
                Student Activity &amp; Preserved Reports
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#F6EFE6] mt-0.5 truncate">
                {data ? data.student.name : `Student #${studentId}`}
                {data?.student.student_uid && (
                  <span className="ml-2.5 align-middle px-2.5 py-0.5 rounded-full bg-[#241B14] border border-[#E5A93C]/40 font-mono text-xs font-bold text-[#F4BE52]">
                    {data.student.student_uid}
                  </span>
                )}
              </h2>
              {data && (
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#AB9884] mt-1">
                  <span className="truncate">{data.student.email}</span>
                  <span>·</span>
                  <span>{data.student.target_exam}</span>
                  <span>·</span>
                  <span
                    className={`font-bold ${
                      data.student.is_active ? "text-[#38C993]" : "text-[#EF6B63]"
                    }`}
                  >
                    {data.student.is_active ? "Active" : "Suspended"}
                  </span>
                  <span>·</span>
                  <span>Last Login: {formatDateTime(data.student.last_login_at)}</span>
                </div>
              )}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-[#241B14] border border-[#E5A93C]/50 hover:bg-[#E5A93C] text-[#F4BE52] hover:text-[#1A1008] text-xs font-extrabold transition-colors shrink-0"
            >
              Close
            </button>
          </div>

          {data && (
            <div className="flex flex-wrap gap-2">
              {[
                { id: "reports", label: `Test Reports (${data.reports.length})` },
                { id: "logins", label: `Login History (${data.loginHistory.length})` },
                { id: "subjects", label: "Subject Performance" },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setInnerTab(item.id as typeof innerTab)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors border ${
                    innerTab === item.id
                      ? "bg-[#E5A93C] text-[#1A1008] border-[#E5A93C]"
                      : "bg-[#120D09] text-[#D9C7B4] border-[#36271C] hover:border-[#E5A93C]/50"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Natural Full-Page Content Body */}
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 pb-16 space-y-5">
        {loading && (
          <div className="py-16 text-center text-sm text-[#AB9884]">
            Loading full student profile, login logs, and saved reports...
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-[#3A1614] border border-[#EF6B63]/50 px-4 py-3 text-xs font-bold text-[#FFD0CD]">
            {error}
          </div>
        )}

        {data && !loading && (
          <>
            {/* KPI Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              <div className="rounded-2xl bg-[#16100B] border border-[#36271C] p-4">
                <div className="text-[11px] text-[#AB9884]">Total Test Reports</div>
                <div className="text-xl font-extrabold text-[#F6EFE6] mt-0.5">
                  {data.summary.completedSessions} / {data.summary.totalSessions}
                </div>
                <div className="text-[11px] text-[#F4BE52] mt-0.5">
                  {data.summary.deletedByStudentCount} deleted by student (saved)
                </div>
              </div>
              <div className="rounded-2xl bg-[#16100B] border border-[#36271C] p-4">
                <div className="text-[11px] text-[#AB9884]">Overall Accuracy</div>
                <div className="text-xl font-extrabold text-[#38C993] mt-0.5">
                  {data.summary.overallAccuracy}%
                </div>
                <div className="text-[11px] text-[#8E7C6A] mt-0.5">
                  {data.summary.totalCorrect} right · {data.summary.totalWrong} wrong
                </div>
              </div>
              <div className="rounded-2xl bg-[#16100B] border border-[#36271C] p-4">
                <div className="text-[11px] text-[#AB9884]">Total Study Time</div>
                <div className="text-xl font-extrabold text-[#F6EFE6] mt-0.5">
                  {formatDuration(data.summary.totalTimeSec)}
                </div>
                <div className="text-[11px] text-[#8E7C6A] mt-0.5">
                  {data.summary.bookmarksCount} bookmarked Qs
                </div>
              </div>
              <div className="rounded-2xl bg-[#16100B] border border-[#36271C] p-4">
                <div className="text-[11px] text-[#AB9884]">Account Activity</div>
                <div className="text-xl font-extrabold text-[#F6EFE6] mt-0.5">
                  {data.summary.loginCount} Logins
                </div>
                <div className="text-[11px] text-[#8E7C6A] mt-0.5">
                  Joined {formatDateTime(data.student.created_at)}
                </div>
              </div>
            </div>

            {innerTab === "reports" && (
              <div className="space-y-3">
                {data.reports.length === 0 ? (
                  <div className="rounded-2xl bg-[#16100B] border border-[#36271C] py-10 text-center text-xs text-[#AB9884]">
                    This student has not started or submitted any tests yet.
                  </div>
                ) : (
                  data.reports.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-2xl bg-[#16100B] border border-[#36271C] hover:border-[#E5A93C]/50 p-4 sm:px-5 transition-colors grid grid-cols-1 lg:grid-cols-12 gap-3 items-center"
                    >
                      <div className="lg:col-span-5 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-[#241B14] border border-[#3E2D20] text-[10px] font-bold text-[#F4BE52]">
                            {r.mode}
                          </span>
                          <span className="text-[11px] font-mono text-[#8E7C6A]">#{r.id}</span>
                          {r.user_deleted ? (
                            <span className="px-2 py-0.5 rounded bg-[#3A1614] border border-[#EF6B63]/50 text-[10px] font-bold text-[#FFD0CD]">
                              Deleted by Student ({formatDateTime(r.user_deleted_at)})
                            </span>
                          ) : (
                            <span
                              className={`text-[10px] font-extrabold uppercase ${
                                r.status === "COMPLETED" ? "text-[#38C993]" : "text-[#F4BE52]"
                              }`}
                            >
                              {r.status}
                            </span>
                          )}
                        </div>
                        <div className="font-bold text-sm text-[#F6EFE6] truncate">{r.title}</div>
                        <div className="text-[11px] text-[#8E7C6A]">
                          {r.subjects.join(", ") || "Mixed"} · {r.total_questions} Questions
                        </div>
                      </div>

                      <div className="lg:col-span-3 text-xs text-[#AB9884] space-y-0.5">
                        <div className="font-semibold text-[#F6EFE6]">
                          {formatDateTime(r.completed_at || r.started_at)}
                        </div>
                        <div className="text-[11px] text-[#8E7C6A]">
                          Duration: {formatDuration(r.time_taken_sec)}
                        </div>
                      </div>

                      <div className="lg:col-span-2 text-xs space-y-0.5">
                        <div className="font-extrabold text-[#F4BE52]">
                          {r.score}/{r.max_score}{" "}
                          <span className="text-[11px] font-semibold text-[#AB9884]">
                            ({r.accuracy}%)
                          </span>
                        </div>
                        <div className="text-[11px]">
                          <span className="text-[#38C993] font-bold">+{r.correct_count}</span>
                          {" / "}
                          <span className="text-[#EF6B63] font-bold">-{r.wrong_count}</span>
                          {" / "}
                          <span className="text-[#8E7C6A]">{r.unattempted_count}</span>
                        </div>
                      </div>

                      <div className="lg:col-span-2 flex justify-start lg:justify-end">
                        <button
                          type="button"
                          onClick={() => onInspectSession(r.id)}
                          className="px-4 py-2 rounded-xl bg-[#241B14] border border-[#E5A93C]/50 text-[#F4BE52] hover:bg-[#2F231A] text-xs font-bold"
                        >
                          Full Report
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {innerTab === "logins" && (
              <div className="space-y-2.5">
                {data.loginHistory.length === 0 ? (
                  <div className="rounded-2xl bg-[#16100B] border border-[#36271C] p-6 text-xs text-[#AB9884]">
                    No login events recorded yet after audit activation. Last recorded login:{" "}
                    {formatDateTime(data.student.last_login_at)}
                  </div>
                ) : (
                  data.loginHistory.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-xl bg-[#16100B] border border-[#36271C] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-bold text-[#F6EFE6]">
                          {formatDateTime(log.logged_in_at)}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-[#241B14] border border-[#3E2D20] text-[10px] font-bold uppercase text-[#F4BE52]">
                          {log.method}
                        </span>
                        <span className="font-mono text-[#AB9884]">{log.ip_address || "—"}</span>
                      </div>
                      <div className="text-[11px] text-[#8E7C6A] max-w-xl truncate">
                        {log.user_agent || "—"}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {innerTab === "subjects" && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {data.subjectBreakdown.map((subj) => (
                  <div
                    key={subj.subject}
                    className="rounded-2xl bg-[#16100B] border border-[#36271C] p-5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-[#F6EFE6]">{subj.subject}</span>
                      <span className="text-xs font-extrabold text-[#F4BE52]">{subj.accuracy}%</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[#241B14] overflow-hidden">
                      <div
                        style={{ width: `${Math.min(100, Math.round(subj.accuracy))}%` }}
                        className="h-full rounded-full bg-gradient-to-r from-[#F2BE54] to-[#38C993]"
                      />
                    </div>
                    <div className="text-xs text-[#AB9884]">
                      Attempted: {subj.attempted} / {subj.total} · +{subj.correct} / -{subj.wrong}
                    </div>
                    <div className="text-[11px] text-[#8E7C6A]">
                      Time spent: {formatDuration(subj.timeSec)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
