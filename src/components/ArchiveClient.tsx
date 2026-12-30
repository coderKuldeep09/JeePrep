"use client";

import React, { startTransition, useEffect, useState, useCallback } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  LiquidBookmarkButton,
  SearchExpandInput,
  TabPillGlide,
} from "./MotionPrimitives";
import { STUDY_NOTES_DATA, type StudyNoteItem } from "@/db/notes-data";
import type { Difficulty, PyqPaper, Question, QuestionType, Subject } from "@/types";

const MathText = dynamic(() => import("./MathText").then((m) => m.MathText), {
  ssr: false,
  loading: () => <span className="text-xs text-[#AB9884]">Formatting equation...</span>,
});

export function ArchiveClient() {
  const [tab, setTab] = useState<"papers" | "notes" | "bank" | "bookmarks">("papers");

  // Notes state
  const [noteSubject, setNoteSubject] = useState<"All" | Subject>("All");
  const [noteSearch, setNoteSearch] = useState("");
  const [previewNote, setPreviewNote] = useState<StudyNoteItem | null>(null);

  // Papers state
  const [papers, setPapers] = useState<PyqPaper[]>([]);
  const [visiblePaperCount, setVisiblePaperCount] = useState(24);
  const [years, setYears] = useState<Array<{ year: number; count: number }>>([]);
  const [yearFilter, setYearFilter] = useState("All");
  const [examFilter, setExamFilter] = useState("All");
  const [paperSearch, setPaperSearch] = useState("");
  const [previewPaper, setPreviewPaper] = useState<PyqPaper | null>(null);

  // Question Bank state
  const [questions, setQuestions] = useState<Question[]>([]);
  const [qSubject, setQSubject] = useState("All");
  const [qDifficulty, setQDifficulty] = useState("All");
  const [qSearch, setQSearch] = useState("");
  const [expandedSolutions, setExpandedSolutions] = useState<Set<number>>(new Set());

  // Bookmarks state
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<number>>(new Set());
  const [bookmarks, setBookmarks] = useState<Array<{ bookmarkId: number; question: Question }>>([]);

  // Add Question Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [newQ, setNewQ] = useState({
    subject: "Physics" as Subject,
    chapter: "",
    topic: "",
    difficulty: "Medium" as Difficulty,
    type: "MCQ" as QuestionType,
    year: "2025",
    question_text: "",
    optA: "",
    optB: "",
    optC: "",
    optD: "",
    correct_answer: "0",
    solution_steps: "",
    formula_hint: "",
  });
  const [savingQ, setSavingQ] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  // Bulk Import Modal
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkJsonText, setBulkJsonText] = useState("");
  const [bulkReplaceExisting, setBulkReplaceExisting] = useState(true);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkSummary, setBulkSummary] = useState<{
    inserted: number;
    updated: number;
    skipped: number;
    dedupedRemoved: number;
    totalQuestionsInDb: number;
  } | null>(null);

  const loadPapers = useCallback(async () => {
    const params = new URLSearchParams({
      year: yearFilter,
      exam: examFilter,
      search: paperSearch,
    });
    const res = await fetch(`/api/pyq-papers?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      startTransition(() => {
        setPapers(data.papers ?? []);
        setYears(data.years ?? []);
        setVisiblePaperCount(24);
      });
    }
  }, [yearFilter, examFilter, paperSearch]);

  const loadQuestions = useCallback(async () => {
    const params = new URLSearchParams({
      subject: qSubject,
      difficulty: qDifficulty,
      search: qSearch,
    });
    const res = await fetch(`/api/questions?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      startTransition(() => {
        setQuestions(data.questions ?? []);
      });
    }
  }, [qSubject, qDifficulty, qSearch]);

  const loadBookmarks = useCallback(async () => {
    const res = await fetch("/api/bookmarks");
    if (res.ok) {
      const data = await res.json();
      startTransition(() => {
        setBookmarks(data.bookmarks ?? []);
        setBookmarkedIds(new Set(data.bookmarkedIds ?? []));
      });
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadPapers();
    }, 120);
    return () => window.clearTimeout(t);
  }, [loadPapers]);

  useEffect(() => {
    const delay = tab === "bank" ? 0 : 900;
    const t = window.setTimeout(() => {
      void loadQuestions();
    }, delay);
    return () => window.clearTimeout(t);
  }, [loadQuestions, tab]);

  useEffect(() => {
    const delay = tab === "bookmarks" ? 0 : 950;
    const t = window.setTimeout(() => {
      void loadBookmarks();
    }, delay);
    return () => window.clearTimeout(t);
  }, [loadBookmarks, tab]);

  async function toggleBookmark(questionId: number) {
    const res = await fetch("/api/bookmarks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId }),
    });
    if (res.ok) {
      loadBookmarks();
    }
  }

  function toggleSolution(id: number) {
    setExpandedSolutions((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleAddQuestion(e: React.FormEvent) {
    e.preventDefault();
    setAddError(null);
    setSavingQ(true);
    try {
      const payload = {
        subject: newQ.subject,
        chapter: newQ.chapter,
        topic: newQ.topic || newQ.chapter,
        difficulty: newQ.difficulty,
        type: newQ.type,
        year: newQ.year ? Number(newQ.year) : null,
        question_text: newQ.question_text,
        options:
          newQ.type === "MCQ" ? [newQ.optA, newQ.optB, newQ.optC, newQ.optD] : null,
        correct_answer: newQ.correct_answer,
        solution_steps: newQ.solution_steps,
        formula_hint: newQ.formula_hint || null,
      };
      const res = await fetch("/api/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setAddError(data.error || "Failed to add question");
        setSavingQ(false);
        return;
      }
      setShowAddModal(false);
      setSavingQ(false);
      loadQuestions();
    } catch {
      setAddError("Network error");
      setSavingQ(false);
    }
  }

  async function handleBulkImport(e: React.FormEvent) {
    e.preventDefault();
    setBulkError(null);
    setBulkSummary(null);
    setBulkLoading(true);
    try {
      const parsedJson = JSON.parse(bulkJsonText);
      const questionsArray = Array.isArray(parsedJson) ? parsedJson : parsedJson?.questions;
      if (!Array.isArray(questionsArray) || questionsArray.length === 0) {
        setBulkError("Provide a non-empty JSON array of questions or { questions: [...] }.");
        setBulkLoading(false);
        return;
      }
      const res = await fetch("/api/questions/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questions: questionsArray,
          replaceExisting: bulkReplaceExisting,
          dedupeTableFirst: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBulkError(data.error || "Import failed");
      } else {
        setBulkSummary(data);
        loadQuestions();
      }
    } catch (err) {
      setBulkError(err instanceof Error ? `Invalid JSON: ${err.message}` : "Invalid JSON");
    } finally {
      setBulkLoading(false);
    }
  }

  return (
    <div className="space-y-6 animate-reveal">
      {/* Banner */}
      <div className="gradient-frame-brand p-[2px] rounded-[28px] shadow-[0_22px_60px_-18px_rgba(229,169,60,0.22)]">
        <div className="soft-blush-card rounded-[26px] p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#F6EFE6]">
                <span className="gradient-text-brand">173 PYQ Papers</span>, 39 Notes &amp; 13,444+
                Questions
              </h1>
              <p className="text-[#B8A592] text-sm mt-1">
                All 173 JEE Main &amp; AIEEE PDF papers, 39 Physics/Chemistry/Maths chapter notes,
                and 13,444+ solved PYQs stored cleanly inside your repository.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setTab("notes");
                  setNoteSubject("Physics");
                }}
                className="px-3.5 py-2 rounded-xl bg-[#211811] border border-[#36271C] hover:border-[#E5A93C]/60 text-[#F6EFE6] text-xs font-semibold transition-colors"
              >
                Physics Notes (7)
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("notes");
                  setNoteSubject("Chemistry");
                }}
                className="px-3.5 py-2 rounded-xl bg-[#211811] border border-[#36271C] hover:border-[#E5A93C]/60 text-[#F6EFE6] text-xs font-semibold transition-colors"
              >
                Chemistry Notes (6)
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("notes");
                  setNoteSubject("Mathematics");
                }}
                className="gradient-btn-brand px-3.5 py-2 rounded-xl text-xs font-extrabold"
              >
                Maths Notes (26)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TabPillGlide
          activeId={tab}
          onSelect={(id) => setTab(id as "papers" | "notes" | "bank" | "bookmarks")}
          items={[
            { id: "papers", label: "Official PYQ PDFs (173)" },
            { id: "notes", label: `Study Notes PDFs (${STUDY_NOTES_DATA.length})` },
            { id: "bank", label: `Interactive Bank (${questions.length})` },
            { id: "bookmarks", label: `Bookmarked (${bookmarks.length})` },
          ]}
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setBulkError(null);
              setBulkSummary(null);
              setShowBulkModal(true);
            }}
            className="px-3.5 py-2 rounded-xl bg-[#211811] border border-[#36271C] hover:border-[#E5A93C]/60 text-[#F6EFE6] text-xs font-semibold shadow-sm"
          >
            Bulk Import JSON
          </button>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2 rounded-xl bg-[#38C993] hover:brightness-110 text-[#140D07] text-xs font-extrabold shadow-sm"
          >
            Add Custom Question
          </button>
        </div>
      </div>

      {/* TAB 1: 173 PYQ PDFs */}
      {tab === "papers" && (
        <div className="space-y-4">
          <div className="espresso-card rounded-2xl p-4 flex flex-wrap gap-3 items-center">
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#36271C] text-xs font-semibold bg-[#140E0A] text-[#F6EFE6]"
            >
              <option value="All">All Years (2002–2025)</option>
              {years.map((y) => (
                <option key={y.year} value={String(y.year)}>
                  {y.year} ({y.count} papers)
                </option>
              ))}
            </select>

            <select
              value={examFilter}
              onChange={(e) => setExamFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#36271C] text-xs font-semibold bg-[#140E0A] text-[#F6EFE6]"
            >
              <option value="All">All Exams</option>
              <option value="JEE Main">JEE Main (2013–2025)</option>
              <option value="AIEEE">AIEEE (2002–2012)</option>
            </select>

            <SearchExpandInput
              value={paperSearch}
              onChange={setPaperSearch}
              placeholder="Search shift, date, January, April..."
              collapsedLabel="Search Paper"
            />

            <span className="text-xs font-semibold text-[#AB9884] ml-auto">
              Showing {papers.length} papers
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {papers.slice(0, visiblePaperCount).map((p) => (
              <div
                key={p.id}
                className="espresso-card espresso-card-interactive rounded-2xl p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-[#E5A93C]/15 text-[#F4BE52] text-[11px] font-bold">
                      {p.exam_name} · {p.year}
                    </span>
                    <span className="text-[11px] font-medium text-[#AB9884]">
                      {p.session_or_mode}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#F6EFE6] leading-snug">{p.title}</h3>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#36271C]">
                  <Link
                    href={`/papers/${p.id}`}
                    prefetch={false}
                    className="flex-1 py-1.5 px-2.5 rounded-lg gradient-btn-brand text-xs font-extrabold inline-flex items-center justify-center"
                  >
                    CBT OMR
                  </Link>
                  <button
                    type="button"
                    onClick={() => setPreviewPaper(p)}
                    className="py-1.5 px-2.5 rounded-lg bg-[#241B14] border border-[#3E2D20] hover:border-[#E5A93C]/60 text-xs font-semibold text-[#F6EFE6]"
                  >
                    Preview
                  </button>
                  <a
                    href={`/api/pyq-papers/${p.id}/pdf?part=answer-key`}
                    target="_blank"
                    rel="noreferrer"
                    className="py-1.5 px-2.5 rounded-lg bg-[#2C2014] border border-[#E5A93C]/35 hover:border-[#E5A93C] text-[#F4BE52] text-xs font-semibold"
                    title="Open Official Answer Key Only (Last Page)"
                  >
                    Ans Key
                  </a>
                  <a
                    href={`/api/pyq-papers/${p.id}/pdf?part=full`}
                    target="_blank"
                    rel="noreferrer"
                    className="py-1.5 px-2.5 rounded-lg bg-[#16100B] border border-[#36271C] hover:border-[#E5A93C]/50 text-[#AB9884] hover:text-[#F6EFE6] text-xs font-semibold"
                    title="Open Full Paper PDF (From Your GitHub Archive)"
                  >
                    PDF
                  </a>
                </div>
              </div>
            ))}
          </div>

          {papers.length > visiblePaperCount && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setVisiblePaperCount((c) => c + 36)}
                className="px-5 py-2.5 rounded-xl bg-[#211811] border border-[#3E2D20] hover:border-[#E5A93C]/60 text-xs font-bold text-[#F6EFE6]"
              >
                Load More Papers ({visiblePaperCount} / {papers.length})
              </button>
              <button
                type="button"
                onClick={() => setVisiblePaperCount(papers.length)}
                className="px-4 py-2.5 rounded-xl bg-[#16100B] border border-[#36271C] hover:border-[#E5A93C]/50 text-xs font-semibold text-[#AB9884] hover:text-[#F6EFE6]"
              >
                Show All ({papers.length})
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: INTERACTIVE QUESTION BANK */}
      {tab === "bank" && (
        <div className="space-y-4">
          <div className="espresso-card rounded-2xl p-4 flex flex-wrap gap-3 items-center">
            <select
              value={qSubject}
              onChange={(e) => setQSubject(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#36271C] text-xs font-semibold bg-[#140E0A] text-[#F6EFE6]"
            >
              <option value="All">All Subjects</option>
              <option value="Physics">Physics</option>
              <option value="Chemistry">Chemistry</option>
              <option value="Mathematics">Mathematics</option>
            </select>

            <select
              value={qDifficulty}
              onChange={(e) => setQDifficulty(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#36271C] text-xs font-semibold bg-[#140E0A] text-[#F6EFE6]"
            >
              <option value="All">All Difficulties</option>
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>

            <SearchExpandInput
              value={qSearch}
              onChange={setQSearch}
              placeholder="Search chapter, topic, or question text..."
              collapsedLabel="Search Questions"
            />
          </div>

          <div className="space-y-4">
            {questions.map((q) => {
              const expanded = expandedSolutions.has(q.id);
              const isBookmarked = bookmarkedIds.has(q.id);
              return (
                <div key={q.id} className="espresso-card rounded-2xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-lg bg-[#E5A93C]/15 text-[#F4BE52] text-xs font-semibold">
                        {q.subject} · {q.chapter}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-lg bg-[#241B14] border border-[#36271C] text-[#B8A592] text-xs font-medium">
                        {q.difficulty} · {q.type}
                      </span>
                      {q.year && <span className="text-xs text-[#AB9884]">{q.year}</span>}
                    </div>
                    <LiquidBookmarkButton
                      active={isBookmarked}
                      onToggle={() => toggleBookmark(q.id)}
                      activeText="Bookmarked"
                      idleText="Bookmark"
                    />
                  </div>

                  <div className="text-sm text-[#F6EFE6] leading-relaxed">
                    <MathText text={q.question_text} />
                  </div>

                  {q.options && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, idx) => (
                        <div
                          key={idx}
                          className="px-3 py-2 rounded-xl border border-[#36271C] bg-[#140E0A] text-[#F6EFE6] text-xs flex gap-2"
                        >
                          <span className="font-bold text-[#F4BE52]">
                            ({String.fromCharCode(65 + idx)})
                          </span>
                          <MathText text={opt} />
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleSolution(q.id)}
                    className="text-xs font-bold text-[#F4BE52] hover:underline"
                  >
                    {expanded ? "Hide Answer & Solution" : "View Answer & Step-by-Step Solution"}
                  </button>

                  {expanded && (
                    <div className="rounded-xl bg-[#140E0A] border border-[#E5A93C]/35 p-4 space-y-2 text-xs animate-origin-pop">
                      <div className="font-bold text-[#38C993]">
                        Correct Answer:{" "}
                        {q.type === "MCQ"
                          ? `Option (${String.fromCharCode(65 + Number(q.correct_answer))})`
                          : q.correct_answer}
                      </div>
                      {q.formula_hint && (
                        <div className="bg-[#1C1510] p-2.5 rounded-lg border border-[#36271C] text-[#F4BE52] flex items-start gap-1.5">
                          <span className="font-bold shrink-0">Hint:</span>
                          <MathText text={q.formula_hint} />
                        </div>
                      )}
                      <div className="text-[#F6EFE6] text-sm leading-relaxed">
                        <MathText text={q.solution_steps} />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB: STUDY NOTES PDFs (39) */}
      {tab === "notes" && (
        <div className="space-y-4">
          <div className="espresso-card rounded-2xl p-4 flex flex-wrap gap-3 items-center">
            <select
              value={noteSubject}
              onChange={(e) => setNoteSubject(e.target.value as "All" | Subject)}
              className="px-3 py-2 rounded-xl border border-[#36271C] text-xs font-semibold bg-[#140E0A] text-[#F6EFE6]"
            >
              <option value="All">All Subjects ({STUDY_NOTES_DATA.length})</option>
              <option value="Physics">Physics (7)</option>
              <option value="Chemistry">Chemistry (6)</option>
              <option value="Mathematics">Mathematics (26)</option>
            </select>

            <SearchExpandInput
              value={noteSearch}
              onChange={setNoteSearch}
              placeholder="Search chapter, unit, Organic, Calculus..."
              collapsedLabel="Search Notes"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {STUDY_NOTES_DATA.filter((n) => {
              if (noteSubject !== "All" && n.subject !== noteSubject) return false;
              const q = noteSearch.trim().toLowerCase();
              if (!q) return true;
              return (
                n.title.toLowerCase().includes(q) ||
                n.chapters.toLowerCase().includes(q) ||
                n.unit.toLowerCase().includes(q)
              );
            }).map((n) => (
              <div
                key={n.id}
                className="espresso-card espresso-card-interactive rounded-2xl p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-[#E5A93C]/15 text-[#F4BE52] text-[11px] font-bold">
                      {n.subject} · {n.unit}
                    </span>
                    <span className="text-[11px] font-semibold text-[#AB9884]">
                      {n.pages} pages
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[#F6EFE6] leading-snug">{n.title}</h3>
                  {n.chapters !== n.title && (
                    <p className="text-xs text-[#B8A592] mt-1 line-clamp-3">{n.chapters}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-[#36271C]">
                  <button
                    type="button"
                    onClick={() => setPreviewNote(n)}
                    className="flex-1 py-1.5 px-3 rounded-lg bg-[#241B14] border border-[#3E2D20] hover:border-[#E5A93C]/60 text-xs font-semibold text-[#F6EFE6]"
                  >
                    Preview PDF
                  </button>
                  <a
                    href={n.pdf_url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 py-1.5 px-3 rounded-lg gradient-btn-brand text-xs font-extrabold inline-flex items-center justify-center"
                  >
                    Open Drive
                  </a>
                </div>
              </div>
            ))}
          </div>

          {papers.length > visiblePaperCount && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setVisiblePaperCount((c) => c + 36)}
                className="px-5 py-2.5 rounded-xl bg-[#211811] border border-[#3E2D20] hover:border-[#E5A93C]/60 text-xs font-bold text-[#F6EFE6]"
              >
                Load More Papers ({visiblePaperCount} / {papers.length})
              </button>
              <button
                type="button"
                onClick={() => setVisiblePaperCount(papers.length)}
                className="px-4 py-2.5 rounded-xl bg-[#16100B] border border-[#36271C] hover:border-[#E5A93C]/50 text-xs font-semibold text-[#AB9884] hover:text-[#F6EFE6]"
              >
                Show All ({papers.length})
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: BOOKMARKS */}
      {tab === "bookmarks" && (
        <div className="space-y-4">
          {bookmarks.length === 0 ? (
            <div className="espresso-card rounded-2xl p-10 text-center text-sm text-[#AB9884]">
              No bookmarked questions yet. Click Bookmark on any question while practicing or
              reviewing solutions!
            </div>
          ) : (
            bookmarks.map(({ bookmarkId, question: q }) => (
              <div key={bookmarkId} className="espresso-card rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-0.5 rounded-lg bg-[#E5A93C]/15 text-[#F4BE52] text-xs font-semibold">
                    {q.subject} · {q.chapter} ({q.difficulty})
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleBookmark(q.id)}
                    className="text-xs font-semibold text-[#D94E3E] hover:underline"
                  >
                    Remove Bookmark
                  </button>
                </div>
                <div className="text-sm text-[#F6EFE6]">
                  <MathText text={q.question_text} />
                </div>
                <div className="rounded-xl bg-[#140E0A] border border-[#36271C] p-3.5 text-xs space-y-1.5">
                  <div className="font-bold text-[#38C993]">
                    Answer:{" "}
                    {q.type === "MCQ"
                      ? `Option (${String.fromCharCode(65 + Number(q.correct_answer))})`
                      : q.correct_answer}
                  </div>
                  <div className="text-sm text-[#F6EFE6]">
                    <MathText text={q.solution_steps} />
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* PDF Preview Modal */}
      {previewPaper && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="espresso-card animate-origin-pop rounded-2xl max-w-5xl w-full h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#36271C] flex items-center justify-between">
              <div>
                <div className="font-bold text-sm text-[#F6EFE6]">{previewPaper.title}</div>
                <div className="text-xs text-[#AB9884]">
                  {previewPaper.exam_name} · {previewPaper.session_or_mode}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href={`/papers/${previewPaper.id}`}
                  className="px-3 py-1.5 rounded-lg gradient-btn-brand text-xs font-extrabold"
                >
                  Solve CBT OMR
                </Link>
                <a
                  href={`/api/pyq-papers/${previewPaper.id}/pdf?part=answer-key`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-[#2C2014] border border-[#E5A93C]/40 text-[#F4BE52] text-xs font-semibold"
                >
                  Answer Key PDF
                </a>
                <a
                  href={`/api/pyq-papers/${previewPaper.id}/pdf?part=full`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-[#241B14] border border-[#3E2D20] text-[#F6EFE6] text-xs font-semibold"
                >
                  Full Paper PDF
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewPaper(null)}
                  className="px-3 py-1.5 rounded-lg border border-[#36271C] hover:border-[#E5A93C]/60 text-xs font-semibold text-[#AB9884] hover:text-[#F6EFE6]"
                >
                  Close
                </button>
              </div>
            </div>
            <iframe
              src={`/api/pyq-papers/${previewPaper.id}/pdf?part=questions#toolbar=1&view=FitH`}
              className="flex-1 w-full border-0 bg-[#FAF6F0]"
              title={previewPaper.title}
            />
          </div>
        </div>
      )}

      {/* Note PDF Preview Modal */}
      {previewNote && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="espresso-card animate-origin-pop rounded-2xl max-w-5xl w-full h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#36271C] flex items-center justify-between">
              <div>
                <div className="font-bold text-sm text-[#F6EFE6]">{previewNote.title}</div>
                <div className="text-xs text-[#AB9884]">
                  {previewNote.subject} · {previewNote.unit} · {previewNote.pages} pages
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewNote.pdf_url}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-lg gradient-btn-brand text-xs font-extrabold"
                >
                  Open in New Tab
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewNote(null)}
                  className="px-3 py-1.5 rounded-lg border border-[#36271C] hover:border-[#E5A93C]/60 text-xs font-semibold text-[#AB9884] hover:text-[#F6EFE6]"
                >
                  Close
                </button>
              </div>
            </div>
            <iframe
              src={`https://drive.google.com/file/d/${previewNote.drive_file_id}/preview`}
              className="flex-1 w-full border-0 bg-[#FAF6F0]"
              title={previewNote.title}
            />
          </div>
        </div>
      )}

      {/* Add Custom Question Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="espresso-card animate-origin-pop rounded-2xl max-w-2xl w-full p-6 space-y-4 my-8 text-[#F6EFE6]">
            <div className="flex items-center justify-between border-b border-[#36271C] pb-3">
              <h3 className="font-bold text-base text-[#F6EFE6]">
                Add Question & Solution to Database
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-2.5 py-1 rounded-lg border border-[#36271C] hover:border-[#E5A93C]/60 text-xs font-semibold text-[#AB9884] hover:text-[#F6EFE6]"
              >
                Close
              </button>
            </div>

            {addError && (
              <div className="p-3 rounded-xl bg-[#2A1412] border border-[#D94E3E]/40 text-xs text-[#F7C5BE]">
                {addError}
              </div>
            )}

            <form onSubmit={handleAddQuestion} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold mb-1 text-[#AB9884]">Subject</label>
                  <select
                    value={newQ.subject}
                    onChange={(e) => setNewQ({ ...newQ, subject: e.target.value as Subject })}
                    className="w-full px-2.5 py-2 rounded-lg border border-[#36271C] bg-[#140E0A] text-[#F6EFE6]"
                  >
                    <option value="Physics">Physics</option>
                    <option value="Chemistry">Chemistry</option>
                    <option value="Mathematics">Mathematics</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1 text-[#AB9884]">Difficulty</label>
                  <select
                    value={newQ.difficulty}
                    onChange={(e) =>
                      setNewQ({ ...newQ, difficulty: e.target.value as Difficulty })
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-[#36271C] bg-[#140E0A] text-[#F6EFE6]"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1 text-[#AB9884]">Type</label>
                  <select
                    value={newQ.type}
                    onChange={(e) =>
                      setNewQ({ ...newQ, type: e.target.value as QuestionType })
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-[#36271C] bg-[#140E0A] text-[#F6EFE6]"
                  >
                    <option value="MCQ">MCQ</option>
                    <option value="NUMERICAL">NUMERICAL</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1 text-[#AB9884]">Year</label>
                  <input
                    type="number"
                    value={newQ.year}
                    onChange={(e) => setNewQ({ ...newQ, year: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-lg border border-[#36271C] bg-[#140E0A] text-[#F6EFE6]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1 text-[#AB9884]">Chapter *</label>
                  <input
                    required
                    value={newQ.chapter}
                    onChange={(e) => setNewQ({ ...newQ, chapter: e.target.value })}
                    placeholder="e.g. Electrostatics"
                    className="w-full px-3 py-2 rounded-lg border border-[#36271C] bg-[#140E0A] text-[#F6EFE6]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1 text-[#AB9884]">Topic</label>
                  <input
                    value={newQ.topic}
                    onChange={(e) => setNewQ({ ...newQ, topic: e.target.value })}
                    placeholder="e.g. Gauss Law"
                    className="w-full px-3 py-2 rounded-lg border border-[#36271C] bg-[#140E0A] text-[#F6EFE6]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1 text-[#AB9884]">
                  Question Text * (Supports LaTeX $...$)
                </label>
                <textarea
                  required
                  rows={3}
                  value={newQ.question_text}
                  onChange={(e) => setNewQ({ ...newQ, question_text: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#36271C] bg-[#140E0A] text-[#F6EFE6]"
                />
              </div>

              {newQ.type === "MCQ" ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    required
                    placeholder="Option A"
                    value={newQ.optA}
                    onChange={(e) => setNewQ({ ...newQ, optA: e.target.value })}
                    className="px-3 py-2 rounded-lg border border-[#36271C] bg-[#140E0A] text-[#F6EFE6]"
                  />
                  <input
                    required
                    placeholder="Option B"
                    value={newQ.optB}
                    onChange={(e) => setNewQ({ ...newQ, optB: e.target.value })}
                    className="px-3 py-2 rounded-lg border border-[#36271C] bg-[#140E0A] text-[#F6EFE6]"
                  />
                  <input
                    required
                    placeholder="Option C"
                    value={newQ.optC}
                    onChange={(e) => setNewQ({ ...newQ, optC: e.target.value })}
                    className="px-3 py-2 rounded-lg border border-[#36271C] bg-[#140E0A] text-[#F6EFE6]"
                  />
                  <input
                    required
                    placeholder="Option D"
                    value={newQ.optD}
                    onChange={(e) => setNewQ({ ...newQ, optD: e.target.value })}
                    className="px-3 py-2 rounded-lg border border-[#36271C] bg-[#140E0A] text-[#F6EFE6]"
                  />
                  <div className="sm:col-span-2">
                    <label className="block font-semibold mb-1 text-[#AB9884]">Correct Option</label>
                    <select
                      value={newQ.correct_answer}
                      onChange={(e) => setNewQ({ ...newQ, correct_answer: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-[#36271C] bg-[#140E0A] text-[#F6EFE6]"
                    >
                      <option value="0">Option A</option>
                      <option value="1">Option B</option>
                      <option value="2">Option C</option>
                      <option value="3">Option D</option>
                    </select>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block font-semibold mb-1 text-[#AB9884]">
                    Correct Numerical Value *
                  </label>
                  <input
                    required
                    value={newQ.correct_answer}
                    onChange={(e) => setNewQ({ ...newQ, correct_answer: e.target.value })}
                    placeholder="e.g. 42"
                    className="w-full px-3 py-2 rounded-lg border border-[#36271C] bg-[#140E0A] text-[#F6EFE6]"
                  />
                </div>
              )}

              <div>
                <label className="block font-semibold mb-1 text-[#AB9884]">Formula / Hint</label>
                <input
                  value={newQ.formula_hint}
                  onChange={(e) => setNewQ({ ...newQ, formula_hint: e.target.value })}
                  placeholder="e.g. $F = ma$"
                  className="w-full px-3 py-2 rounded-lg border border-[#36271C] bg-[#140E0A] text-[#F6EFE6]"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1 text-[#AB9884]">
                  Step-by-Step Solution *
                </label>
                <textarea
                  required
                  rows={3}
                  value={newQ.solution_steps}
                  onChange={(e) => setNewQ({ ...newQ, solution_steps: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#36271C] bg-[#140E0A] text-[#F6EFE6]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl border border-[#36271C] font-semibold text-[#AB9884]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingQ}
                  className="px-4 py-2 rounded-xl gradient-btn-brand font-extrabold"
                >
                  {savingQ ? "Saving..." : "Save Question"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk JSON Import Modal (With Deduplicate & Replace) */}
      {showBulkModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="espresso-card animate-origin-pop rounded-2xl max-w-2xl w-full p-6 space-y-4 my-8 text-[#F6EFE6]">
            <div className="flex items-center justify-between border-b border-[#36271C] pb-3">
              <h3 className="font-bold text-base text-[#F6EFE6]">
                Bulk Import Questions (No Duplicates)
              </h3>
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="px-2.5 py-1 rounded-lg border border-[#36271C] hover:border-[#E5A93C]/60 text-xs font-semibold text-[#AB9884] hover:text-[#F6EFE6]"
              >
                Close
              </button>
            </div>

            <p className="text-xs text-[#AB9884]">
              Paste a JSON array of questions (up to 500 per batch). Matching questions are
              automatically replaced or skipped so duplicates are never added to the database.
            </p>

            {bulkError && (
              <div className="p-3 rounded-xl bg-[#2A1412] border border-[#D94E3E]/40 text-xs text-[#F7C5BE]">
                {bulkError}
              </div>
            )}

            {bulkSummary && (
              <div className="p-3 rounded-xl bg-[#142019] border border-[#38C993]/40 text-xs text-[#38C993] space-y-1">
                <div className="font-bold">Import Complete</div>
                <div>
                  Inserted: <strong>{bulkSummary.inserted}</strong> · Replaced:{" "}
                  <strong>{bulkSummary.updated}</strong> · Skipped:{" "}
                  <strong>{bulkSummary.skipped}</strong> · Total DB Questions:{" "}
                  <strong>{bulkSummary.totalQuestionsInDb}</strong>
                </div>
              </div>
            )}

            <form onSubmit={handleBulkImport} className="space-y-3 text-xs">
              <textarea
                required
                rows={9}
                value={bulkJsonText}
                onChange={(e) => setBulkJsonText(e.target.value)}
                placeholder={`[\n  {\n    "subject": "Physics",\n    "chapter": "Electrostatics",\n    "topic": "Gauss Law",\n    "difficulty": "Medium",\n    "type": "MCQ",\n    "year": 2024,\n    "shift": "27 Jan Shift 1",\n    "question_text": "...",\n    "options": ["A", "B", "C", "D"],\n    "correct_answer": "0",\n    "solution_steps": "..."\n  }\n]`}
                className="w-full px-3 py-2 rounded-lg border border-[#36271C] bg-[#140E0A] text-[#F6EFE6] font-mono text-[11px]"
              />

              <label className="inline-flex items-center gap-2 text-[#B8A592] font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={bulkReplaceExisting}
                  onChange={(e) => setBulkReplaceExisting(e.target.checked)}
                />
                Replace existing matching questions (uncheck to skip duplicates instead)
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBulkModal(false)}
                  className="px-4 py-2 rounded-xl border border-[#36271C] font-semibold text-[#AB9884]"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={bulkLoading}
                  className="px-4 py-2 rounded-xl gradient-btn-brand font-extrabold disabled:opacity-60"
                >
                  {bulkLoading ? "Importing..." : "Run Bulk Import"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
