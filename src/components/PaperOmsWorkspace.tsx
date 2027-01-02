"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useNavigationHandoff } from "./NavigationHandoff";
import { useExamLock } from "./ExamLockContext";
import {
  HoldConfirmButton,
  OriginSelect,
  SkeletonHandoff,
  TabPillGlide,
  useTabHandoff,
} from "./MotionPrimitives";
import type { PyqPaper, Subject } from "@/types";
import { syncBackupToBrowser, upsertSessionInBrowserBackup } from "@/lib/local-backup";

type PatternPreset = "2025_75" | "LEGACY_90" | "CUSTOM";
type QKind = "MCQ" | "NUMERICAL";

interface QuestionResponseState {
  answer: string;
  marked: boolean;
  visited: boolean;
  kindOverride?: QKind;
}

const OPTION_BUTTONS = [
  { value: "A", label: "A", alt: "1" },
  { value: "B", label: "B", alt: "2" },
  { value: "C", label: "C", alt: "3" },
  { value: "D", label: "D", alt: "4" },
];

function getDefaultPattern(year: number): PatternPreset {
  if (year >= 2025) return "2025_75";
  return "LEGACY_90";
}

function getDefaultKind(_qNum: number, _pattern: PatternPreset, _year: number): QKind {
  // Keep Numerical OFF by default across all CBT OMR questions; users can switch per question if needed.
  return "MCQ";
}

function getSubjectForQuestion(qNum: number, total: number): Subject {
  const third = Math.max(1, Math.ceil(total / 3));
  if (qNum <= third) return "Physics";
  if (qNum <= third * 2) return "Chemistry";
  return "Mathematics";
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function normalizeAnswerValue(raw: string): string {
  const trimmed = raw.trim().toUpperCase();
  if (trimmed === "1") return "A";
  if (trimmed === "2") return "B";
  if (trimmed === "3") return "C";
  if (trimmed === "4") return "D";
  return trimmed;
}

/** Parse pasted answer keys like `1. (2) 2. (B) 3. 42` or `1:A 2:C` into a map. */
function parseBulkAnswerKeys(rawText: string): Record<number, string> {
  const result: Record<number, string> = {};
  const regex = /(?:^|[\s,;])(?:Q\s*)?(\d{1,3})\s*(?:\.|:|-|\)|\]|\s)\s*\(?\s*([A-D]|[1-4]|-?\d+(?:\.\d+)?)\s*\)?/gim;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(rawText)) !== null) {
    const qNum = Number(match[1]);
    const val = match[2].trim().toUpperCase();
    if (qNum >= 1 && qNum <= 150) {
      if (val === "1" || val === "A") result[qNum] = "A";
      else if (val === "2" || val === "B") result[qNum] = "B";
      else if (val === "3" || val === "C") result[qNum] = "C";
      else if (val === "4" || val === "D") result[qNum] = "D";
      else result[qNum] = val;
    }
  }
  return result;
}

