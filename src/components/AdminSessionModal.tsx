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
  const [filter, setFilter] = useState<"ALL" | "CORRECT" | "WRONG" | "SKIPPED">("ALL");

  useEffect(() => {
    if (!sessionId) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [sessionId, onClose]);

  useEffect(() => {
    if (!sessionId) {
      setData(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    setFilter("ALL");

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

  const filteredAttempts = (data?.attempts ?? []).filter((a) => {
    if (filter === "CORRECT") return a.is_correct === true;
    if (filter === "WRONG") return a.is_correct === false;
    if (filter === "SKIPPED") return a.is_correct === null;
    return true;
  });

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-hidden"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="espresso-card rounded-3xl w-full max-w-5xl h-[88vh] max-h-[840px] flex flex-col overflow-hidden border border-[#3E2D20] shadow-2xl"
      >
        {/* Sticky Top Header */}
        <div className="shrink-0 bg-[#17110C]/95 border-b border-[#36271C] px-5 sm:px-6 pt-5 pb-3.5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#F4BE52]">
                Admin Full Report Inspector · Session #{sessionId}
              </div>
              <h2 className="text-xl font-extrabold text-[#F6EFE6] mt-0.5 truncate">
                {data ? data.session.title : "Loading report..."}
              </h2>
              {data && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#AB9884] mt-1">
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
              className="px-3.5 py-1.5 rounded-xl bg-[#241B14] border border-[#3E2D20] hover:border-[#E5A93C]/50 text-xs font-bold text-[#F6EFE6] shrink-0"
            >
              Close
            </button>
          </div>
        </div>

        {/* Smooth Single Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-4 space-y-5">
          {loading && (
            <div className="py-12 text-center text-xs text-[#AB9884]">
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
                <div className="space-y-2.5">
                  <h3 className="text-sm font-bold text-[#F6EFE6]">
                    CBT Paper OMR Sheet ({data.omrDetails.omrSheet.length} Questions)
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
                    {data.omrDetails.omrSheet.map((row) => (
                      <div
                        key={row.qNum}
                        className="rounded-xl bg-[#140E0A] border border-[#36271C] p-2.5 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-[#F4BE52]">Q{row.qNum}</span>
                          <span className="text-[10px] text-[#8E7C6A]">{row.subject.slice(0, 4)}</span>
                        </div>
                        <div className="text-[11px]">
                          You: <strong className="text-[#F6EFE6]">{row.userAnswer || "—"}</strong> · Key:{" "}
                          <strong className="text-[#38C993]">{row.officialKey || "—"}</strong>
                        </div>
                        <div className="text-[10px] uppercase font-bold text-[#AB9884]">
                          {row.status} ({row.marks > 0 ? `+${row.marks}` : row.marks})
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {data.attempts.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#F6EFE6]">
                      Question-by-Question Breakdown ({filteredAttempts.length} of {data.attempts.length})
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: "ALL", label: `All (${data.attempts.length})` },
                          { id: "CORRECT", label: `Correct (${data.session.correct_count})` },
                          { id: "WRONG", label: `Wrong (${data.session.wrong_count})` },
                          { id: "SKIPPED", label: `Skipped (${data.session.unattempted_count})` },
                        ] as const
                      ).map((pill) => (
                        <button
                          key={pill.id}
                          type="button"
                          onClick={() => setFilter(pill.id)}
                          className={`px-3 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                            filter === pill.id
                              ? "bg-[#E5A93C] text-[#1A1008] border-[#E5A93C]"
                              : "bg-[#140E0A] text-[#D9C7B4] border-[#36271C] hover:border-[#E5A93C]/50"
                          }`}
                        >
                          {pill.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3">
                    {filteredAttempts.map((a) => (
                      <div
                        key={a.id}
                        className="rounded-2xl bg-[#140E0A] border border-[#36271C] p-4 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <div className="flex flex-wrap items-center gap-2">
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
                        <div className="text-xs sm:text-sm text-[#F6EFE6] leading-relaxed">
                          <MathText text={a.question.question_text} />
                        </div>
                        <div className="flex flex-wrap gap-4 text-[11px] pt-2 border-t border-[#261B13]">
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
    </div>
  );
}
