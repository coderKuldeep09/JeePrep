"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import { useNavigationHandoff } from "./NavigationHandoff";
import { useExamLock } from "./ExamLockContext";
import { MathText } from "./MathText";
import {
  HoldConfirmButton,
  LiquidBookmarkButton,
  OriginSelect,
  SkeletonHandoff,
  TabPillGlide,
  useTabHandoff,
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
  const { navigate } = useNavigationHandoff();
  const { setExamLock } = useExamLock();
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
  const [subjectFilter, subjectHandingOff, switchSubjectTab] = useTabHandoff<string>("All", 1000);
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);

  // Completed review filters & View Sol toggles
  const [reviewStatusFilter, reviewHandingOff, switchReviewStatusTab] =
    useTabHandoff<string>("All", 1000);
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
    try {
      const preloadKey = `jee_preload_session_${sessionId}`;
      const rawPreload =
        typeof window !== "undefined" ? window.sessionStorage.getItem(preloadKey) : null;
      if (rawPreload) {
        window.sessionStorage.removeItem(preloadKey);
        const preloaded = JSON.parse(rawPreload);
        if (preloaded?.session && Array.isArray(preloaded.attempts)) {
          setSession(preloaded.session);
          setAttempts(preloaded.attempts);
          setOmrDetails(preloaded.omrDetails ?? null);
          setBookmarkedIds(new Set(preloaded.bookmarkedIds ?? []));
          setElapsedSec(preloaded.session.time_taken_sec ?? 0);
          elapsedRef.current = preloaded.session.time_taken_sec ?? 0;
          questionStartRef.current = Date.now();
          setError(null);
          setLoading(false);
          return;
        }
      }
    } catch {
      // ignore corrupted preload and fall back to GET
    }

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
    setExamLock(false);
    navigate("/reports");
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
      setExamLock(false);
      await loadSession();
      await syncBackupToBrowser();
    } catch {
      setError("Failed to submit session");
    } finally {
      setSubmitting(false);
    }
  }, [sessionId, submitting, loadSession, setExamLock]);

  // Lock navigation while an exam (Mock / Practice) is IN_PROGRESS
  useEffect(() => {
    const active = Boolean(session && session.status === "IN_PROGRESS");
    const reason =
      session?.mode === "MOCK" ? "Mock Test Locked" : "Practice Session Locked";
    setExamLock(active, reason);
    return () => setExamLock(false);
  }, [session?.status, session?.mode, setExamLock]);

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

  function saveAttemptPatch(
    attempt: SessionAttempt,
    updates: {
      userAnswer?: string | null;
      isMarkedReview?: boolean;
      isVisited?: boolean;
      nextQuestionId?: number;
      checkNow?: boolean;
    }
  ): Promise<void> {
    const nextTime = getUpdatedQuestionTime(attempt);
    // Optimistically update local time, active attempt, and target visited state immediately (0ms UI)
    setAttempts((prev) =>
      prev.map((a) => {
        if (a.question_id === attempt.question_id) {
          return {
            ...a,
            user_answer: updates.userAnswer !== undefined ? updates.userAnswer : a.user_answer,
            is_marked_review:
              updates.isMarkedReview !== undefined ? updates.isMarkedReview : a.is_marked_review,
            is_visited: updates.isVisited !== undefined ? updates.isVisited : a.is_visited,
            time_spent_sec: nextTime,
          };
        }
        if (updates.nextQuestionId && a.question_id === updates.nextQuestionId && !a.is_visited) {
          return { ...a, is_visited: true };
        }
        return a;
      })
    );

    return fetch(`/api/sessions/${sessionId}/attempt`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        questionId: attempt.question_id,
        userAnswer: updates.userAnswer,
        isMarkedReview: updates.isMarkedReview,
        isVisited: updates.isVisited,
        nextQuestionId: updates.nextQuestionId,
        timeSpentSec: nextTime,
        elapsedSessionSec: elapsedRef.current,
        checkNow: updates.checkNow,
      }),
    })
      .then(async (res) => {
        if (!res.ok || !updates.checkNow) return;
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
      })
      .catch(() => {});
  }

  function jumpToQuestion(nextIdx: number) {
    if (nextIdx < 0 || nextIdx >= attempts.length) return;
    const current = attempts[currentIndex];
    const target = attempts[nextIdx];
    questionStartRef.current = Date.now();
    // Instant question switch — zero await before UI renders next question
    setCurrentIndex(nextIdx);
    if (current && session?.status === "IN_PROGRESS") {
      void saveAttemptPatch(current, {
        isVisited: true,
        nextQuestionId: target?.question_id,
      });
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
      <div className="espresso-card rounded-2xl border-[#D94E3E]/40 p-8 text-center">
        <p className="text-[#F79A8E] font-semibold mb-4">{error || "Session not found"}</p>
        <Link href="/dashboard" className="text-sm font-semibold text-[#F4BE52] hover:underline">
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
      <div className="space-y-6 animate-reveal w-full min-w-0">
        {/* Result Summary Banner */}
        <div className="gradient-frame-brand p-[2px] rounded-[28px] shadow-[0_22px_60px_-18px_rgba(229,169,60,0.22)]">
          <div className="soft-blush-card rounded-[26px] p-6 sm:p-7">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div>
                <div className="inline-block px-3 py-1 rounded-full bg-[#221912] border border-[#E5A93C]/35 text-xs font-semibold text-[#F4BE52] mb-2">
                  {session.mode === "MOCK" ? "Mock Test Completed" : "Practice Session Completed"}
                </div>
                <h1 className="text-2xl font-extrabold text-[#F6EFE6]">{session.title}</h1>
                <p className="text-[#AB9884] text-xs mt-1">
                  Marking: +{session.positive_marks} / -{session.negative_marks} · Time Taken:{" "}
                  {formatClock(session.time_taken_sec)}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-[#18120D] border border-[#E5A93C]/35 rounded-2xl px-4 py-3 text-center">
                  <div className="text-2xl font-extrabold gradient-text-brand">
                    {session.score}
                    <span className="text-sm font-semibold text-[#AB9884]">
                      /{session.max_score}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#AB9884] font-medium">Score ({pct}%)</div>
                </div>
                <div className="bg-[#142019] border border-[#38C993]/35 rounded-2xl px-4 py-3 text-center">
                  <div className="text-2xl font-bold text-[#38C993]">{session.correct_count}</div>
                  <div className="text-[11px] text-[#38C993] font-medium">Correct</div>
                </div>
                <div className="bg-[#231412] border border-[#D94E3E]/40 rounded-2xl px-4 py-3 text-center">
                  <div className="text-2xl font-bold text-[#D94E3E]">{session.wrong_count}</div>
                  <div className="text-[11px] text-[#F79A8E] font-medium">Wrong</div>
                </div>
                <div className="bg-[#18120D] border border-[#36271C] rounded-2xl px-4 py-3 text-center">
                  <div className="text-2xl font-bold text-[#F6EFE6]">{session.accuracy}%</div>
                  <div className="text-[11px] text-[#AB9884] font-medium">
                    Accuracy ({session.unattempted_count} skipped)
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Subject Breakdown */}
        <div className="espresso-card rounded-2xl p-4 sm:p-5 space-y-3 min-w-0">
          <h2 className="font-bold text-[#F6EFE6] text-sm">Subject-Wise Breakdown</h2>
          <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-sm text-left">
            <thead>
              <tr className="border-b border-[#36271C] text-xs text-[#AB9884] uppercase">
                <th className="py-2 pr-4">Subject</th>
                <th className="py-2 px-3">Questions</th>
                <th className="py-2 px-3 text-[#38C993]">Correct</th>
                <th className="py-2 px-3 text-[#D94E3E]">Wrong</th>
                <th className="py-2 px-3">Skipped</th>
                <th className="py-2 px-3">Marks</th>
                <th className="py-2 pl-3">Avg Time/Q</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#36271C]/60">
              {(["Physics", "Chemistry", "Mathematics"] as Subject[]).map((subj) => {
                const st = subjectStats[subj];
                if (st.total === 0) return null;
                return (
                  <tr key={subj}>
                    <td className="py-2.5 pr-4 font-semibold text-[#F6EFE6]">{subj}</td>
                    <td className="py-2.5 px-3">{st.total}</td>
                    <td className="py-2.5 px-3 font-semibold text-[#38C993]">{st.correct}</td>
                    <td className="py-2.5 px-3 font-semibold text-[#D94E3E]">{st.wrong}</td>
                    <td className="py-2.5 px-3 text-[#AB9884]">{st.unattempted}</td>
                    <td className="py-2.5 px-3 font-bold text-[#F4BE52]">{st.marks}</td>
                    <td className="py-2.5 pl-3 text-[#B8A592]">
                      {st.time > 0 && st.total > 0 ? `${Math.round(st.time / st.total)}s` : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </div>

        {/* Review Filters */}
        <div className="espresso-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0 max-w-full flex-1">
            <span className="text-xs font-bold text-[#AB9884] uppercase shrink-0">Filter Solutions:</span>
            <TabPillGlide
              activeId={reviewStatusFilter}
              onSelect={switchReviewStatusTab}
              items={["All", "Correct", "Wrong", "Unattempted", "Marked"].map((st) => ({
                id: st,
                label: st,
              }))}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <OriginSelect
              value={reviewSubjectFilter}
              onChange={setReviewSubjectFilter}
              className="w-36"
              options={[
                { value: "All", label: "All Subjects" },
                { value: "Physics", label: "Physics" },
                { value: "Chemistry", label: "Chemistry" },
                { value: "Mathematics", label: "Mathematics" },
              ]}
            />
            <OriginSelect
              value={reviewDifficultyFilter}
              onChange={setReviewDifficultyFilter}
              className="w-36"
              options={[
                { value: "All", label: "All Difficulties" },
                { value: "Easy", label: "Easy" },
                { value: "Medium", label: "Medium" },
                { value: "Hard", label: "Hard" },
              ]}
            />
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
                className="px-3 py-1.5 rounded-lg bg-[#2C2014] border border-[#E5A93C]/40 hover:border-[#E5A93C] text-[#F4BE52] text-xs font-semibold"
              >
                {openAttemptSolIds.size >= filteredReview.length && filteredReview.length > 0
                  ? "Hide All Sol"
                  : "Show All Sol"}
              </button>
            )}
            <Link
              href="/reports"
              className="px-3.5 py-1.5 rounded-lg bg-[#241B14] border border-[#3E2D20] hover:border-[#E5A93C]/60 text-xs font-semibold text-[#F6EFE6]"
            >
              All Reports
            </Link>
          </div>
        </div>

        {/* Question-by-Question Solutions */}
        <div className="space-y-4">
          {attempts.length === 0 ? (
            <div className="space-y-4">
              <div className="espresso-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-[#F6EFE6]">PYQ PDF CBT OMR Answer Sheet &amp; History</div>
                  <p className="text-xs text-[#AB9884] mt-1">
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
                      className="px-3.5 py-2 rounded-xl bg-[#2C2014] border border-[#E5A93C]/40 text-[#F4BE52] text-xs font-semibold"
                    >
                      Official Answer Key PDF
                    </a>
                  )}
                  {omrDetails?.pdfUrl && (
                    <a
                      href={omrDetails.pdfUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3.5 py-2 rounded-xl bg-[#241B14] border border-[#3E2D20] text-[#F6EFE6] text-xs font-semibold"
                    >
                      Full Question Paper PDF
                    </a>
                  )}
                  {omrDetails?.paperId && (
                    <Link
                      href={`/papers/${omrDetails.paperId}`}
                      className="px-3.5 py-2 rounded-xl gradient-btn-brand text-xs font-extrabold"
                    >
                      Re-open CBT OMR
                    </Link>
                  )}
                </div>
              </div>

              {filteredOmrSheet.length > 0 && (
                <div className="espresso-card rounded-2xl p-5 overflow-x-auto">
                  <h3 className="font-bold text-[#F6EFE6] text-sm mb-3">
                    Question-by-Question OMR History ({filteredOmrSheet.length} Qs)
                  </h3>
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-[#36271C] text-[#AB9884] uppercase">
                        <th className="py-2 pr-3">Q#</th>
                        <th className="py-2 px-3">Subject</th>
                        <th className="py-2 px-3">Your Answer</th>
                        <th className="py-2 px-3">Official Key</th>
                        <th className="py-2 px-3">Result</th>
                        <th className="py-2 px-3 text-right">Marks</th>
                        <th className="py-2 pl-3 text-right">Solution</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#36271C]/60">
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
                            <tr className="hover:bg-[#1E1610]">
                              <td className="py-2.5 pr-3 font-bold text-[#F6EFE6]">Q{row.qNum}</td>
                              <td className="py-2.5 px-3 text-[#B8A592] font-medium">{row.subject}</td>
                              <td className="py-2.5 px-3 font-bold text-[#F6EFE6]">{row.userAnswer || "—"}</td>
                              <td className="py-2.5 px-3 font-bold text-[#F4BE52]">
                                {effectiveKey ? formatKeyLabel(effectiveKey) : "—"}
                              </td>
                              <td className="py-2.5 px-3">
                                {row.status === "correct" ? (
                                  <span className="px-2 py-0.5 rounded bg-[#38C993]/15 text-[#38C993] font-bold">
                                    Right
                                  </span>
                                ) : row.status === "wrong" ? (
                                  <span className="px-2 py-0.5 rounded bg-[#D94E3E]/15 text-[#F79A8E] font-bold">
                                    Wrong
                                  </span>
                                ) : row.status === "attempted" ? (
                                  <span className="px-2 py-0.5 rounded bg-[#E5A93C]/15 text-[#F4BE52] font-bold">
                                    Attempted
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded bg-[#241B14] text-[#AB9884] font-semibold">
                                    Skipped
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-[#F6EFE6]">
                                {row.marks > 0 ? `+${row.marks}` : row.marks}
                              </td>
                              <td className="py-2.5 pl-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => void handleToggleOmrSol(row.qNum, row.subject)}
                                  className={`px-3 py-1 rounded-lg font-bold transition-colors ${
                                    isSolOpen
                                      ? "bg-[#E5A93C] text-[#140D07]"
                                      : "bg-[#241B14] border border-[#3E2D20] hover:border-[#E5A93C]/60 text-[#F4BE52]"
                                  }`}
                                >
                                  {isSolOpen ? "Hide Sol" : "View Sol"}
                                </button>
                              </td>
                            </tr>
                            {isSolOpen && (
                              <tr className="bg-[#140E0A]">
                                <td colSpan={7} className="p-4 space-y-3 animate-origin-pop">
                                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#36271C] pb-2.5">
                                    <div className="flex flex-wrap items-center gap-2 text-xs">
                                      <span className="font-bold text-[#F6EFE6]">
                                        Q{row.qNum} ({qDisplay?.subject ?? row.subject}
                                        {qDisplay?.chapter ? ` · ${qDisplay.chapter}` : ""})
                                      </span>
                                      <span className="px-2.5 py-1 rounded-lg bg-[#38C993]/15 text-[#38C993] font-bold">
                                        Official Answer: {formatKeyLabel(effectiveKey)}
                                      </span>
                                      <span className="px-2.5 py-1 rounded-lg bg-[#1E1610] border border-[#36271C] text-[#B8A592] font-semibold">
                                        Your Answer: {row.userAnswer || "Skipped"} (
                                        {row.marks > 0 ? `+${row.marks}` : row.marks} marks)
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      {questionsPdfPageUrl && (
                                        <button
                                          type="button"
                                          onClick={() => setOmrPdfInline((v) => !v)}
                                          className="px-3 py-1 rounded-lg bg-[#241B14] border border-[#E5A93C]/40 text-[#F4BE52] font-bold text-xs"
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
                                          className="px-3 py-1 rounded-lg gradient-btn-brand font-extrabold text-xs"
                                        >
                                          Answer Key PDF
                                        </a>
                                      )}
                                    </div>
                                  </div>

                                  {omrSolAutoLoading && !solData ? (
                                    <SkeletonHandoff lines={3} />
                                  ) : qDisplay ? (
                                    <div className="p-4 rounded-xl bg-[#1A130D] border border-[#36271C] space-y-3">
                                      <div className="text-sm text-[#F6EFE6] leading-relaxed font-medium">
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
                                                    ? "border-[#38C993] bg-[#142019] text-[#F6EFE6] font-semibold"
                                                    : "border-[#36271C] bg-[#140E0A] text-[#B8A592]"
                                                }`}
                                              >
                                                <span className="font-bold text-[#F4BE52]">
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
                                        <div className="text-xs text-[#F4BE52] bg-[#140E0A] px-3 py-2 rounded-lg border border-[#36271C]">
                                          <span className="font-bold">Key Formula: </span>
                                          <MathText text={qDisplay.formula_hint} />
                                        </div>
                                      )}

                                      {hasRealSteps ? (
                                        <div className="rounded-xl bg-[#142019] border border-[#38C993]/35 p-3.5 space-y-1.5">
                                          <div className="text-xs font-bold uppercase tracking-wider text-[#38C993]">
                                            Step-by-Step Solution
                                          </div>
                                          <div className="text-sm text-[#F6EFE6] leading-relaxed whitespace-pre-line">
                                            <MathText text={qDisplay.solution_steps} />
                                          </div>
                                        </div>
                                      ) : (
                                        <div className="rounded-xl bg-[#241B14] border border-[#E5A93C]/35 p-3.5 space-y-2 text-xs">
                                          <div className="font-bold text-[#F4BE52]">
                                            Official Answer: {formatKeyLabel(effectiveKey)}
                                          </div>
                                          <p className="text-[#B8A592]">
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
                                            className="inline-block px-3 py-1.5 rounded-lg gradient-btn-brand font-extrabold"
                                          >
                                            Lookup Full Worked Solution
                                          </a>
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <div className="p-4 rounded-xl bg-[#1A130D] border border-[#36271C] space-y-2.5 text-xs">
                                      {solData?.pdfQuestionText ? (
                                        <div className="text-sm text-[#F6EFE6] leading-relaxed whitespace-pre-line bg-[#140E0A] p-3 rounded-lg border border-[#36271C]">
                                          {solData.pdfQuestionText}
                                        </div>
                                      ) : (
                                        <div className="text-[#B8A592]">
                                          This PDF question uses diagram/math glyphs. Check Page{" "}
                                          <strong className="text-[#F6EFE6]">{solData?.pageNum ?? 1}</strong> below or search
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
                                            className="inline-block px-3 py-1.5 rounded-lg gradient-btn-brand font-extrabold"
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
                                            className="px-2.5 py-1 rounded-lg bg-[#140E0A] border border-[#36271C] text-[#F6EFE6] text-xs w-52"
                                          />
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void fetchOmrSolvedMatch(row.subject, omrSolSearch)
                                            }
                                            className="px-2.5 py-1 rounded-lg bg-[#E5A93C] text-[#140D07] font-bold text-xs"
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
                                      className="w-full h-[380px] rounded-xl border border-[#36271C] bg-[#FAF6F0]"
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
          {reviewHandingOff ? (
            <div className="space-y-3 animate-handoff-enter">
              <SkeletonHandoff lines={3} />
              <SkeletonHandoff lines={3} />
            </div>
          ) : (
            filteredReview.map((a) => {
            const q = a.question!;
            const isBookmarked = bookmarkedIds.has(q.id);
            const isAttempted = a.user_answer !== null && a.user_answer.trim() !== "";
            return (
              <div key={a.id} className="espresso-card rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-[#E5A93C] text-[#140D07] text-xs font-extrabold">
                      Q{a.question_order}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-[#E5A93C]/15 text-[#F4BE52] text-xs font-semibold">
                      {q.subject} · {q.chapter}
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                        q.difficulty === "Easy"
                          ? "bg-[#38C993]/15 text-[#38C993]"
                          : q.difficulty === "Medium"
                          ? "bg-[#E5A93C]/15 text-[#F4BE52]"
                          : "bg-[#D94E3E]/15 text-[#F79A8E]"
                      }`}
                    >
                      {q.difficulty}
                    </span>
                    {q.year && (
                      <span className="text-xs text-[#AB9884]">
                        {q.year} {q.shift ? `(${q.shift})` : ""}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span className="text-xs text-[#AB9884]">{a.time_spent_sec}s</span>
                    {!isAttempted ? (
                      <span className="px-2.5 py-1 rounded-lg bg-[#241B14] text-[#AB9884] text-xs font-bold">
                        Skipped (0)
                      </span>
                    ) : a.is_correct ? (
                      <span className="px-2.5 py-1 rounded-lg bg-[#38C993]/15 text-[#38C993] text-xs font-bold">
                        Correct (+{a.marks_awarded})
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-lg bg-[#D94E3E]/15 text-[#F79A8E] text-xs font-bold">
                        Wrong ({a.marks_awarded})
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleAttemptSolution(a.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                        openAttemptSolIds.has(a.id)
                          ? "bg-[#E5A93C] text-[#140D07]"
                          : "bg-[#241B14] border border-[#3E2D20] hover:border-[#E5A93C]/60 text-[#F4BE52]"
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

                <div className="text-[#F6EFE6] text-[15px] leading-relaxed min-w-0 overflow-x-auto">
                  <MathText text={q.question_text} />
                </div>

                {q.type === "MCQ" && q.options ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt, idx) => {
                      const idxStr = String(idx);
                      const isCorrectOpt = q.correct_answer === idxStr;
                      const isUserOpt = a.user_answer === idxStr;
                      let style = "border-[#36271C] bg-[#140E0A] text-[#B8A592]";
                      if (isCorrectOpt) {
                        style = "border-[#38C993] bg-[#142019] text-[#F6EFE6] font-medium";
                      } else if (isUserOpt && !isCorrectOpt) {
                        style = "border-[#D94E3E] bg-[#231412] text-[#F7C5BE]";
                      }
                      return (
                        <div
                          key={idx}
                          className={`px-3.5 py-2.5 rounded-xl border text-sm flex items-start gap-2.5 ${style}`}
                        >
                          <span className="font-bold shrink-0 text-[#F4BE52]">
                            ({String.fromCharCode(65 + idx)})
                          </span>
                          <div className="flex-1">
                            <MathText text={opt} />
                          </div>
                          {isCorrectOpt && (
                            <span className="text-[11px] font-bold text-[#38C993] shrink-0">
                              Correct
                            </span>
                          )}
                          {isUserOpt && !isCorrectOpt && (
                            <span className="text-[11px] font-bold text-[#D94E3E] shrink-0">
                              Your Pick
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-4 text-sm bg-[#140E0A] p-3.5 rounded-xl border border-[#36271C]">
                    <div>
                      Your Answer:{" "}
                      <span
                        className={`font-bold ${
                          a.is_correct ? "text-[#38C993]" : "text-[#D94E3E]"
                        }`}
                      >
                        {isAttempted ? a.user_answer : "Not Attempted"}
                      </span>
                    </div>
                    <div>
                      Correct Answer:{" "}
                      <span className="font-bold text-[#38C993]">{q.correct_answer}</span>
                    </div>
                  </div>
                )}

                {/* Step-by-step Solution (Revealed when View Sol is tapped) */}
                {openAttemptSolIds.has(a.id) && (
                  <div className="rounded-xl bg-[#140E0A] border border-[#E5A93C]/35 p-4 space-y-2.5 animate-origin-pop">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="px-2.5 py-1 rounded-lg bg-[#38C993]/15 text-[#38C993] font-bold">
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
                      <div className="text-xs text-[#F4BE52] bg-[#1C1510] px-3 py-2 rounded-lg border border-[#36271C]">
                        <span className="font-bold">Key Formula / Concept: </span>
                        <MathText text={q.formula_hint} />
                      </div>
                    )}
                    <div className="text-xs font-bold uppercase tracking-wider text-[#E5A93C] pt-1">
                      Step-by-Step Solution
                    </div>
                    <div className="text-sm text-[#F6EFE6] leading-relaxed whitespace-pre-line">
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
                          className="inline-block px-3 py-1.5 rounded-lg gradient-btn-brand font-extrabold"
                        >
                          Search Full Worked Derivation
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
          )}
        </div>
      </div>
    );
  }

  // ==================== IN_PROGRESS VIEW (PRACTICE OR MOCK CBT) ====================
  if (attempts.length === 0 && omrDetails?.paperId) {
    return (
      <div className="espresso-card rounded-2xl p-8 text-center space-y-4 max-w-lg mx-auto">
        <h2 className="font-bold text-lg text-[#F6EFE6]">{session.title}</h2>
        <p className="text-sm text-[#B8A592]">
          This PYQ paper is on hold (`In Progress`). Resume in the live split-screen CBT OMR
          workspace right where you left off.
        </p>
        <Link
          href={`/papers/${omrDetails.paperId}?sessionId=${session.id}`}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl gradient-btn-brand text-sm font-extrabold"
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
    <div className="space-y-4 animate-reveal w-full min-w-0">
      {/* Top Bar */}
      <div className="espresso-card rounded-2xl px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 min-w-0">
        <div>
          <div className="flex items-center gap-2">
            <span
              className={`px-2.5 py-0.5 rounded-md text-xs font-bold ${
                isMock
                  ? "bg-[#E5A93C]/20 text-[#F4BE52]"
                  : "bg-[#38C993]/20 text-[#38C993]"
              }`}
            >
              {isMock ? "MOCK TEST" : "PRACTICE"}
            </span>
            <h1 className="font-bold text-[#F6EFE6] text-sm sm:text-base">{session.title}</h1>
          </div>
          <div className="text-xs text-[#AB9884] mt-0.5">
            Question {currentIndex + 1} of {attempts.length} · Marking: +{session.positive_marks} / -
            {session.negative_marks}
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div
            className={`px-3.5 py-2 rounded-xl border font-mono text-sm font-bold ${
              isLowTime
                ? "bg-[#2A1412] border-[#D94E3E] text-[#F79A8E] animate-pulse"
                : "bg-[#140E0A] border-[#36271C] text-[#F6EFE6]"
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
            className="px-4 py-2 rounded-xl bg-[#211811] border border-[#E5A93C]/55 hover:border-[#E5A93C] text-[#F6EFE6] text-sm font-medium shadow-sm transition-all"
          >
            {isMock ? "Submit Test" : "Finish & Save"}
          </button>
        </div>
      </div>

      {/* Subject Tabs with Elastic Pill Glide */}
      {presentSubjects.length > 0 && (
        <div className="min-w-0 max-w-full">
          <TabPillGlide
            activeId={subjectFilter}
            onSelect={(subj) => {
              switchSubjectTab(subj);
              if (subj !== "All") {
                const firstIdx = attempts.findIndex((a) => a.question?.subject === subj);
                if (firstIdx !== -1) jumpToQuestion(firstIdx);
              }
            }}
            items={(presentSubjects.length > 1 ? ["All", ...presentSubjects] : presentSubjects).map(
              (subj) => ({
                id: subj,
                label:
                  subj === "All"
                    ? `All (${attempts.length})`
                    : `${subj} (${attempts.filter((a) => a.question?.subject === subj).length})`,
              })
            )}
          />
        </div>
      )}

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Question Card */}
        <div className="lg:col-span-8 espresso-card rounded-2xl p-4 sm:p-6 flex flex-col justify-between space-y-6 min-w-0 overflow-hidden">
          {subjectHandingOff ? (
            <div className="space-y-4 animate-handoff-enter">
              <SkeletonHandoff lines={3} />
              <SkeletonHandoff lines={2} />
            </div>
          ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#36271C]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-[#E5A93C] text-[#140D07] text-xs font-extrabold">
                  Q{currentIndex + 1}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-[#E5A93C]/15 text-[#F4BE52] text-xs font-semibold">
                  {currentQ.subject} · {currentQ.chapter}
                </span>
                <span
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                    currentQ.difficulty === "Easy"
                      ? "bg-[#38C993]/15 text-[#38C993]"
                      : currentQ.difficulty === "Medium"
                      ? "bg-[#E5A93C]/15 text-[#F4BE52]"
                      : "bg-[#D94E3E]/15 text-[#F79A8E]"
                  }`}
                >
                  {currentQ.difficulty}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-[#241B14] border border-[#36271C] text-[#B8A592] text-xs font-medium">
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

            <div className="text-[#F6EFE6] text-base leading-relaxed">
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
                    "border-[#36271C] bg-[#140E0A] hover:border-[#E5A93C]/50 hover:bg-[#1E1610] text-[#F6EFE6]";
                  if (isCorrectOpt) {
                    cardClass = "border-[#38C993] bg-[#142019] text-[#F6EFE6]";
                  } else if (isWrongSelected) {
                    cardClass = "border-[#D94E3E] bg-[#231412] text-[#F7C5BE]";
                  } else if (selected) {
                    cardClass =
                      "border-[#E5A93C] bg-[#281E14] ring-1 ring-[#E5A93C] text-[#F6EFE6]";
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
                            ? "bg-[#E5A93C] text-[#140D07]"
                            : "bg-[#241B14] text-[#AB9884]"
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
              <div className="p-4 rounded-xl bg-[#140E0A] border border-[#36271C] space-y-2">
                <label className="block text-xs font-semibold text-[#AB9884]">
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
                    className="w-56 px-4 py-2.5 rounded-xl border border-[#36271C] bg-[#1C1510] text-[#F6EFE6] font-mono text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#E5A93C]"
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
                    className="px-4 py-2.5 rounded-xl bg-[#38C993] hover:brightness-110 text-[#140D07] text-sm font-extrabold disabled:opacity-50"
                  >
                    {checking ? "Checking..." : "Check Answer & View Solution"}
                  </button>
                ) : (
                  <div className="rounded-xl border border-[#E5A93C]/35 bg-[#140E0A] p-4 space-y-3 animate-origin-pop">
                    <div className="flex items-center justify-between">
                      {currentAttempt.is_correct ? (
                        <span className="text-sm font-bold text-[#38C993]">
                          Correct! (+{currentAttempt.marks_awarded} marks)
                        </span>
                      ) : (
                        <span className="text-sm font-bold text-[#F79A8E]">
                          Incorrect ({currentAttempt.marks_awarded} marks) · Correct Answer:{" "}
                          {currentQ.type === "MCQ"
                            ? String.fromCharCode(65 + Number(currentQ.correct_answer))
                            : currentQ.correct_answer}
                        </span>
                      )}
                    </div>

                    {currentQ.formula_hint && (
                      <div className="text-xs bg-[#1C1510] px-3 py-2 rounded-lg border border-[#36271C] text-[#F4BE52]">
                        <span className="font-bold">Formula / Hint: </span>
                        <MathText text={currentQ.formula_hint} />
                      </div>
                    )}

                    <div className="text-sm text-[#F6EFE6] leading-relaxed">
                      <MathText text={currentQ.solution_steps} />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          )}

          {/* Bottom Controls */}
          <div className="pt-4 border-t border-[#36271C] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => jumpToQuestion(currentIndex - 1)}
                disabled={currentIndex === 0}
                className="px-3.5 py-2 rounded-xl border border-[#36271C] bg-[#16100B] text-xs font-semibold text-[#F6EFE6] hover:border-[#E5A93C]/50 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                onClick={() => saveAttemptPatch(currentAttempt, { userAnswer: null })}
                disabled={!isMock && currentAttempt.is_correct !== null}
                className="px-3.5 py-2 rounded-xl border border-[#36271C] bg-[#16100B] text-xs font-semibold text-[#AB9884] hover:text-[#F6EFE6] disabled:opacity-40"
              >
                Clear
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const hasNext = currentIndex < attempts.length - 1;
                  const nextTarget = hasNext ? attempts[currentIndex + 1] : undefined;
                  if (hasNext) {
                    questionStartRef.current = Date.now();
                    setCurrentIndex(currentIndex + 1);
                  }
                  void saveAttemptPatch(currentAttempt, {
                    userAnswer: currentAttempt.user_answer,
                    isMarkedReview: !currentAttempt.is_marked_review,
                    isVisited: true,
                    nextQuestionId: nextTarget?.question_id,
                  });
                }}
                className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition-all ${
                  currentAttempt.is_marked_review
                    ? "bg-[#E5A93C] text-[#140D07] border-[#E5A93C] font-bold"
                    : "border-[#E5A93C]/40 text-[#F4BE52] hover:bg-[#241B14]"
                }`}
              >
                {currentAttempt.is_marked_review ? "Marked (Next)" : "Mark for Review & Next"}
              </button>

              <button
                type="button"
                onClick={() => {
                  const hasNext = currentIndex < attempts.length - 1;
                  const nextTarget = hasNext ? attempts[currentIndex + 1] : undefined;
                  if (hasNext) {
                    questionStartRef.current = Date.now();
                    setCurrentIndex(currentIndex + 1);
                  }
                  void saveAttemptPatch(currentAttempt, {
                    userAnswer: currentAttempt.user_answer,
                    isVisited: true,
                    nextQuestionId: nextTarget?.question_id,
                  });
                }}
                className="px-4 py-2 rounded-xl gradient-btn-brand text-xs font-extrabold"
              >
                {currentIndex === attempts.length - 1 ? "Save Response" : "Save & Next"}
              </button>
            </div>
          </div>
        </div>

        {/* Question Palette Sidebar */}
        <div className="lg:col-span-4 espresso-card rounded-2xl p-5 space-y-4 h-fit">
          <div className="font-bold text-[#F6EFE6] text-sm">Question Palette</div>

          <div className="grid grid-cols-2 gap-2 text-[11px] text-[#AB9884]">
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded bg-[#38C993] inline-block" />
              Answered ({answeredCount})
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded bg-[#D94E3E] inline-block" />
              Not Answered ({attempts.length - answeredCount - notVisitedCount})
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded bg-[#E5A93C] inline-block" />
              Marked ({markedCount})
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded bg-[#2B2017] border border-[#3E2D20] inline-block" />
              Not Visited ({notVisitedCount})
            </div>
          </div>

          <div className="grid grid-cols-5 gap-2.5 p-2.5 mt-1 border-t border-[#36271C] max-h-80 overflow-y-auto">
            {visibleIndices.map(({ a, idx }) => {
              const hasAns = a.user_answer !== null && a.user_answer.trim() !== "";
              let btnStyle =
                "bg-[#16100B] text-[#B8A592] border-[#36271C] hover:border-[#E5A93C]/60";
              if (a.is_marked_review && hasAns) {
                btnStyle =
                  "bg-[#E5A93C] text-[#140D07] border-[#F4BE52] ring-2 ring-[#38C993]";
              } else if (a.is_marked_review) {
                btnStyle = "bg-[#E5A93C] text-[#140D07] border-[#F4BE52]";
              } else if (hasAns) {
                btnStyle = "bg-[#38C993] text-[#140D07] border-[#38C993]";
              } else if (a.is_visited) {
                btnStyle = "bg-[#D94E3E] text-[#F6EFE6] border-[#D94E3E]";
              }

              const isCurrent = idx === currentIndex;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => jumpToQuestion(idx)}
                  className={`h-10 rounded-xl border-2 text-xs font-extrabold flex items-center justify-center transition-all duration-150 ${btnStyle} ${
                    isCurrent ? "ring-2 ring-offset-2 ring-offset-[#17110C] ring-[#F6EFE6]" : ""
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
          <div className="espresso-card animate-origin-pop rounded-2xl max-w-md w-full p-6 space-y-4">
            <div>
              <h3 className="font-bold text-base text-[#F6EFE6]">
                {isMock ? "Submit Mock Test?" : "Finish Practice Session?"}
              </h3>
              <p className="text-xs text-[#AB9884]">
                Your answers and analytics will be saved to your database.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center bg-[#140E0A] p-3 rounded-xl border border-[#36271C] text-xs">
              <div>
                <div className="text-lg font-bold text-[#38C993]">{answeredCount}</div>
                <div className="text-[#AB9884]">Answered</div>
              </div>
              <div>
                <div className="text-lg font-bold text-[#F4BE52]">{markedCount}</div>
                <div className="text-[#AB9884]">Marked</div>
              </div>
              <div>
                <div className="text-lg font-bold text-[#F6EFE6]">
                  {attempts.length - answeredCount}
                </div>
                <div className="text-[#AB9884]">Unanswered</div>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl border border-[#36271C] text-sm font-semibold text-[#AB9884] hover:text-[#F6EFE6]"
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
                className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl text-sm font-medium"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
