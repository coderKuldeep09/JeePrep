"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MathText } from "./MathText";
import {
  HoldConfirmButton,
  LiquidBookmarkButton,
  SkeletonHandoff,
  TabPillGlide,
} from "./MotionPrimitives";
import {
  findSessionInBrowserBackup,
  readBrowserBackup,
  restoreBackupToServer,
  syncBackupToBrowser,
} from "@/lib/local-backup";
import type { Question, SessionAttempt, Subject, TestSession } from "@/types";

interface OmrDetails {
  label?: string;
  paperId?: number;
  pdfUrl?: string;
  answerKeyPdfUrl?: string;
  subjectBreakdown?: Record<
    Subject,
    { total: number; attempted: number; correct: number; wrong: number; marks: number }
  > | null;
  omrSheet?: Array<{
    qNum: number;
    subject: Subject;
    userAnswer: string | null;
    officialKey: string | null;
    status: "correct" | "wrong" | "attempted" | "skipped";
    marks: number;
  }> | null;
}

interface OmrSolvedPayload {
  qNum: number;
  pageNum: number;
  pdfQuestionText: string;
  officialKey: string | null;
  matchedQuestion: Question | null;
  hasRichSolution: boolean;
  questionsPdfUrl?: string;
  answerKeyPdfUrl?: string;
}

function hasFullSolutionSteps(sol?: string | null): boolean {
  if (!sol) return false;
  const trimmed = sol.trim();
  return trimmed.length >= 35 && !/^\s*Official\s+.*Answer\s+Key:/i.test(trimmed);
}

function formatKeyLabel(rawKey?: string | null): string {
  if (!rawKey) return "Check Official Key";
  const k = rawKey.trim().toUpperCase();
  if (k === "1" || k === "A") return "A (1)";
  if (k === "2" || k === "B") return "B (2)";
  if (k === "3" || k === "C") return "C (3)";
  if (k === "4" || k === "D") return "D (4)";
  return k;
}

interface SessionRunnerProps {
  sessionId: number;
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function SessionRunner({ sessionId }: SessionRunnerProps) {
  const router = useRouter();
  const [session, setSession] = useState<TestSession | null>(null);
  const [attempts, setAttempts] = useState<SessionAttempt[]>([]);
  const [omrDetails, setOmrDetails] = useState<OmrDetails | null>(null);
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<number>>(new Set());
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Timers
  const [elapsedSec, setElapsedSec] = useState(0);
  const elapsedRef = useRef(0);
  const questionStartRef = useRef<number>(Date.now());

  // UI states
  const [subjectFilter, setSubjectFilter] = useState<string>("All");
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);

  // Completed review filters & View Sol toggles
  const [reviewStatusFilter, setReviewStatusFilter] = useState<string>("All");
  const [reviewSubjectFilter, setReviewSubjectFilter] = useState<string>("All");
  const [reviewDifficultyFilter, setReviewDifficultyFilter] = useState<string>("All");
  const [openAttemptSolIds, setOpenAttemptSolIds] = useState<Set<number>>(new Set());
  const [openOmrSolQNum, setOpenOmrSolQNum] = useState<number | null>(null);
  const [omrSolByQNum, setOmrSolByQNum] = useState<Record<number, OmrSolvedPayload>>({});
  const [omrSolAutoLoading, setOmrSolAutoLoading] = useState(false);
  const [omrSolSearch, setOmrSolSearch] = useState("");
  const [omrSolMatches, setOmrSolMatches] = useState<Question[]>([]);
  const [omrSolLoading, setOmrSolLoading] = useState(false);
  const [omrPdfInline, setOmrPdfInline] = useState(false);

