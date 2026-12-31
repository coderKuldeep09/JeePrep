"use client";

import React, { useEffect, useState } from "react";

interface StudentDetailResponse {
  student: {
    id: number;
    name: string;
    email: string;
    role: string;
    is_active: boolean;
    target_exam: string;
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
  const [data, setData] = useState<StudentDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [innerTab, setInnerTab] = useState<"reports" | "logins" | "subjects">("reports");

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

  if (!studentId) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="espresso-card rounded-3xl p-5 sm:p-6 w-full max-w-5xl max-h-[90vh] overflow-y-auto space-y-5 border border-[#3E2D20]">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#36271C] pb-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#F4BE52]">
              Student Activity &amp; Preserved Reports
            </div>
            <h2 className="text-xl font-extrabold text-[#F6EFE6] mt-0.5">
              {data ? data.student.name : `Student #${studentId}`}
            </h2>
            {data && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#AB9884] mt-1">
                <span>{data.student.email}</span>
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
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-xl bg-[#241B14] border border-[#3E2D20] hover:border-[#E5A93C]/50 text-xs font-bold text-[#F6EFE6]"
          >
            Close
          </button>
        </div>

        {loading && (
          <div className="py-10 text-center text-xs text-[#AB9884]">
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
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-[#140E0A] border border-[#36271C] p-3.5">
                <div className="text-[11px] text-[#AB9884]">Total Test Reports</div>
                <div className="text-lg font-extrabold text-[#F6EFE6] mt-0.5">
                  {data.summary.completedSessions} / {data.summary.totalSessions}
                </div>
                <div className="text-[11px] text-[#F4BE52]">
                  {data.summary.deletedByStudentCount} deleted by student (saved)
                </div>
              </div>
              <div className="rounded-2xl bg-[#140E0A] border border-[#36271C] p-3.5">
                <div className="text-[11px] text-[#AB9884]">Overall Accuracy</div>
                <div className="text-lg font-extrabold text-[#38C993] mt-0.5">
                  {data.summary.overallAccuracy}%
                </div>
                <div className="text-[11px] text-[#8E7C6A]">
                  {data.summary.totalCorrect} right · {data.summary.totalWrong} wrong
                </div>
              </div>
              <div className="rounded-2xl bg-[#140E0A] border border-[#36271C] p-3.5">
                <div className="text-[11px] text-[#AB9884]">Total Study Time</div>
                <div className="text-lg font-extrabold text-[#F6EFE6] mt-0.5">
                  {formatDuration(data.summary.totalTimeSec)}
                </div>
                <div className="text-[11px] text-[#8E7C6A]">
                  {data.summary.bookmarksCount} bookmarked Qs
                </div>
              </div>
              <div className="rounded-2xl bg-[#140E0A] border border-[#36271C] p-3.5">
                <div className="text-[11px] text-[#AB9884]">Account Activity</div>
                <div className="text-lg font-extrabold text-[#F6EFE6] mt-0.5">
                  {data.summary.loginCount} Logins
                </div>
                <div className="text-[11px] text-[#8E7C6A]">
                  Joined {formatDateTime(data.student.created_at)}
                </div>
              </div>
            </div>

            {/* Sub-tabs */}
            <div className="flex flex-wrap gap-2 border-b border-[#36271C] pb-3">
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
                      : "bg-[#140E0A] text-[#D9C7B4] border-[#36271C] hover:border-[#E5A93C]/50"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {innerTab === "reports" && (
              <div className="overflow-x-auto">
                {data.reports.length === 0 ? (
                  <p className="text-xs text-[#AB9884] py-4">
                    This student has not started or submitted any tests yet.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="text-[#AB9884] border-b border-[#36271C]">
                      <tr>
                        <th className="py-2 pr-3">Date &amp; Time</th>
                        <th className="py-2 pr-3">Test Title</th>
                        <th className="py-2 pr-3">Mode</th>
                        <th className="py-2 pr-3">Score</th>
                        <th className="py-2 pr-3">Stats (C / W / S)</th>
                        <th className="py-2 pr-3">Visibility</th>
                        <th className="py-2 text-right">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#2B1F16]">
                      {data.reports.map((r) => (
                        <tr key={r.id}>
                          <td className="py-2.5 pr-3 whitespace-nowrap text-[#AB9884]">
                            <div>{formatDateTime(r.completed_at || r.started_at)}</div>
                            <div className="text-[10px] text-[#7B6958]">
                              Duration: {formatDuration(r.time_taken_sec)}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="font-semibold text-[#F6EFE6]">{r.title}</div>
                            <div className="text-[10px] text-[#8E7C6A]">
                              #{r.id} · {r.subjects.join(", ") || "Mixed"}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3">
                            <span className="px-2 py-0.5 rounded bg-[#241B14] border border-[#3E2D20] text-[10px] font-bold">
                              {r.mode}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 whitespace-nowrap">
                            <span className="font-extrabold text-[#F4BE52]">
                              {r.score}/{r.max_score}
                            </span>
                            <div className="text-[10px] text-[#AB9884]">{r.accuracy}% acc</div>
                          </td>
                          <td className="py-2.5 pr-3 whitespace-nowrap">
                            <span className="text-[#38C993] font-bold">+{r.correct_count}</span>
                            {" / "}
                            <span className="text-[#EF6B63] font-bold">-{r.wrong_count}</span>
                            {" / "}
                            <span className="text-[#8E7C6A]">{r.unattempted_count}</span>
                          </td>
                          <td className="py-2.5 pr-3 whitespace-nowrap">
                            {r.user_deleted ? (
                              <div>
                                <span className="px-2 py-0.5 rounded bg-[#3A1614] border border-[#EF6B63]/50 text-[10px] font-bold text-[#FFD0CD]">
                                  Deleted by Student
                                </span>
                                <div className="text-[10px] text-[#8E7C6A] mt-0.5">
                                  {formatDateTime(r.user_deleted_at)}
                                </div>
                              </div>
                            ) : (
                              <span
                                className={`text-[11px] font-bold ${
                                  r.status === "COMPLETED" ? "text-[#38C993]" : "text-[#F4BE52]"
                                }`}
                              >
                                {r.status}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onInspectSession(r.id)}
                              className="px-3 py-1 rounded-lg bg-[#241B14] border border-[#E5A93C]/50 text-[#F4BE52] hover:bg-[#2F231A] font-bold"
                            >
                              Full Report
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {innerTab === "logins" && (
              <div className="overflow-x-auto">
                {data.loginHistory.length === 0 ? (
                  <p className="text-xs text-[#AB9884] py-4">
                    No login events recorded yet after audit activation. Last recorded login:{" "}
                    {formatDateTime(data.student.last_login_at)}
                  </p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="text-[#AB9884] border-b border-[#36271C]">
                      <tr>
                        <th className="py-2 pr-3">Date &amp; Time</th>
                        <th className="py-2 pr-3">Method</th>
                        <th className="py-2 pr-3">IP Address</th>
                        <th className="py-2">Device / Browser</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#2B1F16]">
                      {data.loginHistory.map((log) => (
                        <tr key={log.id}>
                          <td className="py-2.5 pr-3 whitespace-nowrap text-[#F6EFE6] font-semibold">
                            {formatDateTime(log.logged_in_at)}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span className="px-2 py-0.5 rounded bg-[#241B14] border border-[#3E2D20] text-[10px] font-bold uppercase text-[#F4BE52]">
                              {log.method}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-[#AB9884]">
                            {log.ip_address || "—"}
                          </td>
                          <td className="py-2.5 text-[#8E7C6A] max-w-md truncate">
                            {log.user_agent || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {innerTab === "subjects" && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {data.subjectBreakdown.map((subj) => (
                  <div
                    key={subj.subject}
                    className="rounded-2xl bg-[#140E0A] border border-[#36271C] p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-[#F6EFE6]">{subj.subject}</span>
                      <span className="text-xs font-extrabold text-[#F4BE52]">{subj.accuracy}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#241B14] overflow-hidden">
                      <div
                        style={{ width: `${Math.min(100, Math.round(subj.accuracy))}%` }}
                        className="h-full rounded-full bg-gradient-to-r from-[#F2BE54] to-[#38C993]"
                      />
                    </div>
                    <div className="text-[11px] text-[#AB9884]">
                      Attempted: {subj.attempted} / {subj.total} · +{subj.correct} / -{subj.wrong}
                    </div>
                    <div className="text-[10px] text-[#8E7C6A]">
                      Time spent: {formatDuration(subj.timeSec)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
