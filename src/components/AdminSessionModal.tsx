"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import type { Question } from "@/types";

const MathText = dynamic(() => import("./MathText").then((m) => m.MathText), {
  ssr: false,
  loading: () => <span className="text-xs text-[#AB9884]">Rendering LaTeX...</span>,
});

interface AdminSessionDetailResponse {
  session: {
    id: number;
    user_id: number;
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
  };
  student: {
    id: number;
    name: string;
    email: string;
    target_exam: string;
  };
  attempts: Array<{
    id: number;
    question_id: number;
    question_order: number;
    user_answer: string | null;
    is_correct: boolean | null;
    marks_awarded: number;
    time_spent_sec: number;
    question: Question;
  }>;
  omrDetails: {
    omrSheet?: Array<{
      qNum: number;
      subject: string;
      userAnswer?: string | null;
      officialKey?: string | null;
      status: string;
      marks: number;
    }>;
  } | null;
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

export function AdminSessionModal({
  sessionId,
  onClose,
  onOpenStudent,
}: {
  sessionId: number | null;
  onClose: () => void;
  onOpenStudent: (studentId: number) => void;
}) {
  const [data, setData] = useState<AdminSessionDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionId) {
      setData(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(`/api/admin/sessions/${sessionId}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed loading test report");
        return json as AdminSessionDetailResponse;
      })
      .then((json) => {
        if (!cancelled) setData(json);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed loading session");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  if (!sessionId) return null;

  const formatOptionLabel = (q: Question, val: string | null | undefined) => {
    if (val === null || val === undefined || val.trim() === "") return "Unattempted";
    if (q.type === "MCQ" && q.options) {
      const idx = Number(val);
      if (Number.isInteger(idx) && q.options[idx] !== undefined) {
        return `(${String.fromCharCode(65 + idx)})`;
      }
    }
    return val;
  };

  return (
    <div className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="espresso-card rounded-3xl p-5 sm:p-6 w-full max-w-5xl max-h-[90vh] overflow-y-auto space-y-5 border border-[#3E2D20]">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#36271C] pb-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#F4BE52]">
              Admin Full Report Inspector · Session #{sessionId}
            </div>
            <h2 className="text-xl font-extrabold text-[#F6EFE6] mt-0.5">
              {data ? data.session.title : "Loading report..."}
            </h2>
            {data && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#AB9884] mt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenStudent(data.student.id);
                  }}
                  className="text-[#F4BE52] hover:underline font-bold"
                >
                  {data.student.name} ({data.student.email})
                </button>
                <span>·</span>
                <span>{data.session.mode}</span>
                <span>·</span>
                <span>Started: {formatDateTime(data.session.started_at)}</span>
                {data.session.completed_at && (
                  <>
                    <span>·</span>
                    <span>Submitted: {formatDateTime(data.session.completed_at)}</span>
                  </>
                )}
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
            Loading question-by-question answers and OMR breakdown...
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-[#3A1614] border border-[#EF6B63]/50 px-4 py-3 text-xs font-bold text-[#FFD0CD]">
            {error}
          </div>
        )}

        {data && !loading && (
          <>
            {data.session.user_deleted && (
              <div className="rounded-2xl bg-[#3A1614]/80 border border-[#EF6B63]/50 px-4 py-3 text-xs font-bold text-[#FFD0CD]">
                This report was deleted by the student on{" "}
                {formatDateTime(data.session.user_deleted_at)} — preserved permanently for admin review.
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                { label: "Score", val: `${data.session.score} / ${data.session.max_score}`, color: "text-[#F4BE52]" },
                { label: "Accuracy", val: `${Math.round(data.session.accuracy)}%`, color: "text-[#38C993]" },
                { label: "Correct", val: String(data.session.correct_count), color: "text-[#38C993]" },
                { label: "Wrong", val: String(data.session.wrong_count), color: "text-[#EF6B63]" },
                { label: "Skipped", val: String(data.session.unattempted_count), color: "text-[#AB9884]" },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl bg-[#140E0A] border border-[#36271C] p-3"
                >
                  <div className="text-[11px] text-[#AB9884]">{stat.label}</div>
                  <div className={`text-lg font-extrabold mt-0.5 ${stat.color}`}>{stat.val}</div>
                </div>
              ))}
            </div>

            {data.omrDetails?.omrSheet && data.omrDetails.omrSheet.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-[#F6EFE6]">
                  CBT Paper OMR Sheet ({data.omrDetails.omrSheet.length} Questions)
                </h3>
                <div className="overflow-x-auto rounded-2xl border border-[#36271C]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#1A120D] text-[#AB9884] border-b border-[#36271C]">
                      <tr>
                        <th className="py-2 px-3">Q#</th>
                        <th className="py-2 px-3">Subject</th>
                        <th className="py-2 px-3">Student Answer</th>
                        <th className="py-2 px-3">Official Key</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3 text-right">Marks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#2B1F16] bg-[#140E0A]">
                      {data.omrDetails.omrSheet.map((row) => (
                        <tr key={row.qNum}>
                          <td className="py-2 px-3 font-mono font-bold">Q{row.qNum}</td>
                          <td className="py-2 px-3">{row.subject}</td>
                          <td className="py-2 px-3 font-bold text-[#F6EFE6]">
                            {row.userAnswer || "—"}
                          </td>
                          <td className="py-2 px-3 text-[#38C993] font-bold">
                            {row.officialKey || "—"}
                          </td>
                          <td className="py-2 px-3 uppercase text-[10px] font-bold">
                            {row.status}
                          </td>
                          <td className="py-2 px-3 text-right font-mono">{row.marks}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {data.attempts.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-[#F6EFE6]">
                  Question-by-Question Breakdown ({data.attempts.length} Questions)
                </h3>
                <div className="space-y-3">
                  {data.attempts.map((a) => (
                    <div
                      key={a.id}
                      className="rounded-2xl bg-[#140E0A] border border-[#36271C] p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-extrabold text-[#F4BE52]">
                            Q{a.question_order}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-[#241B14] text-[#D9C7B4] font-semibold">
                            {a.question.subject} · {a.question.chapter}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 font-bold">
                          <span className="text-[#AB9884]">{a.time_spent_sec}s</span>
                          {a.is_correct === true && (
                            <span className="text-[#38C993]">+{a.marks_awarded} Correct</span>
                          )}
                          {a.is_correct === false && (
                            <span className="text-[#EF6B63]">{a.marks_awarded} Wrong</span>
                          )}
                          {a.is_correct === null && (
                            <span className="text-[#8E7C6A]">Skipped (0)</span>
                          )}
                        </div>
                      </div>
                      <div className="text-xs text-[#F6EFE6] leading-relaxed">
                        <MathText text={a.question.question_text} />
                      </div>
                      <div className="flex flex-wrap gap-4 text-[11px] pt-1 border-t border-[#261B13]">
                        <span>
                          Student Answer:{" "}
                          <strong className="text-[#F6EFE6]">
                            {formatOptionLabel(a.question, a.user_answer)}
                          </strong>
                        </span>
                        <span>
                          Official Answer:{" "}
                          <strong className="text-[#38C993]">
                            {formatOptionLabel(a.question, a.question.correct_answer)}
                          </strong>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
