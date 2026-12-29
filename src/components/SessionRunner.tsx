"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Clock,
  Bookmark,
  CheckCircle2,
  XCircle,
  Flag,
  ChevronLeft,
  ChevronRight,
  Send,
  Lightbulb,
  BookOpen,
  RotateCcw,
  Award,
  AlertTriangle,
  ExternalLink,
  Pause,
} from "lucide-react";
import { MathText } from "./MathText";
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
      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500">
        Loading session...
      </div>
    );
  }

  if (error || !session) {
    return (
      <div className="bg-white rounded-2xl border border-red-200 p-8 text-center">
        <p className="text-red-600 font-semibold mb-4">{error || "Session not found"}</p>
        <Link href="/" className="text-sm font-semibold text-indigo-600 hover:underline">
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
      <div className="space-y-6">
        {/* Result Summary Banner */}
        <div className="gradient-frame-brand p-1.5 rounded-[28px] shadow-md">
          <div className="soft-blush-card rounded-[22px] p-6 sm:p-7">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-rose-100 text-xs font-semibold text-[#14141F] mb-2">
                  <Award className="w-3.5 h-3.5 text-[#FF8259]" />
                  {session.mode === "MOCK" ? "Mock Test Completed" : "Practice Session Completed"}
                </div>
                <h1 className="text-2xl font-extrabold text-[#14141F]">{session.title}</h1>
                <p className="text-slate-600 text-xs mt-1">
                  Marking: +{session.positive_marks} / -{session.negative_marks} · Time Taken:{" "}
                  {formatClock(session.time_taken_sec)}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-white border border-rose-100 rounded-2xl px-4 py-3 text-center shadow-sm">
                  <div className="text-2xl font-extrabold gradient-text-brand">
                    {session.score}
                    <span className="text-sm font-semibold text-slate-400">
                      /{session.max_score}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 font-medium">Score ({pct}%)</div>
                </div>
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-3 text-center">
                  <div className="text-2xl font-bold text-emerald-700">{session.correct_count}</div>
                  <div className="text-[11px] text-emerald-700 font-medium">Correct</div>
                </div>
                <div className="bg-red-50 border border-red-200 rounded-2xl px-4 py-3 text-center">
                  <div className="text-2xl font-bold text-red-700">{session.wrong_count}</div>
                  <div className="text-[11px] text-red-700 font-medium">Wrong</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 text-center shadow-sm">
                  <div className="text-2xl font-bold text-[#14141F]">{session.accuracy}%</div>
                  <div className="text-[11px] text-slate-500 font-medium">
                    Accuracy ({session.unattempted_count} skipped)
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Subject Breakdown */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm overflow-x-auto">
          <h2 className="font-bold text-slate-900 text-sm mb-3">Subject-Wise Breakdown</h2>
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 uppercase">
                <th className="py-2 pr-4">Subject</th>
                <th className="py-2 px-3">Questions</th>
                <th className="py-2 px-3 text-emerald-700">Correct</th>
                <th className="py-2 px-3 text-red-600">Wrong</th>
                <th className="py-2 px-3">Skipped</th>
                <th className="py-2 px-3">Marks</th>
                <th className="py-2 pl-3">Avg Time/Q</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(["Physics", "Chemistry", "Mathematics"] as Subject[]).map((subj) => {
                const st = subjectStats[subj];
                if (st.total === 0) return null;
                return (
                  <tr key={subj}>
                    <td className="py-2.5 pr-4 font-semibold text-slate-900">{subj}</td>
                    <td className="py-2.5 px-3">{st.total}</td>
                    <td className="py-2.5 px-3 font-semibold text-emerald-700">{st.correct}</td>
                    <td className="py-2.5 px-3 font-semibold text-red-600">{st.wrong}</td>
                    <td className="py-2.5 px-3 text-slate-500">{st.unattempted}</td>
                    <td className="py-2.5 px-3 font-bold text-slate-900">{st.marks}</td>
                    <td className="py-2.5 pl-3 text-slate-600">
                      {st.time > 0 && st.total > 0 ? `${Math.round(st.time / st.total)}s` : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Review Filters */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-500 uppercase mr-1">Filter Solutions:</span>
            {["All", "Correct", "Wrong", "Unattempted", "Marked"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setReviewStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  reviewStatusFilter === st
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={reviewSubjectFilter}
              onChange={(e) => setReviewSubjectFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium bg-white"
            >
              <option value="All">All Subjects</option>
              <option value="Physics">Physics</option>
              <option value="Chemistry">Chemistry</option>
              <option value="Mathematics">Mathematics</option>
            </select>
            <select
              value={reviewDifficultyFilter}
              onChange={(e) => setReviewDifficultyFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium bg-white"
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
                className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold"
              >
                {openAttemptSolIds.size >= filteredReview.length && filteredReview.length > 0
                  ? "Hide All Sol"
                  : "Show All Sol"}
              </button>
            )}
            <Link
              href="/reports"
              className="px-3.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800"
            >
              All Reports
            </Link>
          </div>
        </div>

        {/* Question-by-Question Solutions */}
        <div className="space-y-4">
          {attempts.length === 0 ? (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-slate-900">PYQ PDF CBT OMR Answer Sheet &amp; History</div>
                  <p className="text-xs text-slate-500 mt-1">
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
                      className="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      Official Answer Key PDF <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {omrDetails?.pdfUrl && (
                    <a
                      href={omrDetails.pdfUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      Full Question Paper PDF <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {omrDetails?.paperId && (
                    <Link
                      href={`/papers/${omrDetails.paperId}?view=sheet`}
                      className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                    >
                      Re-open CBT Sheet
                    </Link>
                  )}
                </div>
              </div>

              {filteredOmrSheet.length > 0 && (
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm overflow-x-auto">
                  <h3 className="font-bold text-slate-900 text-sm mb-3">
                    Question-by-Question OMR History ({filteredOmrSheet.length} Qs)
                  </h3>
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 uppercase">
                        <th className="py-2 pr-3">Q#</th>
                        <th className="py-2 px-3">Subject</th>
                        <th className="py-2 px-3">Your Answer</th>
                        <th className="py-2 px-3">Official Key</th>
                        <th className="py-2 px-3">Result</th>
                        <th className="py-2 px-3 text-right">Marks</th>
                        <th className="py-2 pl-3 text-right">Solution</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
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
                            <tr className="hover:bg-slate-50/70">
                              <td className="py-2.5 pr-3 font-bold text-slate-900">Q{row.qNum}</td>
                              <td className="py-2.5 px-3 text-slate-700 font-medium">{row.subject}</td>
                              <td className="py-2.5 px-3 font-bold">{row.userAnswer || "—"}</td>
                              <td className="py-2.5 px-3 font-bold text-indigo-700">
                                {effectiveKey ? formatKeyLabel(effectiveKey) : "—"}
                              </td>
                              <td className="py-2.5 px-3">
                                {row.status === "correct" ? (
                                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold">
                                    Right
                                  </span>
                                ) : row.status === "wrong" ? (
                                  <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-bold">
                                    Wrong
                                  </span>
                                ) : row.status === "attempted" ? (
                                  <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold">
                                    Attempted
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">
                                    Skipped
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold">
                                {row.marks > 0 ? `+${row.marks}` : row.marks}
                              </td>
                              <td className="py-2.5 pl-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => void handleToggleOmrSol(row.qNum, row.subject)}
                                  className={`px-3 py-1 rounded-lg font-bold inline-flex items-center gap-1 transition-colors ${
                                    isSolOpen
                                      ? "bg-slate-900 text-white"
                                      : "bg-indigo-50 hover:bg-indigo-100 text-indigo-700"
                                  }`}
                                >
                                  <BookOpen className="w-3 h-3" />
                                  {isSolOpen ? "Hide Sol" : "View Sol"}
                                </button>
                              </td>
                            </tr>
                            {isSolOpen && (
                              <tr className="bg-indigo-50/40">
                                <td colSpan={7} className="p-4 space-y-3">
                                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-100 pb-2.5">
                                    <div className="flex flex-wrap items-center gap-2 text-xs">
                                      <span className="font-bold text-slate-900">
                                        Q{row.qNum} ({qDisplay?.subject ?? row.subject}
                                        {qDisplay?.chapter ? ` · ${qDisplay.chapter}` : ""})
                                      </span>
                                      <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 font-bold">
                                        Official Answer: {formatKeyLabel(effectiveKey)}
                                      </span>
                                      <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold">
                                        Your Answer: {row.userAnswer || "Skipped"} (
                                        {row.marks > 0 ? `+${row.marks}` : row.marks} marks)
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      {questionsPdfPageUrl && (
                                        <button
                                          type="button"
                                          onClick={() => setOmrPdfInline((v) => !v)}
                                          className="px-3 py-1 rounded-lg bg-white border border-indigo-200 text-indigo-700 font-bold text-xs"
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
                                          className="px-3 py-1 rounded-lg bg-slate-900 text-white font-bold text-xs inline-flex items-center gap-1"
                                        >
                                          Answer Key PDF <ExternalLink className="w-3 h-3" />
                                        </a>
                                      )}
                                    </div>
                                  </div>

                                  {omrSolAutoLoading && !solData ? (
                                    <div className="p-4 rounded-xl bg-white border border-indigo-100 text-xs text-slate-600">
                                      Extracting Q{row.qNum} &amp; step-by-step solution from paper...
                                    </div>
                                  ) : qDisplay ? (
                                    <div className="p-4 rounded-xl bg-white border border-indigo-100 space-y-3">
                                      <div className="text-sm text-slate-900 leading-relaxed font-medium">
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
                                                    ? "border-emerald-400 bg-emerald-50 text-emerald-900 font-semibold"
                                                    : "border-slate-200 bg-slate-50 text-slate-700"
                                                }`}
                                              >
                                                <span className="font-bold">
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
                                        <div className="flex items-start gap-2 text-xs text-indigo-900 bg-indigo-50/70 px-3 py-2 rounded-lg border border-indigo-100">
                                          <Lightbulb className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                                          <div>
                                            <span className="font-bold">Key Formula: </span>
                                            <MathText text={qDisplay.formula_hint} />
                                          </div>
                                        </div>
                                      )}

                                      {hasRealSteps ? (
                                        <div className="rounded-xl bg-emerald-50/50 border border-emerald-200 p-3.5 space-y-1.5">
                                          <div className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                                            <BookOpen className="w-3.5 h-3.5" />
                                            Step-by-Step Solution
                                          </div>
                                          <div className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                                            <MathText text={qDisplay.solution_steps} />
                                          </div>
                                        </div>
                                      ) : (
                                        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 space-y-2 text-xs">
                                          <div className="font-bold text-amber-900">
                                            Official Answer: {formatKeyLabel(effectiveKey)}
                                          </div>
                                          <p className="text-amber-800">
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
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold"
                                          >
                                            Lookup Full Worked Solution <ExternalLink className="w-3 h-3" />
                                          </a>
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <div className="p-4 rounded-xl bg-white border border-indigo-100 space-y-2.5 text-xs">
                                      {solData?.pdfQuestionText ? (
                                        <div className="text-sm text-slate-900 leading-relaxed whitespace-pre-line bg-slate-50 p-3 rounded-lg border border-slate-200">
                                          {solData.pdfQuestionText}
                                        </div>
                                      ) : (
                                        <div className="text-slate-600">
                                          This PDF question uses diagram/math glyphs. Check Page{" "}
                                          <strong>{solData?.pageNum ?? 1}</strong> below or search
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
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold"
                                          >
                                            Lookup Detailed Worked Solution{" "}
                                            <ExternalLink className="w-3 h-3" />
                                          </a>
                                        )}

                                        <div className="flex items-center gap-1.5">
                                          <input
                                            type="text"
                                            value={omrSolSearch}
                                            onChange={(e) => setOmrSolSearch(e.target.value)}
                                            placeholder={`Search DB by keyword for Q${row.qNum}...`}
                                            className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs w-52"
                                          />
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void fetchOmrSolvedMatch(row.subject, omrSolSearch)
                                            }
                                            className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-bold text-xs"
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
                                      className="w-full h-[380px] rounded-xl border border-slate-200 bg-white"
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
              <div
                key={a.id}
                className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold">
                      Q{a.question_order}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold">
                      {q.subject} · {q.chapter}
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                        q.difficulty === "Easy"
                          ? "bg-emerald-50 text-emerald-700"
                          : q.difficulty === "Medium"
                          ? "bg-amber-50 text-amber-700"
                          : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {q.difficulty}
                    </span>
                    {q.year && (
                      <span className="text-xs text-slate-500">
                        {q.year} {q.shift ? `(${q.shift})` : ""}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span className="text-xs text-slate-500">{a.time_spent_sec}s</span>
                    {!isAttempted ? (
                      <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 text-xs font-bold">
                        Skipped (0)
                      </span>
                    ) : a.is_correct ? (
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Correct (+{a.marks_awarded})
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 text-xs font-bold flex items-center gap-1">
                        <XCircle className="w-3.5 h-3.5" /> Wrong ({a.marks_awarded})
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleAttemptSolution(a.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                        openAttemptSolIds.has(a.id)
                          ? "bg-slate-900 text-white"
                          : "bg-indigo-50 hover:bg-indigo-100 text-indigo-700"
                      }`}
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      {openAttemptSolIds.has(a.id) ? "Hide Sol" : "View Sol"}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleBookmark(q.id)}
                      className={`p-1.5 rounded-lg border transition-colors ${
                        isBookmarked
                          ? "bg-amber-50 border-amber-300 text-amber-600"
                          : "border-slate-200 text-slate-400 hover:text-amber-500"
                      }`}
                      title="Bookmark question"
                    >
                      <Bookmark className={`w-4 h-4 ${isBookmarked ? "fill-current" : ""}`} />
                    </button>
                  </div>
                </div>

                <div className="text-slate-900 text-[15px] leading-relaxed">
                  <MathText text={q.question_text} />
                </div>

                {q.type === "MCQ" && q.options ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt, idx) => {
                      const idxStr = String(idx);
                      const isCorrectOpt = q.correct_answer === idxStr;
                      const isUserOpt = a.user_answer === idxStr;
                      let style = "border-slate-200 bg-slate-50/50 text-slate-700";
                      if (isCorrectOpt) {
                        style = "border-emerald-500 bg-emerald-50 text-emerald-900 font-medium";
                      } else if (isUserOpt && !isCorrectOpt) {
                        style = "border-red-400 bg-red-50 text-red-900";
                      }
                      return (
                        <div
                          key={idx}
                          className={`px-3.5 py-2.5 rounded-xl border text-sm flex items-start gap-2.5 ${style}`}
                        >
                          <span className="font-bold shrink-0">
                            ({String.fromCharCode(65 + idx)})
                          </span>
                          <div className="flex-1">
                            <MathText text={opt} />
                          </div>
                          {isCorrectOpt && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          )}
                          {isUserOpt && !isCorrectOpt && (
                            <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-4 text-sm bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                    <div>
                      Your Answer:{" "}
                      <span
                        className={`font-bold ${
                          a.is_correct ? "text-emerald-700" : "text-red-600"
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
                  <div className="rounded-xl bg-indigo-50/60 border border-indigo-100 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 font-bold">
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
                      <div className="flex items-start gap-2 text-xs text-indigo-800 bg-white/80 px-3 py-2 rounded-lg border border-indigo-100">
                        <Lightbulb className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-bold">Key Formula / Concept: </span>
                          <MathText text={q.formula_hint} />
                        </div>
                      </div>
                    )}
                    <div className="text-xs font-bold uppercase tracking-wider text-indigo-800 flex items-center gap-1.5 pt-1">
                      <BookOpen className="w-3.5 h-3.5" />
                      Step-by-Step Solution
                    </div>
                    <div className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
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
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold"
                        >
                          Search Full Worked Derivation{" "}
                          <ExternalLink className="w-3 h-3" />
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
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-4 max-w-lg mx-auto">
        <h2 className="font-bold text-lg text-slate-900">{session.title}</h2>
        <p className="text-sm text-slate-600">
          This PYQ paper is on hold (`In Progress`). Resume in the live split-screen CBT OMR
          workspace right where you left off.
        </p>
        <Link
          href={`/papers/${omrDetails.paperId}?sessionId=${session.id}`}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold"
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
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 px-5 py-3.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span
              className={`px-2.5 py-0.5 rounded-md text-xs font-bold ${
                isMock ? "bg-indigo-100 text-indigo-700" : "bg-emerald-100 text-emerald-700"
              }`}
            >
              {isMock ? "MOCK TEST" : "PRACTICE"}
            </span>
            <h1 className="font-bold text-slate-900 text-sm sm:text-base">{session.title}</h1>
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            Question {currentIndex + 1} of {attempts.length} · Marking: +{session.positive_marks} / -
            {session.negative_marks}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div
            className={`px-3.5 py-2 rounded-xl border font-mono text-sm font-bold flex items-center gap-2 ${
              isLowTime
                ? "bg-red-50 border-red-300 text-red-700 animate-pulse"
                : "bg-slate-50 border-slate-200 text-slate-800"
            }`}
          >
            <Clock className="w-4 h-4" />
            {remainingSec !== null ? (
              <span>Time Left: {formatClock(remainingSec)}</span>
            ) : (
              <span>Elapsed: {formatClock(elapsedSec)}</span>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleHoldSession()}
            className="px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs sm:text-sm font-semibold flex items-center gap-1.5"
            title="Hold test and resume later from Reports"
          >
            <Pause className="w-4 h-4" />
            Hold &amp; Exit
          </button>

          <button
            type="button"
            onClick={() => setShowSubmitModal(true)}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <Send className="w-4 h-4" />
            {isMock ? "Submit Test" : "Finish & Save"}
          </button>
        </div>
      </div>

      {/* Subject Tabs (only for subjects present in this test) */}
      {presentSubjects.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {(presentSubjects.length > 1 ? ["All", ...presentSubjects] : presentSubjects).map(
            (subj) => (
            <button
              key={subj}
              type="button"
              onClick={() => {
                setSubjectFilter(subj);
                if (subj !== "All") {
                  const firstIdx = attempts.findIndex((a) => a.question?.subject === subj);
                  if (firstIdx !== -1) jumpToQuestion(firstIdx);
                }
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                subjectFilter === subj
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {subj}
            </button>
          )
          )}
        </div>
      )}

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Question Card */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between space-y-6">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold">
                  Q{currentIndex + 1}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold">
                  {currentQ.subject} · {currentQ.chapter}
                </span>
                <span
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                    currentQ.difficulty === "Easy"
                      ? "bg-emerald-50 text-emerald-700"
                      : currentQ.difficulty === "Medium"
                      ? "bg-amber-50 text-amber-700"
                      : "bg-rose-50 text-rose-700"
                  }`}
                >
                  {currentQ.difficulty}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium">
                  {currentQ.type === "MCQ" ? "Single Correct MCQ" : "Numerical"}
                </span>
              </div>

              <button
                type="button"
                onClick={() => toggleBookmark(currentQ.id)}
                className={`p-2 rounded-lg border transition-colors ${
                  bookmarkedIds.has(currentQ.id)
                    ? "bg-amber-50 border-amber-300 text-amber-600"
                    : "border-slate-200 text-slate-400 hover:text-amber-500"
                }`}
                title="Bookmark question"
              >
                <Bookmark
                  className={`w-4 h-4 ${bookmarkedIds.has(currentQ.id) ? "fill-current" : ""}`}
                />
              </button>
            </div>

            <div className="text-slate-900 text-base leading-relaxed">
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
                    "border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/30";
                  if (isCorrectOpt) {
                    cardClass = "border-emerald-500 bg-emerald-50";
                  } else if (isWrongSelected) {
                    cardClass = "border-red-400 bg-red-50";
                  } else if (selected) {
                    cardClass = "border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600";
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={revealed}
                      onClick={() => saveAttemptPatch(currentAttempt, { userAnswer: idxStr })}
                      className={`w-full text-left px-4 py-3 rounded-xl border text-sm flex items-start gap-3 transition-all ${cardClass}`}
                    >
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                          selected
                            ? "bg-indigo-600 text-white"
                            : "bg-slate-100 text-slate-700"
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
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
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
                    className="w-56 px-4 py-2.5 rounded-xl border border-slate-300 bg-white font-mono text-sm font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50 flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {checking ? "Checking..." : "Check Answer & View Solution"}
                  </button>
                ) : (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      {currentAttempt.is_correct ? (
                        <span className="text-sm font-bold text-emerald-700 flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4" />
                          Correct! (+{currentAttempt.marks_awarded} marks)
                        </span>
                      ) : (
                        <span className="text-sm font-bold text-red-700 flex items-center gap-1.5">
                          <XCircle className="w-4 h-4" />
                          Incorrect ({currentAttempt.marks_awarded} marks) · Correct Answer:{" "}
                          {currentQ.type === "MCQ"
                            ? String.fromCharCode(65 + Number(currentQ.correct_answer))
                            : currentQ.correct_answer}
                        </span>
                      )}
                    </div>

                    {currentQ.formula_hint && (
                      <div className="text-xs bg-white px-3 py-2 rounded-lg border border-indigo-100 text-indigo-800">
                        <span className="font-bold">Formula / Hint: </span>
                        <MathText text={currentQ.formula_hint} />
                      </div>
                    )}

                    <div className="text-sm text-slate-800 leading-relaxed">
                      <MathText text={currentQ.solution_steps} />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom Controls */}
          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => jumpToQuestion(currentIndex - 1)}
                disabled={currentIndex === 0}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" />
                Previous
              </button>
              <button
                type="button"
                onClick={() => saveAttemptPatch(currentAttempt, { userAnswer: null })}
                disabled={!isMock && currentAttempt.is_correct !== null}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40 flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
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
                className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${
                  currentAttempt.is_marked_review
                    ? "bg-purple-600 text-white border-purple-600"
                    : "border-purple-300 text-purple-700 hover:bg-purple-50"
                }`}
              >
                <Flag className="w-3.5 h-3.5" />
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
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1"
              >
                {currentIndex === attempts.length - 1 ? "Save Response" : "Save & Next"}
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Question Palette Sidebar */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4 h-fit">
          <div className="font-bold text-slate-900 text-sm">Question Palette</div>

          <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600">
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded bg-emerald-500 inline-block" />
              Answered ({answeredCount})
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded bg-rose-500 inline-block" />
              Not Answered ({attempts.length - answeredCount - notVisitedCount})
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded bg-purple-600 inline-block" />
              Marked ({markedCount})
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded bg-slate-200 inline-block" />
              Not Visited ({notVisitedCount})
            </div>
          </div>

          <div className="grid grid-cols-5 gap-2.5 p-2.5 mt-1 border-t border-slate-100 max-h-80 overflow-y-auto">
            {visibleIndices.map(({ a, idx }) => {
              const hasAns = a.user_answer !== null && a.user_answer.trim() !== "";
              let btnStyle = "bg-slate-100 text-slate-700 border-slate-200 hover:border-slate-400";
              if (a.is_marked_review && hasAns) {
                btnStyle = "bg-purple-600 text-white border-purple-700 ring-2 ring-emerald-400";
              } else if (a.is_marked_review) {
                btnStyle = "bg-purple-600 text-white border-purple-700";
              } else if (hasAns) {
                btnStyle = "bg-emerald-500 text-white border-emerald-600";
              } else if (a.is_visited) {
                btnStyle = "bg-rose-500 text-white border-rose-600";
              }

              const isCurrent = idx === currentIndex;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => jumpToQuestion(idx)}
                  className={`h-10 rounded-xl border-2 text-xs font-bold flex items-center justify-center transition-colors ${btnStyle} ${
                    isCurrent ? "ring-2 ring-offset-2 ring-slate-900" : ""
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
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-3 text-slate-900">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base">
                  {isMock ? "Submit Mock Test?" : "Finish Practice Session?"}
                </h3>
                <p className="text-xs text-slate-500">
                  Your answers and analytics will be saved to your database.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
              <div>
                <div className="text-lg font-bold text-emerald-600">{answeredCount}</div>
                <div className="text-slate-500">Answered</div>
              </div>
              <div>
                <div className="text-lg font-bold text-purple-600">{markedCount}</div>
                <div className="text-slate-500">Marked</div>
              </div>
              <div>
                <div className="text-lg font-bold text-slate-700">
                  {attempts.length - answeredCount}
                </div>
                <div className="text-slate-500">Unanswered</div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Continue Solving
              </button>
              <button
                type="button"
                onClick={handleSubmitSession}
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-60"
              >
                {submitting ? "Submitting..." : "Confirm & View Solutions"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