export function PaperOmsWorkspace({
  paper,
  initialOmrView: _initialOmrView = "SINGLE",
  initialSessionId = null,
}: {
  paper: PyqPaper;
  initialOmrView?: "SINGLE" | "SHEET";
  initialSessionId?: number | null;
}) {
  const { navigate } = useNavigationHandoff();
  const { setExamLock } = useExamLock();
  const storageKey = `jee_pdf_omr_v1_${paper.id}`;
  const defaultPreset = getDefaultPattern(paper.year);

  const [pattern, setPattern] = useState<PatternPreset>(defaultPreset);
  const [customTotal, setCustomTotal] = useState(defaultPreset === "2025_75" ? 75 : 90);
  const [customTotalInput, setCustomTotalInput] = useState(
    String(defaultPreset === "2025_75" ? 75 : 90)
  );
  const [timeLimitMins, setTimeLimitMins] = useState(180);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timerRunning, setTimerRunning] = useState(true);
  const [currentQ, setCurrentQ] = useState(1);
  const [subjectFilter, omrSubjHandingOff, switchOmrSubject] = useTabHandoff<"ALL" | Subject>(
    "ALL",
    1000
  );
  const [layoutMode, setLayoutMode] = useState<"SPLIT" | "PDF" | "OMR">("SPLIT");
  const [iframeVersion, setIframeVersion] = useState(0);

  const [responses, setResponses] = useState<Record<number, QuestionResponseState>>({});
  const [draftSessionId, setDraftSessionId] = useState<number | null>(initialSessionId);

  // Key verification / scoring state
  const [gradingOpen, setGradingOpen] = useState(false);
  const [officialKeys, setOfficialKeys] = useState<Record<number, string>>({});
  const [manualGrades, setManualGrades] = useState<Record<number, "correct" | "wrong">>({});
  const [bulkKeyText, setBulkKeyText] = useState("");
  const [showAllInGrader, setShowAllInGrader] = useState(false);
  const [savingResult, setSavingResult] = useState(false);
  const [holdingTest, setHoldingTest] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [savedSessionId, setSavedSessionId] = useState<number | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [answerKeyModalOpen, setAnswerKeyModalOpen] = useState(false);
  const [answerKeyLoading, setAnswerKeyLoading] = useState(false);
  const [extractedKeysModal, setExtractedKeysModal] = useState<Record<number, string> | null>(null);
  const [answerKeyModalError, setAnswerKeyModalError] = useState<string | null>(null);

  const totalQuestions =
    pattern === "2025_75" ? 75 : pattern === "LEGACY_90" ? 90 : Math.min(150, Math.max(1, customTotal));

  // Hydrate saved OMR progress from localStorage (and server session if resuming via ?sessionId=)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.responses) setResponses(parsed.responses);
        if (typeof parsed.elapsedSec === "number") setElapsedSec(parsed.elapsedSec);
        if (parsed.pattern) setPattern(parsed.pattern);
        if (typeof parsed.customTotal === "number") {
          setCustomTotal(parsed.customTotal);
          setCustomTotalInput(String(parsed.customTotal));
        }
        if (parsed.officialKeys) setOfficialKeys(parsed.officialKeys);
        if (!initialSessionId && typeof parsed.draftSessionId === "number") {
          setDraftSessionId(parsed.draftSessionId);
        }
      }
    } catch {
      // Ignore storage errors
    }

    if (initialSessionId) {
      fetch(`/api/sessions/${initialSessionId}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data?.session) return;
          if (typeof data.session.time_taken_sec === "number") {
            setElapsedSec(data.session.time_taken_sec);
          }
          const sheet = data.omrDetails?.omrSheet;
          if (Array.isArray(sheet) && sheet.length > 0) {
            const nextResp: Record<number, QuestionResponseState> = {};
            const nextKeys: Record<number, string> = {};
            for (const row of sheet) {
              if (row.userAnswer) {
                nextResp[row.qNum] = { answer: row.userAnswer, marked: false, visited: true };
              }
              if (row.officialKey) {
                nextKeys[row.qNum] = row.officialKey;
              }
            }
            if (Object.keys(nextResp).length > 0) setResponses((prev) => ({ ...prev, ...nextResp }));
            if (Object.keys(nextKeys).length > 0) setOfficialKeys((prev) => ({ ...prev, ...nextKeys }));
          }
        })
        .catch(() => {});
    }
  }, [storageKey, initialSessionId]);

  // Persist progress
  useEffect(() => {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ responses, elapsedSec, pattern, customTotal, officialKeys, draftSessionId })
      );
    } catch {
      // Ignore quota errors
    }
  }, [storageKey, responses, elapsedSec, pattern, customTotal, officialKeys, draftSessionId]);

  // Timer tick
  useEffect(() => {
    if (!timerRunning || gradingOpen || savedSessionId !== null) return;
    const id = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning, gradingOpen, savedSessionId]);

  const currentResp = responses[currentQ] ?? { answer: "", marked: false, visited: true };
  const currentKind =
    currentResp.kindOverride ?? getDefaultKind(currentQ, pattern, paper.year);

  function updateResponse(qNum: number, patch: Partial<QuestionResponseState>) {
    setResponses((prev) => {
      const existing = prev[qNum] ?? { answer: "", marked: false, visited: true };
      return {
        ...prev,
        [qNum]: { ...existing, visited: true, ...patch },
      };
    });
  }

  function handleOptionClick(val: string) {
    const nextVal = currentResp.answer === val ? "" : val;
    updateResponse(currentQ, { answer: nextVal });
  }

  function handleSelectQ(qNum: number) {
    updateResponse(qNum, { visited: true });
    setCurrentQ(qNum);
  }

  function handleClearAll() {
    setResponses({});
    setOfficialKeys({});
    setManualGrades({});
    setElapsedSec(0);
    setSavedSessionId(null);
    setGradingOpen(false);
    setCurrentQ(1);
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // Ignore
    }
  }

  const questionNumbers = useMemo(() => {
    const all = Array.from({ length: totalQuestions }, (_, idx) => idx + 1);
    if (subjectFilter === "ALL" || pattern === "CUSTOM") return all;
    return all.filter((n) => getSubjectForQuestion(n, totalQuestions) === subjectFilter);
  }, [totalQuestions, subjectFilter, pattern]);

  const stats = useMemo(() => {
    let answered = 0;
    let marked = 0;
    for (let i = 1; i <= totalQuestions; i++) {
      const r = responses[i];
      if (r?.answer?.trim()) answered++;
      if (r?.marked) marked++;
    }
    return { answered, marked, unattempted: totalQuestions - answered };
  }, [responses, totalQuestions]);

  // Compute live score + per-subject breakdown using officialKeys OR quick manual Correct/Wrong clicks
  const gradingStats = useMemo(() => {
    let correct = 0;
    let wrong = 0;
    let ungradedAttempted = 0;
    let unattempted = 0;

    const subjectBreakdown: Record<
      Subject,
      { total: number; attempted: number; correct: number; wrong: number; marks: number }
    > = {
      Physics: { total: 0, attempted: 0, correct: 0, wrong: 0, marks: 0 },
      Chemistry: { total: 0, attempted: 0, correct: 0, wrong: 0, marks: 0 },
      Mathematics: { total: 0, attempted: 0, correct: 0, wrong: 0, marks: 0 },
    };

    const omrSheet: Array<{
      qNum: number;
      subject: Subject;
      userAnswer: string | null;
      officialKey: string | null;
      status: "correct" | "wrong" | "attempted" | "skipped";
      marks: number;
      kind: QKind;
    }> = [];

    for (let i = 1; i <= totalQuestions; i++) {
      const subj = getSubjectForQuestion(i, totalQuestions);
      const sb = subjectBreakdown[subj];
      sb.total++;

      const kind = responses[i]?.kindOverride ?? getDefaultKind(i, pattern, paper.year);
      const userAns = (responses[i]?.answer ?? "").trim();
      const key = (officialKeys[i] ?? "").trim();
      if (!userAns) {
        unattempted++;
        omrSheet.push({
          qNum: i,
          subject: subj,
          userAnswer: null,
          officialKey: key || null,
          status: "skipped",
          marks: 0,
          kind,
        });
        continue;
      }

      let outcome: "correct" | "wrong" | "ungraded" = "ungraded";
      if (key) {
        const uNum = Number(userAns);
        const kNum = Number(key);
        const hasLetters = /^[A-D]$/i.test(userAns) || /^[A-D]$/i.test(key);
        if (hasLetters || kind === "MCQ") {
          outcome =
            normalizeAnswerValue(userAns) === normalizeAnswerValue(key) ? "correct" : "wrong";
        } else if (!Number.isNaN(uNum) && !Number.isNaN(kNum)) {
          outcome = Math.abs(uNum - kNum) <= 0.01 ? "correct" : "wrong";
        } else {
          outcome = userAns.toUpperCase() === key.toUpperCase() ? "correct" : "wrong";
        }
      } else if (manualGrades[i] === "correct") {
        outcome = "correct";
      } else if (manualGrades[i] === "wrong") {
        outcome = "wrong";
      }

      if (outcome === "correct") {
        correct++;
        sb.attempted++;
        sb.correct++;
        sb.marks += 4;
        omrSheet.push({
          qNum: i,
          subject: subj,
          userAnswer: userAns,
          officialKey: key || null,
          status: "correct",
          marks: 4,
          kind,
        });
      } else if (outcome === "wrong") {
        wrong++;
        sb.attempted++;
        sb.wrong++;
        sb.marks -= 1;
        omrSheet.push({
          qNum: i,
          subject: subj,
          userAnswer: userAns,
          officialKey: key || null,
          status: "wrong",
          marks: -1,
          kind,
        });
      } else {
        ungradedAttempted++;
        sb.attempted++;
        omrSheet.push({
          qNum: i,
          subject: subj,
          userAnswer: userAns,
          officialKey: key || null,
          status: "attempted",
          marks: 0,
          kind,
        });
      }
    }

    const score = correct * 4 - wrong * 1;
    const maxScore = totalQuestions * 4;
    const checkedTotal = correct + wrong;
    const accuracy = checkedTotal > 0 ? Number(((correct / checkedTotal) * 100).toFixed(1)) : 0;

    return {
      correct,
      wrong,
      ungradedAttempted,
      unattempted,
      score,
      maxScore,
      accuracy,
      subjectBreakdown,
      omrSheet,
    };
  }, [responses, officialKeys, manualGrades, totalQuestions, pattern, paper.year]);

  function applyBulkKeys() {
    const parsed = parseBulkAnswerKeys(bulkKeyText);
    const count = Object.keys(parsed).length;
    if (count > 0) {
      setOfficialKeys((prev) => ({ ...prev, ...parsed }));
      setSaveError(null);
    } else {
      setSaveError("Could not detect keys. Use format like: 1. (2) 2. (B) 3: 45");
    }
  }

  async function submitOmrPaper(targetStatus: "IN_PROGRESS" | "COMPLETED") {
    if (targetStatus === "IN_PROGRESS") setHoldingTest(true);
    else setSavingResult(true);
    setSaveError(null);

    try {
      const res = await fetch(`/api/pyq-papers/${paper.id}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: targetStatus,
          existingSessionId: draftSessionId,
          title: `PDF OMR: ${paper.title}`,
          subjects: ["Physics", "Chemistry", "Mathematics"],
          totalQuestions,
          timeLimitMinutes: timeLimitMins,
          timeTakenSec: elapsedSec,
          positiveMarks: 4,
          negativeMarks: 1,
          correctCount: gradingStats.correct,
          wrongCount: gradingStats.wrong,
          unattemptedCount: gradingStats.unattempted,
          score: gradingStats.score,
          maxScore: gradingStats.maxScore,
          subjectBreakdown: gradingStats.subjectBreakdown,
          omrSheet: gradingStats.omrSheet,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSaveError(data.error || "Failed to save OMR attempt");
      } else {
        if (data.backupSession) {
          upsertSessionInBrowserBackup(data.backupSession);
        }
        if (targetStatus === "IN_PROGRESS") {
          setDraftSessionId(data.sessionId);
          void syncBackupToBrowser();
          setExamLock(false);
          navigate("/reports");
        } else {
          setSavedSessionId(data.sessionId);
          setDraftSessionId(null);
          try {
            localStorage.removeItem(storageKey);
          } catch {
            // Ignore
          }
          void syncBackupToBrowser();
          setExamLock(false);
          navigate(`/session/${data.sessionId}`);
        }
      }
    } catch {
      setSaveError("Network error while saving OMR score");
    } finally {
      setHoldingTest(false);
      setSavingResult(false);
    }
  }

  function handleTopFinalSubmitClick() {
    // Always submit directly & auto-grade against the paper's Official Answer Key
    void submitOmrPaper("COMPLETED");
  }

  async function handleOpenAnswerKeyModal() {
    setAnswerKeyModalOpen(true);
    if (extractedKeysModal) return;
    setAnswerKeyLoading(true);
    setAnswerKeyModalError(null);
    try {
      const res = await fetch(`/api/pyq-papers/${paper.id}/answer-key`);
      const data = await res.json();
      if (!res.ok) {
        setAnswerKeyModalError(data.error || "Could not load answer key table");
      } else {
        setExtractedKeysModal(data.keys ?? {});
      }
    } catch {
      setAnswerKeyModalError("Network error loading answer key");
    } finally {
      setAnswerKeyLoading(false);
    }
  }

  const remainingSec = Math.max(0, timeLimitMins * 60 - elapsedSec);
  const isLowTime = timeLimitMins > 0 && remainingSec <= 300;
  const questionsPdfUrl = `/api/pyq-papers/${paper.id}/pdf?part=questions#toolbar=1&view=FitH`;
  const answerKeyPdfUrl = `/api/pyq-papers/${paper.id}/pdf?part=answer-key`;

  useEffect(() => {
    setExamLock(!savedSessionId, "CBT OMR Exam");
    return () => setExamLock(false);
  }, [savedSessionId, setExamLock]);

  const questionsToGrade = useMemo(() => {
    const all = Array.from({ length: totalQuestions }, (_, idx) => idx + 1);
    if (showAllInGrader) return all;
    return all.filter((n) => Boolean(responses[n]?.answer?.trim()));
  }, [totalQuestions, showAllInGrader, responses]);

  return (
    <div className="space-y-4 animate-reveal">
      {/* Top Bar (matches NTA Mock Test header bar) */}
      <div className="espresso-card rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-[#E5A93C]/20 text-[#F4BE52]">
              MOCK TEST · {paper.year}
            </span>
            <h1 className="font-bold text-[#F6EFE6] text-sm sm:text-base truncate">
              {paper.title}
            </h1>
          </div>
          <div className="text-xs text-[#AB9884] mt-0.5">
            Question {currentQ} of {totalQuestions} · Marking: +4 / -1 · {stats.answered} Answered
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div
            className={`inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border font-mono text-sm font-bold ${
              isLowTime
                ? "bg-[#2A1412] border-[#D94E3E] text-[#F79A8E] animate-pulse"
                : "bg-[#140E0A] border-[#36271C] text-[#F6EFE6]"
            }`}
          >
            <span>
              {timeLimitMins > 0
                ? `Time Left: ${formatClock(remainingSec)}`
                : `Elapsed: ${formatClock(elapsedSec)}`}
            </span>
            <button
              type="button"
              onClick={() => setTimerRunning((v) => !v)}
              className="px-2 py-0.5 rounded-lg bg-[#241B14] border border-[#3E2D20] hover:border-[#E5A93C]/60 font-sans text-[11px] font-semibold text-[#AB9884] hover:text-[#F6EFE6]"
              title={timerRunning ? "Pause timer" : "Resume timer"}
            >
              {timerRunning ? "Pause" : "Resume"}
            </button>
          </div>

          <HoldConfirmButton
            idleLabel={holdingTest ? "Holding..." : "Hold & Exit"}
            holdingLabel="Saving Hold..."
            releasedLabel="Keep Solving"
            confirmedLabel="Saved!"
            holdDurationMs={700}
            variant="amber"
            disabled={savingResult || holdingTest}
            onConfirm={() => void submitOmrPaper("IN_PROGRESS")}
            className="px-3.5 py-2 rounded-xl text-xs sm:text-sm"
          />

          <button
            type="button"
            disabled={savingResult || holdingTest}
            onClick={() => setShowSubmitModal(true)}
            className="px-4 py-2 rounded-xl bg-[#211811] border border-[#E5A93C]/55 hover:border-[#E5A93C] text-[#F6EFE6] text-sm font-medium shadow-sm transition-all disabled:opacity-50"
          >
            {savingResult ? "Submitting..." : "Submit Test"}
          </button>
        </div>
      </div>

      {/* Layout Switcher Sub-Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TabPillGlide
          activeId={layoutMode}
          onSelect={(m) => setLayoutMode(m as "SPLIT" | "PDF" | "OMR")}
          items={[
            { id: "SPLIT", label: "Split View" },
            { id: "PDF", label: "PDF Focus" },
            { id: "OMR", label: "OMR Focus" },
          ]}
        />

        {savedSessionId && (
          <Link
            href="/archive"
            className="px-3.5 py-2 rounded-xl border border-[#36271C] bg-[#16100B] hover:border-[#E5A93C]/60 text-xs font-semibold text-[#AB9884] hover:text-[#F6EFE6]"
            title="Back to All PYQ Papers"
          >
            Back to Archive
          </Link>
        )}
      </div>

      {saveError && (
        <div className="p-3 rounded-xl bg-[#2A1412] border border-[#D94E3E]/40 text-[#F7C5BE] text-xs font-medium">
          {saveError}
        </div>
      )}

      {/* Main Split Workspace */}
      <div
        className={`grid gap-4 items-stretch ${
          layoutMode === "SPLIT" ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1"
        }`}
      >
        {/* LEFT: QUESTION PAPER ONLY */}
        {layoutMode !== "OMR" && (
          <div className="espresso-card rounded-2xl overflow-hidden flex flex-col h-full">
            <div className="px-4 py-2.5 bg-[#140E0A] border-b border-[#36271C] flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
              <div className="text-[#B8A592] font-medium">
                Question Paper Only · Answer Key last page hidden while solving CBT
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIframeVersion((v) => v + 1)}
                  className="px-2.5 py-1 rounded-lg bg-[#241B14] border border-[#3E2D20] hover:border-[#E5A93C]/50 text-[#F6EFE6] font-semibold"
                >
                  Reload
                </button>
                <a
                  href={questionsPdfUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-2.5 py-1 rounded-lg bg-[#2C2014] border border-[#E5A93C]/35 text-[#F4BE52] hover:border-[#E5A93C] font-semibold"
                >
                  Full Tab
                </a>
              </div>
            </div>
            <iframe
              key={`${paper.id}-${iframeVersion}`}
              src={questionsPdfUrl}
              title={paper.title}
              className={`w-full flex-1 bg-[#FAF6F0] ${
                layoutMode === "SPLIT" ? "min-h-[65vh] lg:min-h-0" : "h-[76vh]"
              }`}
            />
          </div>
        )}

        {/* RIGHT: INTERACTIVE OMR SHEET OR ANSWER KEY GRADER */}
        {layoutMode !== "PDF" && (
          <div className="espresso-card rounded-2xl p-4 flex flex-col gap-4 h-full">
            {!gradingOpen ? (
              <>
                {/* Pattern & Customizer */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#36271C]">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <OriginSelect
                      value={pattern}
                      onChange={(val) => setPattern(val as PatternPreset)}
                      className="w-44"
                      options={[
                        { value: "2025_75", label: "75 Qs (2025 Pattern)" },
                        { value: "LEGACY_90", label: "90 Qs (Standard PCM)" },
                        { value: "CUSTOM", label: "Custom Q Count" },
                      ]}
                    />
                    {pattern === "CUSTOM" && (
                      <input
                        type="text"
                        inputMode="numeric"
                        value={customTotalInput}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/[^0-9]/g, "");
                          setCustomTotalInput(raw);
                          if (raw !== "") {
                            setCustomTotal(Math.min(150, Math.max(1, Number(raw))));
                          }
                        }}
                        onBlur={() => {
                          const parsed =
                            customTotalInput === ""
                              ? customTotal
                              : Math.min(150, Math.max(1, Number(customTotalInput) || 30));
                          setCustomTotal(parsed);
                          setCustomTotalInput(String(parsed));
                        }}
                        className="w-16 px-2 py-1.5 rounded-lg border border-[#36271C] bg-[#140E0A] text-[#F6EFE6] font-semibold"
                        title="Total Questions"
                      />
                    )}
                    <OriginSelect
                      value={String(timeLimitMins)}
                      onChange={(val) => setTimeLimitMins(Number(val))}
                      className="w-28"
                      options={[
                        { value: "180", label: "180 min" },
                        { value: "120", label: "120 min" },
                        { value: "60", label: "60 min" },
                        { value: "0", label: "Untimed" },
                      ]}
                    />
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setGradingOpen(true)}
                      className="text-xs font-semibold text-[#F4BE52] hover:underline"
                    >
                      Manual Key Check
                    </button>
                    <button
                      type="button"
                      onClick={handleClearAll}
                      className="text-xs font-semibold text-[#D94E3E] hover:underline"
                    >
                      Reset OMR
                    </button>
                  </div>
                </div>

                {pattern !== "CUSTOM" && (
                  <TabPillGlide
                    activeId={subjectFilter}
                    onSelect={(sub) => {
                      const typed = sub as "ALL" | Subject;
                      switchOmrSubject(typed);
                      if (typed !== "ALL") {
                        const firstForSub = Array.from(
                          { length: totalQuestions },
                          (_, idx) => idx + 1
                        ).find((n) => getSubjectForQuestion(n, totalQuestions) === typed);
                        if (firstForSub) setCurrentQ(firstForSub);
                      }
                    }}
                    items={[
                      { id: "ALL", label: "All" },
                      { id: "Physics", label: "Physics" },
                      { id: "Chemistry", label: "Chemistry" },
                      { id: "Mathematics", label: "Maths" },
                    ]}
                  />
                )}

                {/* Active Question Controls */}
                {omrSubjHandingOff ? (
                  <div className="animate-handoff-enter">
                    <SkeletonHandoff lines={3} />
                  </div>
                ) : (
                <div className="rounded-2xl border border-[#E5A93C]/30 bg-[#140E0A] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-[#F4BE52] uppercase tracking-wide">
                        {pattern !== "CUSTOM"
                          ? getSubjectForQuestion(currentQ, totalQuestions)
                          : "Paper Question"}
                      </div>
                      <div className="text-xl font-extrabold text-[#F6EFE6]">
                        Question #{currentQ}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateResponse(currentQ, {
                            kindOverride: currentKind === "MCQ" ? "NUMERICAL" : "MCQ",
                            answer: "",
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#211811] border border-[#36271C] text-xs font-bold text-[#F6EFE6] hover:border-[#E5A93C]/60"
                      >
                        Mode: {currentKind === "MCQ" ? "MCQ (A-D)" : "Numerical"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateResponse(currentQ, { marked: !currentResp.marked })
                        }
                        className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${
                          currentResp.marked
                            ? "bg-[#E5A93C] border-[#E5A93C] text-[#140D07]"
                            : "bg-[#211811] border-[#36271C] text-[#B8A592]"
                        }`}
                      >
                        {currentResp.marked ? "Marked" : "Review"}
                      </button>
                    </div>
                  </div>

                  {currentKind === "MCQ" ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {OPTION_BUTTONS.map((opt) => {
                        const selected = currentResp.answer === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => handleOptionClick(opt.value)}
                            className={`py-3 rounded-xl border-2 font-bold text-sm transition-all active:scale-95 ${
                              selected
                                ? "bg-[#E5A93C] border-[#E5A93C] text-[#140D07] shadow-sm"
                                : "bg-[#1C1510] border-[#36271C] text-[#F6EFE6] hover:border-[#E5A93C]/60"
                            }`}
                          >
                            {opt.label}{" "}
                            <span
                              className={`text-xs font-medium ${
                                selected ? "text-[#140D07]/75" : "text-[#AB9884]"
                              }`}
                            >
                              ({opt.alt})
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-semibold text-[#AB9884] mb-1">
                        Enter Numerical Value (Integer / Decimal)
                      </label>
                      <input
                        type="text"
                        value={currentResp.answer}
                        onChange={(e) => updateResponse(currentQ, { answer: e.target.value })}
                        placeholder="e.g. 42 or 3.14"
                        className="w-full px-3 py-2.5 rounded-xl border border-[#36271C] bg-[#1C1510] text-[#F6EFE6] text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#E5A93C]"
                      />
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => updateResponse(currentQ, { answer: "" })}
                      className="px-3 py-1.5 rounded-lg border border-[#36271C] bg-[#1C1510] text-xs font-semibold text-[#AB9884] hover:text-[#F6EFE6]"
                    >
                      Clear Response
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={currentQ <= 1}
                        onClick={() => handleSelectQ(Math.max(1, currentQ - 1))}
                        className="px-3 py-1.5 rounded-lg border border-[#36271C] bg-[#1C1510] text-[#F6EFE6] text-xs font-semibold disabled:opacity-40"
                      >
                        Prev
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleSelectQ(currentQ < totalQuestions ? currentQ + 1 : 1)
                        }
                        className="px-4 py-1.5 rounded-lg gradient-btn-brand text-xs font-extrabold"
                      >
                        Save & Next
                      </button>
                    </div>
                  </div>
                </div>
                )}

                {/* Question Palette */}
                <div className="space-y-2 flex-1 flex flex-col min-h-0">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#AB9884]">
                    <span>OMR Palette</span>
                    <span>
                      Answered: <strong className="text-[#38C993]">{stats.answered}</strong> ·
                      Marked: <strong className="text-[#F4BE52]">{stats.marked}</strong> · Left:{" "}
                      <strong className="text-[#F6EFE6]">{stats.unattempted}</strong>
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-2.5 p-2.5 mt-1 border-t border-[#36271C] max-h-[300px] overflow-y-auto">
                    {questionNumbers.map((num) => {
                      const r = responses[num];
                      const hasAns = Boolean(r?.answer?.trim());
                      const isCurrent = num === currentQ;

                      let cls =
                        "bg-[#16100B] text-[#B8A592] border-[#36271C] hover:border-[#E5A93C]/60";
                      if (hasAns && r?.marked) {
                        cls = "bg-[#E5A93C] text-[#140D07] border-[#F4BE52] ring-2 ring-[#38C993]";
                      } else if (hasAns) {
                        cls = "bg-[#38C993] text-[#140D07] border-[#38C993]";
                      } else if (r?.marked) {
                        cls = "bg-[#E5A93C] text-[#140D07] border-[#F4BE52]";
                      }

                      return (
                        <button
                          key={num}
                          type="button"
                          onClick={() => handleSelectQ(num)}
                          className={`min-h-[42px] py-1.5 px-1.5 rounded-xl border-2 text-xs font-extrabold flex flex-col items-center justify-center leading-tight transition-colors ${cls} ${
                            isCurrent ? "ring-2 ring-[#F6EFE6] ring-offset-2 ring-offset-[#17110C]" : ""
                          }`}
                        >
                          <span>{num}</span>
                          {hasAns && (
                            <span className="text-[10px] opacity-90 truncate max-w-full">
                              {r.answer}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              /* ANSWER KEY & SCORING VIEW */
              <div className="space-y-4">
                <div className="rounded-2xl bg-gradient-to-r from-[#CF6D28] via-[#E5A93C] to-[#F4BE52] text-[#140D07] p-4">
                  <div className="text-xs font-bold opacity-85">Live OMR Score (+4 / -1)</div>
                  <div className="flex items-baseline justify-between mt-1">
                    <div className="text-3xl font-extrabold">
                      {gradingStats.score}{" "}
                      <span className="text-sm font-semibold opacity-80">
                        / {gradingStats.maxScore}
                      </span>
                    </div>
                    <div className="text-right text-xs font-bold">
                      <div>Accuracy: {gradingStats.accuracy}%</div>
                      <div>
                        +{gradingStats.correct} Correct · -{gradingStats.wrong} Wrong
                      </div>
                    </div>
                  </div>
                </div>

                {/* Quick Paste from PDF Answer Key */}
                <div className="bg-[#140E0A] rounded-xl border border-[#36271C] p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="block text-xs font-bold text-[#F6EFE6]">
                      Official Answer Key &amp; Solutions Sheet
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setGradingOpen(false)}
                        className="text-[11px] font-bold text-[#B8A592] hover:underline"
                      >
                        Back to OMR
                      </button>
                      <a
                        href={answerKeyPdfUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] font-bold text-[#F4BE52] hover:underline"
                      >
                        Open Official Answer Key PDF
                      </a>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <textarea
                      rows={2}
                      value={bulkKeyText}
                      onChange={(e) => setBulkKeyText(e.target.value)}
                      placeholder="Paste copied text e.g.: 1. (2)  2. (4)  3. (1)  21. (15)..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#36271C] bg-[#1C1510] text-[#F6EFE6] text-xs"
                    />
                    <button
                      type="button"
                      onClick={applyBulkKeys}
                      className="px-3 py-1.5 rounded-lg gradient-btn-brand text-xs font-extrabold shrink-0"
                    >
                      Auto-Match
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#F6EFE6]">
                    Check Questions ({questionsToGrade.length})
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-[#B8A592] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showAllInGrader}
                      onChange={(e) => setShowAllInGrader(e.target.checked)}
                    />
                    Show unattempted too
                  </label>
                </div>

                <div className="max-h-[300px] overflow-y-auto space-y-2 pr-1">
                  {questionsToGrade.length === 0 ? (
                    <div className="text-xs text-[#AB9884] py-6 text-center">
                      No attempted questions yet. Toggle &quot;Show unattempted too&quot; or go
                      back to OMR.
                    </div>
                  ) : (
                    questionsToGrade.map((qNum) => {
                      const userAns = (responses[qNum]?.answer ?? "").trim();
                      const key = officialKeys[qNum] ?? "";
                      const kind =
                        responses[qNum]?.kindOverride ??
                        getDefaultKind(qNum, pattern, paper.year);
                      const isCorrect =
                        key && userAns
                          ? kind === "NUMERICAL"
                            ? Math.abs(Number(userAns) - Number(key)) < 0.01
                            : normalizeAnswerValue(userAns) === normalizeAnswerValue(key)
                          : manualGrades[qNum] === "correct";
                      const isWrong =
                        key && userAns
                          ? !isCorrect
                          : manualGrades[qNum] === "wrong";

                      return (
                        <div
                          key={qNum}
                          className={`p-2.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                            isCorrect
                              ? "bg-[#142019] border-[#38C993]/40"
                              : isWrong
                              ? "bg-[#231412] border-[#D94E3E]/40"
                              : "bg-[#16100B] border-[#36271C]"
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-[#F6EFE6] w-8">Q{qNum}</span>
                            <span className="px-2 py-0.5 rounded bg-[#241B14] font-bold text-[#F4BE52]">
                              Yours: {userAns || "—"}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {kind === "MCQ" ? (
                              OPTION_BUTTONS.map((opt) => (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() =>
                                    setOfficialKeys((prev) => ({
                                      ...prev,
                                      [qNum]: opt.value,
                                    }))
                                  }
                                  className={`px-2 py-1 rounded border font-bold ${
                                    normalizeAnswerValue(key) === opt.value
                                      ? "bg-[#E5A93C] text-[#140D07] border-[#E5A93C]"
                                      : "bg-[#1C1510] text-[#B8A592] border-[#36271C]"
                                  }`}
                                >
                                  {opt.label}({opt.alt})
                                </button>
                              ))
                            ) : (
                              <input
                                type="text"
                                value={key}
                                onChange={(e) =>
                                  setOfficialKeys((prev) => ({
                                    ...prev,
                                    [qNum]: e.target.value,
                                  }))
                                }
                                placeholder="Key"
                                className="w-20 px-2 py-1 rounded border border-[#36271C] bg-[#140E0A] text-[#F6EFE6] text-xs font-bold"
                              />
                            )}

                            {userAns && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOfficialKeys((prev) => {
                                      const copy = { ...prev };
                                      delete copy[qNum];
                                      return copy;
                                    });
                                    setManualGrades((prev) => ({ ...prev, [qNum]: "correct" }));
                                  }}
                                  className="px-2 py-0.5 rounded border border-[#38C993]/40 text-xs font-bold text-[#38C993] hover:bg-[#142019]"
                                  title="Mark Correct (+4)"
                                >
                                  Right
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOfficialKeys((prev) => {
                                      const copy = { ...prev };
                                      delete copy[qNum];
                                      return copy;
                                    });
                                    setManualGrades((prev) => ({ ...prev, [qNum]: "wrong" }));
                                  }}
                                  className="px-2 py-0.5 rounded border border-[#D94E3E]/40 text-xs font-bold text-[#F79A8E] hover:bg-[#231412]"
                                  title="Mark Wrong (-1)"
                                >
                                  Wrong
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {saveError && (
                  <div className="p-2.5 rounded-xl bg-[#2A1412] border border-[#D94E3E]/40 text-[#F7C5BE] text-xs">
                    {saveError}
                  </div>
                )}

                {savedSessionId ? (
                  <div className="p-3 rounded-xl bg-[#142019] border border-[#38C993]/40 text-[#38C993] text-xs flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold">Saved to Reports &amp; Analytics!</span>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/session/${savedSessionId}`}
                        className="px-3 py-1.5 rounded-lg gradient-btn-brand font-extrabold"
                      >
                        View Full History
                      </Link>
                      <Link
                        href="/reports"
                        className="px-3 py-1.5 rounded-lg bg-[#38C993] text-[#140D07] font-extrabold"
                      >
                        All Reports
                      </Link>
                    </div>
                  </div>
                ) : (
                  <HoldConfirmButton
                    idleLabel={
                      savingResult ? "Submitting..." : "Hold to Submit & View Result"
                    }
                    holdingLabel="Keep holding..."
                    releasedLabel="Released · Safe"
                    confirmedLabel="Submitted!"
                    holdDurationMs={650}
                    variant="amber"
                    disabled={savingResult}
                    onConfirm={() => void submitOmrPaper("COMPLETED")}
                    className="w-full px-3 py-3 rounded-xl text-xs font-medium"
                  />
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Separate Link for Hidden Answer Key */}
      <div className="espresso-card rounded-2xl border-[#E5A93C]/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-xs font-extrabold text-[#F4BE52]">
            Official Answer Key (Hidden from Question Paper Above)
          </div>
          <p className="text-xs text-[#AB9884] mt-0.5">
            The last page containing the Answer Key is removed during CBT solving. Open it
            anytime via its separate link below or just click Final Submit for automatic grading.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleOpenAnswerKeyModal()}
            className="px-3.5 py-2 rounded-xl bg-[#241B14] border border-[#E5A93C]/40 hover:border-[#E5A93C] text-[#F4BE52] text-xs font-bold"
          >
            View Answer Key Table
          </button>
          <a
            href={answerKeyPdfUrl}
            target="_blank"
            rel="noreferrer"
            className="px-3.5 py-2 rounded-xl gradient-btn-brand text-xs font-extrabold"
          >
            Open Answer Key PDF
          </a>
        </div>
      </div>

      {/* Answer Key Table Modal */}
      {answerKeyModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="espresso-card animate-origin-pop rounded-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#36271C] flex items-center justify-between gap-2">
              <div>
                <div className="font-bold text-sm text-[#F6EFE6]">
                  Official Answer Key · {paper.title}
                </div>
                <div className="text-xs text-[#AB9884]">
                  Extracted from the last page of the official paper PDF
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={answerKeyPdfUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-lg gradient-btn-brand text-xs font-extrabold"
                >
                  Open Answer Key PDF
                </a>
                <button
                  type="button"
                  onClick={() => setAnswerKeyModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-[#36271C] hover:border-[#E5A93C]/60 text-xs font-semibold text-[#AB9884] hover:text-[#F6EFE6]"
                >
                  Close
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto flex-1">
              {answerKeyLoading ? (
                <div className="py-10 text-center text-xs text-[#AB9884]">
                  Extracting official answer key from PDF...
                </div>
              ) : answerKeyModalError ? (
                <div className="p-4 rounded-xl bg-[#2A1412] border border-[#D94E3E]/40 text-xs text-[#F7C5BE] space-y-2">
                  <div>{answerKeyModalError}</div>
                  <a
                    href={answerKeyPdfUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block font-bold underline"
                  >
                    Open Answer Key PDF directly
                  </a>
                </div>
              ) : extractedKeysModal && Object.keys(extractedKeysModal).length > 0 ? (
                <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2">
                  {Object.entries(extractedKeysModal)
                    .sort((a, b) => Number(a[0]) - Number(b[0]))
                    .map(([qNum, keyVal]) => {
                      const disp =
                        keyVal === "1"
                          ? "A (1)"
                          : keyVal === "2"
                          ? "B (2)"
                          : keyVal === "3"
                          ? "C (3)"
                          : keyVal === "4"
                          ? "D (4)"
                          : keyVal;
                      return (
                        <div
                          key={qNum}
                          className="p-2 rounded-xl border border-[#36271C] bg-[#140E0A] text-xs flex items-center justify-between"
                        >
                          <span className="font-bold text-[#AB9884]">Q{qNum}</span>
                          <span className="font-extrabold text-[#F4BE52]">{disp}</span>
                        </div>
                      );
                    })}
                </div>
              ) : (
                <div className="py-8 text-center text-xs text-[#B8A592] space-y-3">
                  <div>
                    This scanned PDF does not contain selectable key text. View the extracted Answer
                    Key page directly as PDF:
                  </div>
                  <a
                    href={answerKeyPdfUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block px-4 py-2 rounded-xl gradient-btn-brand font-extrabold"
                  >
                    Open Official Answer Key PDF
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal (matches Mock Test modal) */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="espresso-card animate-origin-pop rounded-2xl max-w-md w-full p-6 space-y-4">
            <div>
              <h3 className="font-bold text-base text-[#F6EFE6]">Submit CBT OMR Test?</h3>
              <p className="text-xs text-[#AB9884]">
                Your responses will be graded against the official answer key and saved to
                Reports.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center bg-[#140E0A] p-3 rounded-xl border border-[#36271C] text-xs">
              <div>
                <div className="text-lg font-bold text-[#38C993]">{stats.answered}</div>
                <div className="text-[#AB9884]">Answered</div>
              </div>
              <div>
                <div className="text-lg font-bold text-[#F4BE52]">{stats.marked}</div>
                <div className="text-[#AB9884]">Marked</div>
              </div>
              <div>
                <div className="text-lg font-bold text-[#F6EFE6]">
                  {Math.max(0, totalQuestions - stats.answered)}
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
                idleLabel={savingResult ? "Submitting..." : "Hold to Confirm & Submit"}
                holdingLabel="Keep holding..."
                releasedLabel="Released · Keep solving"
                confirmedLabel="Submitted!"
                holdDurationMs={650}
                variant="amber"
                disabled={savingResult}
                onConfirm={() => {
                  setShowSubmitModal(false);
                  handleTopFinalSubmitClick();
                }}
                className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl text-sm font-medium"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