  const loadSession = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/sessions/${sessionId}`);
      const data = await res.json();
      if (!res.ok) {
        // Fallback to personal browser backup (handles Vercel ephemeral /tmp or cross-container restarts)
        const fallback = findSessionInBrowserBackup(sessionId);
        if (fallback) {
          setSession(fallback.session);
          setAttempts(fallback.attempts);
          setOmrDetails(fallback.omrDetails ?? null);
          setElapsedSec(fallback.session.time_taken_sec ?? 0);
          elapsedRef.current = fallback.session.time_taken_sec ?? 0;
          questionStartRef.current = Date.now();
          setError(null);
          setLoading(false);
          const fullBackup = readBrowserBackup();
          if (fullBackup) void restoreBackupToServer(fullBackup);
          return;
        }
        setError(data.error || "Session not found");
        setLoading(false);
        return;
      }
      setSession(data.session);
      setAttempts(data.attempts);
      setOmrDetails(data.omrDetails ?? null);
      setBookmarkedIds(new Set(data.bookmarkedIds ?? []));
      setElapsedSec(data.session.time_taken_sec ?? 0);
      elapsedRef.current = data.session.time_taken_sec ?? 0;
      questionStartRef.current = Date.now();
      setLoading(false);
    } catch {
      const fallback = findSessionInBrowserBackup(sessionId);
      if (fallback) {
        setSession(fallback.session);
        setAttempts(fallback.attempts);
        setOmrDetails(fallback.omrDetails ?? null);
        setElapsedSec(fallback.session.time_taken_sec ?? 0);
        setError(null);
        setLoading(false);
        return;
      }
      setError("Network error loading session");
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  function toggleAttemptSolution(attemptId: number) {
    setOpenAttemptSolIds((prev) => {
      const next = new Set(prev);
      if (next.has(attemptId)) next.delete(attemptId);
      else next.add(attemptId);
      return next;
    });
  }

  async function fetchOmrSolvedMatch(subject: Subject, searchText: string) {
    if (!searchText.trim()) {
      setOmrSolMatches([]);
      return;
    }
    setOmrSolLoading(true);
    try {
      const yearMatch = omrDetails?.label?.match(/(\d{4})/);
      const params = new URLSearchParams({ subject, search: searchText.trim() });
      if (yearMatch) params.set("year", yearMatch[1]);
      const res = await fetch(`/api/questions?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setOmrSolMatches((data.questions ?? []).slice(0, 1));
      }
    } catch {
      setOmrSolMatches([]);
    } finally {
      setOmrSolLoading(false);
    }
  }

  async function handleToggleOmrSol(qNum: number, subject: Subject) {
    if (openOmrSolQNum === qNum) {
      setOpenOmrSolQNum(null);
      return;
    }
    setOpenOmrSolQNum(qNum);
    setOmrSolSearch("");
    setOmrSolMatches([]);
    setOmrPdfInline(false);

    if (!omrSolByQNum[qNum] && omrDetails?.paperId) {
      setOmrSolAutoLoading(true);
      try {
        const res = await fetch(
          `/api/pyq-papers/${omrDetails.paperId}/question-solution?qNum=${qNum}&subject=${encodeURIComponent(
            subject
          )}`
        );
        if (res.ok) {
          const data = (await res.json()) as OmrSolvedPayload;
          setOmrSolByQNum((prev) => ({ ...prev, [qNum]: data }));
          if (!data.hasRichSolution && omrDetails.paperId) {
            setOmrPdfInline(true);
          }
        }
      } catch {
        // Ignore network errors cleanly
      } finally {
        setOmrSolAutoLoading(false);
      }
    } else if (omrSolByQNum[qNum] && !omrSolByQNum[qNum].hasRichSolution) {
      setOmrPdfInline(true);
    }
  }

  async function handleHoldSession() {
    await syncBackupToBrowser();
    router.push("/reports");
  }

  const handleSubmitSession = useCallback(async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await fetch(`/api/sessions/${sessionId}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ elapsedSessionSec: elapsedRef.current }),
      });
      setShowSubmitModal(false);
      await loadSession();
      await syncBackupToBrowser();
    } catch {
      setError("Failed to submit session");
    } finally {
      setSubmitting(false);
    }
  }, [sessionId, submitting, loadSession]);

  // Live timer while IN_PROGRESS
  useEffect(() => {
    if (!session || session.status !== "IN_PROGRESS") return;
    const timer = setInterval(() => {
      elapsedRef.current += 1;
      setElapsedSec(elapsedRef.current);

      if (session.time_limit_sec > 0 && elapsedRef.current >= session.time_limit_sec) {
        clearInterval(timer);
        handleSubmitSession();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [session, handleSubmitSession]);

  function getUpdatedQuestionTime(attempt: SessionAttempt): number {
    const delta = Math.max(0, Math.round((Date.now() - questionStartRef.current) / 1000));
    questionStartRef.current = Date.now();
    return attempt.time_spent_sec + delta;
  }

  async function saveAttemptPatch(
    attempt: SessionAttempt,
    updates: {
      userAnswer?: string | null;
      isMarkedReview?: boolean;
      isVisited?: boolean;
      checkNow?: boolean;
    }
  ) {
    const nextTime = getUpdatedQuestionTime(attempt);
    // Optimistically update local time & fields
    setAttempts((prev) =>
      prev.map((a) =>
        a.question_id === attempt.question_id
          ? {
              ...a,
              user_answer: updates.userAnswer !== undefined ? updates.userAnswer : a.user_answer,
              is_marked_review:
                updates.isMarkedReview !== undefined ? updates.isMarkedReview : a.is_marked_review,
              is_visited: updates.isVisited !== undefined ? updates.isVisited : a.is_visited,
              time_spent_sec: nextTime,
            }
          : a
      )
    );

    const res = await fetch(`/api/sessions/${sessionId}/attempt`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        questionId: attempt.question_id,
        userAnswer: updates.userAnswer,
        isMarkedReview: updates.isMarkedReview,
        isVisited: updates.isVisited,
        timeSpentSec: nextTime,
        elapsedSessionSec: elapsedRef.current,
        checkNow: updates.checkNow,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      if (data.solution_steps !== undefined) {
        setAttempts((prev) =>
          prev.map((a) =>
            a.question_id === attempt.question_id
              ? {
                  ...a,
                  is_correct: data.is_correct,
                  marks_awarded: data.marks_awarded,
                  question: a.question
                    ? {
                        ...a.question,
                        correct_answer: data.correct_answer,
                        solution_steps: data.solution_steps,
                        formula_hint: data.formula_hint,
                      }
                    : a.question,
                }
              : a
          )
        );
      }
    }
  }

  async function jumpToQuestion(nextIdx: number) {
    if (nextIdx < 0 || nextIdx >= attempts.length) return;
    const current = attempts[currentIndex];
    if (current && session?.status === "IN_PROGRESS") {
      await saveAttemptPatch(current, { isVisited: true });
    }
    const target = attempts[nextIdx];
    questionStartRef.current = Date.now();
    setCurrentIndex(nextIdx);
    if (target && !target.is_visited && session?.status === "IN_PROGRESS") {
      saveAttemptPatch(target, { isVisited: true });
    }
  }

  async function toggleBookmark(questionId: number) {
    const res = await fetch("/api/bookmarks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId }),
    });
    if (res.ok) {
      const data = await res.json();
      setBookmarkedIds((prev) => {
        const next = new Set(prev);
        if (data.bookmarked) next.add(questionId);
        else next.delete(questionId);
        return next;
      });
    }
  }

  if (loading) {
    return (
      <div className="space-y-4 py-4">
        <SkeletonHandoff lines={3} />
        <SkeletonHandoff lines={4} />
      </div>
    );
  }

  if (error || !session) {
    return (
      <div className="surface-card rounded-2xl border-rose-200 p-8 text-center">
        <p className="text-rose-600 font-semibold mb-4">{error || "Session not found"}</p>
        <Link href="/dashboard" className="text-sm font-semibold text-indigo-600 hover:underline">
          Back to Dashboard
        </Link>
      </div>
    );
  }

  // ==================== COMPLETED VIEW (RESULT + ALL SOLUTIONS) ====================
  if (session.status === "COMPLETED") {
    const subjectStats: Record<
      Subject,
      { total: number; correct: number; wrong: number; unattempted: number; marks: number; time: number }
    > = {
      Physics: { total: 0, correct: 0, wrong: 0, unattempted: 0, marks: 0, time: 0 },
      Chemistry: { total: 0, correct: 0, wrong: 0, unattempted: 0, marks: 0, time: 0 },
      Mathematics: { total: 0, correct: 0, wrong: 0, unattempted: 0, marks: 0, time: 0 },
    };

    for (const a of attempts) {
      const subj = a.question?.subject;
      if (!subj) continue;
      const st = subjectStats[subj];
      st.total++;
      st.marks += a.marks_awarded;
      st.time += a.time_spent_sec;
      if (!a.user_answer || a.user_answer.trim() === "") st.unattempted++;
      else if (a.is_correct) st.correct++;
      else st.wrong++;
    }

    if (attempts.length === 0 && omrDetails?.subjectBreakdown) {
      for (const subj of ["Physics", "Chemistry", "Mathematics"] as Subject[]) {
        const b = omrDetails.subjectBreakdown[subj];
        if (!b) continue;
        subjectStats[subj] = {
          total: Number(b.total ?? 0),
          correct: Number(b.correct ?? 0),
          wrong: Number(b.wrong ?? 0),
          unattempted: Math.max(0, Number(b.total ?? 0) - Number(b.attempted ?? 0)),
          marks: Number(b.marks ?? 0),
          time: 0,
        };
      }
    }

    const filteredOmrSheet = (omrDetails?.omrSheet ?? []).filter((row) => {
      if (reviewSubjectFilter !== "All" && row.subject !== reviewSubjectFilter) return false;
      if (reviewStatusFilter === "Correct" && row.status !== "correct") return false;
      if (reviewStatusFilter === "Wrong" && row.status !== "wrong") return false;
      if (reviewStatusFilter === "Unattempted" && row.status !== "skipped") return false;
      return true;
    });

    const filteredReview = attempts.filter((a) => {
      const q = a.question;
      if (!q) return false;
      if (reviewSubjectFilter !== "All" && q.subject !== reviewSubjectFilter) return false;
      if (reviewDifficultyFilter !== "All" && q.difficulty !== reviewDifficultyFilter) return false;
      if (reviewStatusFilter === "Correct" && a.is_correct !== true) return false;
      if (reviewStatusFilter === "Wrong" && a.is_correct !== false) return false;
      if (
        reviewStatusFilter === "Unattempted" &&
        a.user_answer !== null &&
        a.user_answer.trim() !== ""
      )
        return false;
      if (reviewStatusFilter === "Marked" && !a.is_marked_review) return false;
      return true;
    });

    const pct = session.max_score > 0 ? Math.round((session.score / session.max_score) * 100) : 0;

    return (
      <div className="space-y-6 animate-reveal">
        {/* Result Summary Banner */}
        <div className="surface-card p-[2px] rounded-xl shadow-[0_22px_60px_-18px_rgba(229,169,60,0.22)]">
          <div className="bg-white rounded-xl p-6 sm:p-7">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div>
                <div className="inline-block px-3 py-1 rounded-full bg-zinc-100 border border-zinc-200 text-xs font-semibold text-indigo-600 mb-2">
                  {session.mode === "MOCK" ? "Mock Test Completed" : "Practice Session Completed"}
                </div>
                <h1 className="text-2xl font-extrabold text-zinc-950">{session.title}</h1>
                <p className="text-zinc-500 text-xs mt-1">
                  Marking: +{session.positive_marks} / -{session.negative_marks} · Time Taken:{" "}
                  {formatClock(session.time_taken_sec)}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-zinc-50 border border-zinc-200 rounded-2xl px-4 py-3 text-center">
                  <div className="text-2xl font-extrabold text-zinc-950">
                    {session.score}
                    <span className="text-sm font-semibold text-zinc-500">
                      /{session.max_score}
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-500 font-medium">Score ({pct}%)</div>
                </div>
                <div className="bg-emerald-50/60 border border-emerald-200 rounded-2xl px-4 py-3 text-center">
                  <div className="text-2xl font-bold text-emerald-700">{session.correct_count}</div>
                  <div className="text-[11px] text-emerald-700 font-medium">Correct</div>
                </div>
                <div className="bg-rose-50 border border-rose-200 rounded-2xl px-4 py-3 text-center">
                  <div className="text-2xl font-bold text-rose-600">{session.wrong_count}</div>
                  <div className="text-[11px] text-rose-600 font-medium">Wrong</div>
                </div>
                <div className="bg-zinc-50 border border-zinc-200 rounded-2xl px-4 py-3 text-center">
                  <div className="text-2xl font-bold text-zinc-950">{session.accuracy}%</div>
                  <div className="text-[11px] text-zinc-500 font-medium">
                    Accuracy ({session.unattempted_count} skipped)
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Subject Breakdown */}
        <div className="surface-card rounded-2xl p-5 overflow-x-auto">
          <h2 className="font-bold text-zinc-950 text-sm mb-3">Subject-Wise Breakdown</h2>
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-zinc-200 text-xs text-zinc-500 uppercase">
                <th className="py-2 pr-4">Subject</th>
                <th className="py-2 px-3">Questions</th>
                <th className="py-2 px-3 text-emerald-700">Correct</th>
                <th className="py-2 px-3 text-rose-600">Wrong</th>
                <th className="py-2 px-3">Skipped</th>
                <th className="py-2 px-3">Marks</th>
                <th className="py-2 pl-3">Avg Time/Q</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200/60">
              {(["Physics", "Chemistry", "Mathematics"] as Subject[]).map((subj) => {
                const st = subjectStats[subj];
                if (st.total === 0) return null;
                return (
                  <tr key={subj}>
                    <td className="py-2.5 pr-4 font-semibold text-zinc-950">{subj}</td>
                    <td className="py-2.5 px-3">{st.total}</td>
                    <td className="py-2.5 px-3 font-semibold text-emerald-700">{st.correct}</td>
                    <td className="py-2.5 px-3 font-semibold text-rose-600">{st.wrong}</td>
                    <td className="py-2.5 px-3 text-zinc-500">{st.unattempted}</td>
                    <td className="py-2.5 px-3 font-bold text-indigo-600">{st.marks}</td>
                    <td className="py-2.5 pl-3 text-zinc-600">
                      {st.time > 0 && st.total > 0 ? `${Math.round(st.time / st.total)}s` : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Review Filters */}
        <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-zinc-500 uppercase mr-1">Filter Solutions:</span>
            <TabPillGlide
              activeId={reviewStatusFilter}
              onSelect={setReviewStatusFilter}
              items={["All", "Correct", "Wrong", "Unattempted", "Marked"].map((st) => ({
                id: st,
                label: st,
              }))}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={reviewSubjectFilter}
              onChange={(e) => setReviewSubjectFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 text-xs font-medium bg-zinc-50 text-zinc-950"
            >
              <option value="All">All Subjects</option>
              <option value="Physics">Physics</option>
              <option value="Chemistry">Chemistry</option>
              <option value="Mathematics">Mathematics</option>
            </select>
            <select
              value={reviewDifficultyFilter}
              onChange={(e) => setReviewDifficultyFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 text-xs font-medium bg-zinc-50 text-zinc-950"
            >
              <option value="All">All Difficulties</option>
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>
            {attempts.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (openAttemptSolIds.size >= filteredReview.length) {
                    setOpenAttemptSolIds(new Set());
                  } else {
                    setOpenAttemptSolIds(new Set(filteredReview.map((a) => a.id)));
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-indigo-50 border border-indigo-300 hover:border-zinc-400 text-indigo-600 text-xs font-semibold"
              >
                {openAttemptSolIds.size >= filteredReview.length && filteredReview.length > 0
                  ? "Hide All Sol"
                  : "Show All Sol"}
              </button>
            )}
            <Link
              href="/reports"
              className="px-3.5 py-1.5 rounded-lg bg-zinc-100 border border-zinc-200 hover:border-zinc-300 text-xs font-semibold text-zinc-950"
            >
              All Reports
            </Link>
          </div>
        </div>

        {/* Question-by-Question Solutions */}
        <div className="space-y-4">
          {attempts.length === 0 ? (
            <div className="space-y-4">
              <div className="surface-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-zinc-950">PYQ PDF CBT OMR Answer Sheet &amp; History</div>
                  <p className="text-xs text-zinc-500 mt-1">
                    Subject-wise marks, right/wrong breakdown, and per-question OMR responses saved from
                    the official shift paper.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  {omrDetails?.paperId && (
                    <a
                      href={`/api/pyq-papers/${omrDetails.paperId}/pdf?part=answer-key`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3.5 py-2 rounded-xl bg-indigo-50 border border-indigo-300 text-indigo-600 text-xs font-semibold"
                    >
                      Official Answer Key PDF
                    </a>
                  )}
                  {omrDetails?.pdfUrl && (
                    <a
                      href={omrDetails.pdfUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3.5 py-2 rounded-xl bg-zinc-100 border border-zinc-200 text-zinc-950 text-xs font-semibold"
                    >
                      Full Question Paper PDF
                    </a>
                  )}
                  {omrDetails?.paperId && (
                    <Link
                      href={`/papers/${omrDetails.paperId}`}
                      className="px-3.5 py-2 rounded-xl btn-primary text-xs font-extrabold"
                    >
                      Re-open CBT OMR
                    </Link>
                  )}
                </div>
              </div>

              {filteredOmrSheet.length > 0 && (
                <div className="surface-card rounded-2xl p-5 overflow-x-auto">
                  <h3 className="font-bold text-zinc-950 text-sm mb-3">
                    Question-by-Question OMR History ({filteredOmrSheet.length} Qs)
                  </h3>
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-zinc-200 text-zinc-500 uppercase">
                        <th className="py-2 pr-3">Q#</th>
                        <th className="py-2 px-3">Subject</th>
                        <th className="py-2 px-3">Your Answer</th>
                        <th className="py-2 px-3">Official Key</th>
                        <th className="py-2 px-3">Result</th>
                        <th className="py-2 px-3 text-right">Marks</th>
                        <th className="py-2 pl-3 text-right">Solution</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200/60">
                      {filteredOmrSheet.map((row) => {
                        const isSolOpen = openOmrSolQNum === row.qNum;
                        const solData = omrSolByQNum[row.qNum];
                        const effectiveKey = row.officialKey || solData?.officialKey || null;
                        const questionsPdfPageUrl = omrDetails?.paperId
                          ? `/api/pyq-papers/${omrDetails.paperId}/pdf?part=questions#page=${
                              solData?.pageNum ?? 1
                            }&view=FitH`
                          : omrDetails?.pdfUrl?.replace("/view", "/preview") ?? null;
                        const answerKeyLink = omrDetails?.paperId
                          ? `/api/pyq-papers/${omrDetails.paperId}/pdf?part=answer-key`
                          : omrDetails?.pdfUrl;

                        const mq = solData?.matchedQuestion ?? null;
                        const qDisplay = mq ?? (omrSolMatches.length === 1 ? omrSolMatches[0] : null);
                        const hasRealSteps = qDisplay
                          ? hasFullSolutionSteps(qDisplay.solution_steps)
                          : false;

                        return (
                          <React.Fragment key={row.qNum}>
                            <tr className="hover:bg-zinc-100">
                              <td className="py-2.5 pr-3 font-bold text-zinc-950">Q{row.qNum}</td>
                              <td className="py-2.5 px-3 text-zinc-600 font-medium">{row.subject}</td>
                              <td className="py-2.5 px-3 font-bold text-zinc-950">{row.userAnswer || "—"}</td>
                              <td className="py-2.5 px-3 font-bold text-indigo-600">
                                {effectiveKey ? formatKeyLabel(effectiveKey) : "—"}
                              </td>
                              <td className="py-2.5 px-3">
                                {row.status === "correct" ? (
                                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold">
                                    Right
                                  </span>
                                ) : row.status === "wrong" ? (
                                  <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-600 font-bold">
                                    Wrong
                                  </span>
                                ) : row.status === "attempted" ? (
                                  <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-600 font-bold">
                                    Attempted
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded bg-zinc-100 text-zinc-500 font-semibold">
                                    Skipped
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-zinc-950">
                                {row.marks > 0 ? `+${row.marks}` : row.marks}
                              </td>
                              <td className="py-2.5 pl-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => void handleToggleOmrSol(row.qNum, row.subject)}
                                  className={`px-3 py-1 rounded-lg font-bold transition-colors ${
                                    isSolOpen
                                      ? "bg-zinc-900 text-white"
                                      : "bg-zinc-100 border border-zinc-200 hover:border-zinc-300 text-indigo-600"
                                  }`}
                                >
                                  {isSolOpen ? "Hide Sol" : "View Sol"}
                                </button>
                              </td>
                            </tr>
                            {isSolOpen && (
                              <tr className="bg-zinc-50">
                                <td colSpan={7} className="p-4 space-y-3 animate-origin-pop">
                                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-2.5">
                                    <div className="flex flex-wrap items-center gap-2 text-xs">
                                      <span className="font-bold text-zinc-950">
                                        Q{row.qNum} ({qDisplay?.subject ?? row.subject}
                                        {qDisplay?.chapter ? ` · ${qDisplay.chapter}` : ""})
                                      </span>
                                      <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold">
                                        Official Answer: {formatKeyLabel(effectiveKey)}
                                      </span>
                                      <span className="px-2.5 py-1 rounded-lg bg-zinc-100 border border-zinc-200 text-zinc-600 font-semibold">
                                        Your Answer: {row.userAnswer || "Skipped"} (
                                        {row.marks > 0 ? `+${row.marks}` : row.marks} marks)
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      {questionsPdfPageUrl && (
                                        <button
                                          type="button"
                                          onClick={() => setOmrPdfInline((v) => !v)}
                                          className="px-3 py-1 rounded-lg bg-zinc-100 border border-indigo-300 text-indigo-600 font-bold text-xs"
                                        >
                                          {omrPdfInline
                                            ? "Hide Paper Page"
                                            : `View Q${row.qNum} in Paper PDF (Page ${
                                                solData?.pageNum ?? 1
                                              })`}
                                        </button>
                                      )}
                                      {answerKeyLink && (
                                        <a
                                          href={answerKeyLink}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="px-3 py-1 rounded-lg btn-primary font-extrabold text-xs"
                                        >
                                          Answer Key PDF
                                        </a>
                                      )}
                                    </div>
                                  </div>

                                  {omrSolAutoLoading && !solData ? (
                                    <SkeletonHandoff lines={3} />
                                  ) : qDisplay ? (
                                    <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
                                      <div className="text-sm text-zinc-950 leading-relaxed font-medium">
                                        <MathText text={qDisplay.question_text} />
                                      </div>

                                      {qDisplay.type === "MCQ" && qDisplay.options && (
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                          {qDisplay.options.map((opt, idx) => {
                                            const isCorr =
                                              String(idx) === String(qDisplay.correct_answer);
                                            return (
                                              <div
                                                key={idx}
                                                className={`px-3 py-2 rounded-lg border text-xs flex items-start gap-2 ${
                                                  isCorr
                                                    ? "border-emerald-500 bg-emerald-50/60 text-zinc-950 font-semibold"
                                                    : "border-zinc-200 bg-zinc-50 text-zinc-600"
                                                }`}
                                              >
                                                <span className="font-bold text-indigo-600">
                                                  ({String.fromCharCode(65 + idx)})
                                                </span>
                                                <div className="flex-1">
                                                  <MathText text={opt} />
                                                </div>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      )}

                                      {qDisplay.formula_hint && (
                                        <div className="text-xs text-indigo-600 bg-zinc-50 px-3 py-2 rounded-lg border border-zinc-200">
                                          <span className="font-bold">Key Formula: </span>
                                          <MathText text={qDisplay.formula_hint} />
                                        </div>
                                      )}

                                      {hasRealSteps ? (
                                        <div className="rounded-xl bg-emerald-50/60 border border-emerald-200 p-3.5 space-y-1.5">
                                          <div className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                                            Step-by-Step Solution
                                          </div>
                                          <div className="text-sm text-zinc-950 leading-relaxed whitespace-pre-line">
                                            <MathText text={qDisplay.solution_steps} />
                                          </div>
                                        </div>
                                      ) : (
                                        <div className="rounded-xl bg-zinc-100 border border-zinc-200 p-3.5 space-y-2 text-xs">
                                          <div className="font-bold text-indigo-600">
                                            Official Answer: {formatKeyLabel(effectiveKey)}
                                          </div>
                                          <p className="text-zinc-600">
                                            Detailed worked steps for this question are not yet
                                            in the offline bank. Open the page preview below or look
                                            up the complete worked derivation:
                                          </p>
                                          <a
                                            href={`https://www.google.com/search?q=${encodeURIComponent(
                                              `${qDisplay.question_text.slice(0, 140)} JEE Main solution`
                                            )}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-block px-3 py-1.5 rounded-lg btn-primary font-extrabold"
                                          >
                                            Lookup Full Worked Solution
                                          </a>
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-2.5 text-xs">
                                      {solData?.pdfQuestionText ? (
                                        <div className="text-sm text-zinc-950 leading-relaxed whitespace-pre-line bg-zinc-50 p-3 rounded-lg border border-zinc-200">
                                          {solData.pdfQuestionText}
                                        </div>
                                      ) : (
                                        <div className="text-zinc-600">
                                          This PDF question uses diagram/math glyphs. Check Page{" "}
                                          <strong className="text-zinc-950">{solData?.pageNum ?? 1}</strong> below or search
                                          the question bank by keyword.
                                        </div>
                                      )}

                                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                        {solData?.pdfQuestionText && (
                                          <a
                                            href={`https://www.google.com/search?q=${encodeURIComponent(
                                              `${solData.pdfQuestionText.slice(0, 130)} JEE Main solution`
                                            )}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-block px-3 py-1.5 rounded-lg btn-primary font-extrabold"
                                          >
                                            Lookup Detailed Worked Solution
                                          </a>
                                        )}

                                        <div className="flex items-center gap-1.5">
                                          <input
                                            type="text"
                                            value={omrSolSearch}
                                            onChange={(e) => setOmrSolSearch(e.target.value)}
                                            placeholder={`Search DB by keyword for Q${row.qNum}...`}
                                            className="px-2.5 py-1 rounded-lg bg-zinc-50 border border-zinc-200 text-zinc-950 text-xs w-52"
                                          />
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void fetchOmrSolvedMatch(row.subject, omrSolSearch)
                                            }
                                            className="px-2.5 py-1 rounded-lg bg-zinc-900 text-white font-bold text-xs"
                                          >
                                            {omrSolLoading ? "..." : "Match DB"}
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  )}

                                  {omrPdfInline && questionsPdfPageUrl && (
                                    <iframe
                                      src={questionsPdfPageUrl}
                                      title={`Q${row.qNum} Paper PDF`}
                                      className="w-full h-[380px] rounded-xl border border-zinc-200 bg-white"
                                    />
                                  )}
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : null}
          {filteredReview.map((a) => {
            const q = a.question!;
            const isBookmarked = bookmarkedIds.has(q.id);
            const isAttempted = a.user_answer !== null && a.user_answer.trim() !== "";
            return (
              <div key={a.id} className="surface-card rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-zinc-900 text-white text-xs font-extrabold">
                      Q{a.question_order}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-600 text-xs font-semibold">
                      {q.subject} · {q.chapter}
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                        q.difficulty === "Easy"
                          ? "bg-emerald-50 text-emerald-700"
                          : q.difficulty === "Medium"
                          ? "bg-indigo-50 text-indigo-600"
                          : "bg-rose-50 text-rose-600"
                      }`}
                    >
                      {q.difficulty}
                    </span>
                    {q.year && (
                      <span className="text-xs text-zinc-500">
                        {q.year} {q.shift ? `(${q.shift})` : ""}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span className="text-xs text-zinc-500">{a.time_spent_sec}s</span>
                    {!isAttempted ? (
                      <span className="px-2.5 py-1 rounded-lg bg-zinc-100 text-zinc-500 text-xs font-bold">
                        Skipped (0)
                      </span>
                    ) : a.is_correct ? (
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-bold">
                        Correct (+{a.marks_awarded})
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-600 text-xs font-bold">
                        Wrong ({a.marks_awarded})
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleAttemptSolution(a.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                        openAttemptSolIds.has(a.id)
                          ? "bg-zinc-900 text-white"
                          : "bg-zinc-100 border border-zinc-200 hover:border-zinc-300 text-indigo-600"
                      }`}
                    >
                      {openAttemptSolIds.has(a.id) ? "Hide Sol" : "View Sol"}
                    </button>
                    <LiquidBookmarkButton
                      active={isBookmarked}
                      onToggle={() => toggleBookmark(q.id)}
                      activeText="Bookmarked"
                      idleText="Bookmark"
                    />
                  </div>
                </div>

                <div className="text-zinc-950 text-[15px] leading-relaxed">
                  <MathText text={q.question_text} />
                </div>

                {q.type === "MCQ" && q.options ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt, idx) => {
                      const idxStr = String(idx);
                      const isCorrectOpt = q.correct_answer === idxStr;
                      const isUserOpt = a.user_answer === idxStr;
                      let style = "border-zinc-200 bg-zinc-50 text-zinc-600";
                      if (isCorrectOpt) {
                        style = "border-emerald-500 bg-emerald-50/60 text-zinc-950 font-medium";
                      } else if (isUserOpt && !isCorrectOpt) {
                        style = "border-rose-500 bg-rose-50 text-rose-700";
                      }
                      return (
                        <div
                          key={idx}
                          className={`px-3.5 py-2.5 rounded-xl border text-sm flex items-start gap-2.5 ${style}`}
                        >
                          <span className="font-bold shrink-0 text-indigo-600">
                            ({String.fromCharCode(65 + idx)})
                          </span>
                          <div className="flex-1">
                            <MathText text={opt} />
                          </div>
                          {isCorrectOpt && (
                            <span className="text-[11px] font-bold text-emerald-700 shrink-0">
                              Correct
                            </span>
                          )}
                          {isUserOpt && !isCorrectOpt && (
                            <span className="text-[11px] font-bold text-rose-600 shrink-0">
                              Your Pick
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-4 text-sm bg-zinc-50 p-3.5 rounded-xl border border-zinc-200">
                    <div>
                      Your Answer:{" "}
                      <span
                        className={`font-bold ${
                          a.is_correct ? "text-emerald-700" : "text-rose-600"
                        }`}
                      >
                        {isAttempted ? a.user_answer : "Not Attempted"}
                      </span>
                    </div>
                    <div>
                      Correct Answer:{" "}
                      <span className="font-bold text-emerald-700">{q.correct_answer}</span>
                    </div>
                  </div>
                )}

                {/* Step-by-step Solution (Revealed when View Sol is tapped) */}
                {openAttemptSolIds.has(a.id) && (
                  <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-4 space-y-2.5 animate-origin-pop">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold">
                        Correct Answer:{" "}
                        {q.type === "MCQ" && q.options
                          ? `(${String.fromCharCode(65 + Number(q.correct_answer))}) `
                          : ""}
                        <MathText
                          text={
                            q.type === "MCQ" && q.options
                              ? q.options[Number(q.correct_answer)] ?? q.correct_answer
                              : q.correct_answer
                          }
                        />
                      </span>
                    </div>
                    {q.formula_hint && (
                      <div className="text-xs text-indigo-600 bg-zinc-100/80 px-3 py-2 rounded-lg border border-zinc-200">
                        <span className="font-bold">Key Formula / Concept: </span>
                        <MathText text={q.formula_hint} />
                      </div>
                    )}
                    <div className="text-xs font-bold uppercase tracking-wider text-indigo-600 pt-1">
                      Step-by-Step Solution
                    </div>
                    <div className="text-sm text-zinc-950 leading-relaxed whitespace-pre-line">
                      <MathText text={q.solution_steps} />
                    </div>
                    {!hasFullSolutionSteps(q.solution_steps) && (
                      <div className="pt-1 flex flex-wrap items-center gap-2 text-xs">
                        <a
                          href={`https://www.google.com/search?q=${encodeURIComponent(
                            `${q.question_text.slice(0, 140)} JEE Main solution`
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-block px-3 py-1.5 rounded-lg btn-primary font-extrabold"
                        >
                          Search Full Worked Derivation
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ==================== IN_PROGRESS VIEW (PRACTICE OR MOCK CBT) ====================
  if (attempts.length === 0 && omrDetails?.paperId) {
    return (
      <div className="surface-card rounded-2xl p-8 text-center space-y-4 max-w-lg mx-auto">
        <h2 className="font-bold text-lg text-zinc-950">{session.title}</h2>
        <p className="text-sm text-zinc-600">
          This PYQ paper is on hold (`In Progress`). Resume in the live split-screen CBT OMR
          workspace right where you left off.
        </p>
        <Link
          href={`/papers/${omrDetails.paperId}?sessionId=${session.id}`}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl btn-primary text-sm font-extrabold"
        >
          Resume CBT Paper &rarr;
        </Link>
      </div>
    );
  }

  const currentAttempt = attempts[currentIndex];
  const currentQ = currentAttempt?.question;
  if (!currentAttempt || !currentQ) return null;

  const isMock = session.mode === "MOCK";
  const remainingSec =
    session.time_limit_sec > 0 ? Math.max(0, session.time_limit_sec - elapsedSec) : null;
  const isLowTime = remainingSec !== null && remainingSec <= 300;

  const presentSubjects = (["Physics", "Chemistry", "Mathematics"] as Subject[]).filter((s) =>
    attempts.some((a) => a.question?.subject === s)
  );

  const visibleIndices = attempts
    .map((a, idx) => ({ a, idx }))
    .filter(({ a }) => subjectFilter === "All" || a.question?.subject === subjectFilter);

  const answeredCount = attempts.filter(
    (a) => a.user_answer !== null && a.user_answer.trim() !== ""
  ).length;
  const markedCount = attempts.filter((a) => a.is_marked_review).length;
  const notVisitedCount = attempts.filter((a) => !a.is_visited).length;

  return (
    <div className="space-y-4 animate-reveal">
      {/* Top Bar */}
      <div className="surface-card rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span
              className={`px-2.5 py-0.5 rounded-md text-xs font-bold ${
                isMock
                  ? "bg-zinc-900/20 text-indigo-600"
                  : "bg-emerald-600/20 text-emerald-700"
              }`}
            >
              {isMock ? "MOCK TEST" : "PRACTICE"}
            </span>
            <h1 className="font-bold text-zinc-950 text-sm sm:text-base">{session.title}</h1>
          </div>
          <div className="text-xs text-zinc-500 mt-0.5">
            Question {currentIndex + 1} of {attempts.length} · Marking: +{session.positive_marks} / -
            {session.negative_marks}
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div
            className={`px-3.5 py-2 rounded-xl border font-mono text-sm font-bold ${
              isLowTime
                ? "bg-rose-50 border-rose-500 text-rose-600 animate-pulse"
                : "bg-zinc-50 border-zinc-200 text-zinc-950"
            }`}
          >
            {remainingSec !== null ? (
              <span>Time Left: {formatClock(remainingSec)}</span>
            ) : (
              <span>Elapsed: {formatClock(elapsedSec)}</span>
            )}
          </div>

          <HoldConfirmButton
            idleLabel="Hold & Exit"
            holdingLabel="Saving Hold..."
            releasedLabel="Keep Solving"
            confirmedLabel="Saved!"
            holdDurationMs={700}
            variant="amber"
            onConfirm={handleHoldSession}
            className="px-3.5 py-2 rounded-xl text-xs sm:text-sm"
          />

          <button
            type="button"
            onClick={() => setShowSubmitModal(true)}
            className="px-4 py-2 rounded-xl bg-white border border-zinc-900/55 hover:border-zinc-400 text-zinc-950 text-sm font-medium shadow-sm transition-all"
          >
            {isMock ? "Submit Test" : "Finish & Save"}
          </button>
        </div>
      </div>

      {/* Subject Tabs with Elastic Pill Glide */}
      {presentSubjects.length > 0 && (
        <div>
          <TabPillGlide
            activeId={subjectFilter}
            onSelect={(subj) => {
              setSubjectFilter(subj);
              if (subj !== "All") {
                const firstIdx = attempts.findIndex((a) => a.question?.subject === subj);
                if (firstIdx !== -1) jumpToQuestion(firstIdx);
              }
            }}
            items={(presentSubjects.length > 1 ? ["All", ...presentSubjects] : presentSubjects).map(
              (subj) => ({ id: subj, label: subj })
            )}
          />
        </div>
      )}

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Question Card */}
        <div className="lg:col-span-8 surface-card rounded-2xl p-6 flex flex-col justify-between space-y-6">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-zinc-900 text-white text-xs font-extrabold">
                  Q{currentIndex + 1}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-600 text-xs font-semibold">
                  {currentQ.subject} · {currentQ.chapter}
                </span>
                <span
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                    currentQ.difficulty === "Easy"
                      ? "bg-emerald-50 text-emerald-700"
                      : currentQ.difficulty === "Medium"
                      ? "bg-indigo-50 text-indigo-600"
                      : "bg-rose-50 text-rose-600"
                  }`}
                >
                  {currentQ.difficulty}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-zinc-100 border border-zinc-200 text-zinc-600 text-xs font-medium">
                  {currentQ.type === "MCQ" ? "Single Correct MCQ" : "Numerical"}
                </span>
              </div>

              <LiquidBookmarkButton
                active={bookmarkedIds.has(currentQ.id)}
                onToggle={() => toggleBookmark(currentQ.id)}
                activeText="Bookmarked"
                idleText="Bookmark"
              />
            </div>

            <div className="text-zinc-950 text-base leading-relaxed">
              <MathText text={currentQ.question_text} />
            </div>

            {/* Answer Input */}
            {currentQ.type === "MCQ" && currentQ.options ? (
              <div className="space-y-2.5">
                {currentQ.options.map((opt, idx) => {
                  const idxStr = String(idx);
                  const selected = currentAttempt.user_answer === idxStr;
                  const revealed = !isMock && currentAttempt.is_correct !== null;
                  const isCorrectOpt = revealed && currentQ.correct_answer === idxStr;
                  const isWrongSelected = revealed && selected && !isCorrectOpt;

                  let cardClass =
                    "border-zinc-200 bg-zinc-50 hover:border-zinc-300 hover:bg-zinc-100 text-zinc-950";
                  if (isCorrectOpt) {
                    cardClass = "border-emerald-500 bg-emerald-50/60 text-zinc-950";
                  } else if (isWrongSelected) {
                    cardClass = "border-rose-500 bg-rose-50 text-rose-700";
                  } else if (selected) {
                    cardClass =
                      "border-zinc-900 bg-indigo-50 ring-1 ring-indigo-500 text-zinc-950";
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={revealed}
                      onClick={() => saveAttemptPatch(currentAttempt, { userAnswer: idxStr })}
                      className={`w-full text-left px-4 py-3 rounded-xl border text-sm flex items-start gap-3 transition-all duration-200 active:scale-[0.99] ${cardClass}`}
                    >
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 ${
                          selected
                            ? "bg-zinc-900 text-white"
                            : "bg-zinc-100 text-zinc-500"
                        }`}
                      >
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <div className="flex-1 pt-0.5">
                        <MathText text={opt} />
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-2">
                <label className="block text-xs font-semibold text-zinc-500">
                  Enter Numerical Answer (Integer or Decimal)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="decimal"
                    disabled={!isMock && currentAttempt.is_correct !== null}
                    value={currentAttempt.user_answer ?? ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      setAttempts((prev) =>
                        prev.map((a) =>
                          a.question_id === currentQ.id ? { ...a, user_answer: val } : a
                        )
                      );
                    }}
                    onBlur={() =>
                      saveAttemptPatch(currentAttempt, {
                        userAnswer: currentAttempt.user_answer ?? "",
                      })
                    }
                    placeholder="Type numerical value..."
                    className="w-56 px-4 py-2.5 rounded-xl border border-zinc-200 bg-zinc-100/80 text-zinc-950 font-mono text-sm font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
            )}

            {/* Instant Check Answer & Solution in PRACTICE Mode */}
            {!isMock && (
              <div className="space-y-4">
                {currentAttempt.is_correct === null ? (
                  <button
                    type="button"
                    disabled={
                      checking ||
                      !currentAttempt.user_answer ||
                      currentAttempt.user_answer.trim() === ""
                    }
                    onClick={async () => {
                      setChecking(true);
                      await saveAttemptPatch(currentAttempt, {
                        userAnswer: currentAttempt.user_answer,
                        checkNow: true,
                      });
                      setChecking(false);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:brightness-110 text-white text-sm font-extrabold disabled:opacity-50"
                  >
                    {checking ? "Checking..." : "Check Answer & View Solution"}
                  </button>
                ) : (
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 space-y-3 animate-origin-pop">
                    <div className="flex items-center justify-between">
                      {currentAttempt.is_correct ? (
                        <span className="text-sm font-bold text-emerald-700">
                          Correct! (+{currentAttempt.marks_awarded} marks)
                        </span>
                      ) : (
                        <span className="text-sm font-bold text-rose-600">
                          Incorrect ({currentAttempt.marks_awarded} marks) · Correct Answer:{" "}
                          {currentQ.type === "MCQ"
                            ? String.fromCharCode(65 + Number(currentQ.correct_answer))
                            : currentQ.correct_answer}
                        </span>
                      )}
                    </div>

                    {currentQ.formula_hint && (
                      <div className="text-xs bg-zinc-100/80 px-3 py-2 rounded-lg border border-zinc-200 text-indigo-600">
                        <span className="font-bold">Formula / Hint: </span>
                        <MathText text={currentQ.formula_hint} />
                      </div>
                    )}

                    <div className="text-sm text-zinc-950 leading-relaxed">
                      <MathText text={currentQ.solution_steps} />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom Controls */}
          <div className="pt-4 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => jumpToQuestion(currentIndex - 1)}
                disabled={currentIndex === 0}
                className="px-3.5 py-2 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-950 hover:border-zinc-300 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                onClick={() => saveAttemptPatch(currentAttempt, { userAnswer: null })}
                disabled={!isMock && currentAttempt.is_correct !== null}
                className="px-3.5 py-2 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-500 hover:text-zinc-950 disabled:opacity-40"
              >
                Clear
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await saveAttemptPatch(currentAttempt, {
                    userAnswer: currentAttempt.user_answer,
                    isMarkedReview: !currentAttempt.is_marked_review,
                  });
                  if (currentIndex < attempts.length - 1) {
                    jumpToQuestion(currentIndex + 1);
                  }
                }}
                className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition-all ${
                  currentAttempt.is_marked_review
                    ? "bg-zinc-900 text-white border-zinc-900 font-bold"
                    : "border-indigo-300 text-indigo-600 hover:bg-zinc-100"
                }`}
              >
                {currentAttempt.is_marked_review ? "Marked (Next)" : "Mark for Review & Next"}
              </button>

              <button
                type="button"
                onClick={async () => {
                  await saveAttemptPatch(currentAttempt, {
                    userAnswer: currentAttempt.user_answer,
                  });
                  if (currentIndex < attempts.length - 1) {
                    jumpToQuestion(currentIndex + 1);
                  }
                }}
                className="px-4 py-2 rounded-xl btn-primary text-xs font-extrabold"
              >
                {currentIndex === attempts.length - 1 ? "Save Response" : "Save & Next"}
              </button>
            </div>
          </div>
        </div>

        {/* Question Palette Sidebar */}
        <div className="lg:col-span-4 surface-card rounded-2xl p-5 space-y-4 h-fit">
          <div className="font-bold text-zinc-950 text-sm">Question Palette</div>

          <div className="grid grid-cols-2 gap-2 text-[11px] text-zinc-500">
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded bg-emerald-600 inline-block" />
              Answered ({answeredCount})
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded bg-rose-600 inline-block" />
              Not Answered ({attempts.length - answeredCount - notVisitedCount})
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded bg-zinc-900 inline-block" />
              Marked ({markedCount})
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded bg-zinc-100 border border-zinc-200 inline-block" />
              Not Visited ({notVisitedCount})
            </div>
          </div>

          <div className="grid grid-cols-5 gap-2.5 p-2.5 mt-1 border-t border-zinc-200 max-h-80 overflow-y-auto">
            {visibleIndices.map(({ a, idx }) => {
              const hasAns = a.user_answer !== null && a.user_answer.trim() !== "";
              let btnStyle =
                "bg-white text-zinc-600 border-zinc-200 hover:border-zinc-300";
              if (a.is_marked_review && hasAns) {
                btnStyle =
                  "bg-zinc-900 text-white border-indigo-600 ring-2 ring-emerald-500";
              } else if (a.is_marked_review) {
                btnStyle = "bg-zinc-900 text-white border-indigo-600";
              } else if (hasAns) {
                btnStyle = "bg-emerald-600 text-white border-emerald-500";
              } else if (a.is_visited) {
                btnStyle = "bg-rose-600 text-white border-rose-600";
              }

              const isCurrent = idx === currentIndex;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => jumpToQuestion(idx)}
                  className={`h-10 rounded-xl border-2 text-xs font-extrabold flex items-center justify-center transition-all duration-150 ${btnStyle} ${
                    isCurrent ? "ring-2 ring-offset-2 ring-offset-white ring-zinc-950" : ""
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Submit Confirmation Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="surface-card animate-origin-pop rounded-2xl max-w-md w-full p-6 space-y-4">
            <div>
              <h3 className="font-bold text-base text-zinc-950">
                {isMock ? "Submit Mock Test?" : "Finish Practice Session?"}
              </h3>
              <p className="text-xs text-zinc-500">
                Your answers and analytics will be saved to your database.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center bg-zinc-50 p-3 rounded-xl border border-zinc-200 text-xs">
              <div>
                <div className="text-lg font-bold text-emerald-700">{answeredCount}</div>
                <div className="text-zinc-500">Answered</div>
              </div>
              <div>
                <div className="text-lg font-bold text-indigo-600">{markedCount}</div>
                <div className="text-zinc-500">Marked</div>
              </div>
              <div>
                <div className="text-lg font-bold text-zinc-950">
                  {attempts.length - answeredCount}
                </div>
                <div className="text-zinc-500">Unanswered</div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="px-4 py-2 rounded-xl border border-zinc-200 text-sm font-semibold text-zinc-500 hover:text-zinc-950"
              >
                Continue Solving
              </button>
              <HoldConfirmButton
                idleLabel={submitting ? "Submitting..." : "Hold to Confirm & Submit"}
                holdingLabel="Keep holding..."
                releasedLabel="Released · Keep solving"
                confirmedLabel="Submitted!"
                holdDurationMs={650}
                variant="amber"
                disabled={submitting}
                onConfirm={handleSubmitSession}
                className="px-4 py-2 rounded-xl text-sm font-medium"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
