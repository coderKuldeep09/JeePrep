"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useNavigationHandoff } from "./NavigationHandoff";
import {
  HoldConfirmButton,
  OriginSelect,
  SearchExpandInput,
  TabPillGlide,
  ToggleSquash,
  VelocitySlider,
} from "./MotionPrimitives";
import type { Difficulty, PyqPaper, QuestionType, SessionMode, Subject } from "@/types";
import { getUnitsForSubjects, type SyllabusUnit } from "@/lib/syllabus";
import { BASELINE_PLATFORM_STATS, type PlatformStats } from "@/lib/platform-stats-shared";

interface MetaResponse {
  totalQuestions: number;
  year2026Count?: number;
  year2025Count?: number;
  byYear?: Array<{ year: number; count: number }>;
  matchingCount: number;
  unseenMatchingCount?: number;
  chaptersBySubject: Record<Subject, string[]>;
  bySubject: Record<Subject, number>;
  byDifficulty: Record<Difficulty, number>;
  byType: Record<QuestionType, number>;
}

interface SessionBuilderProps {
  mode: SessionMode;
  initialStats?: PlatformStats;
}

const ALL_SUBJECTS: Subject[] = ["Physics", "Chemistry", "Mathematics"];
const ALL_DIFFICULTIES: Difficulty[] = ["Easy", "Medium", "Hard"];
const ALL_TYPES: QuestionType[] = ["MCQ", "NUMERICAL"];

export function SessionBuilder({
  mode,
  initialStats = BASELINE_PLATFORM_STATS,
}: SessionBuilderProps) {
  const router = useRouter();
  const { navigate, beginManualHandoff, endManualHandoff } = useNavigationHandoff();
  const isMock = mode === "MOCK";

  const [title, setTitle] = useState("");
  const [subjects, setSubjects] = useState<Subject[]>(["Physics", "Chemistry", "Mathematics"]);
  const [difficulties, setDifficulties] = useState<Difficulty[]>(["Easy", "Medium", "Hard"]);
  const [chapters, setChapters] = useState<string[]>([]);
  const [chapterSearch, setChapterSearch] = useState("");
  const [questionTypes, setQuestionTypes] = useState<QuestionType[]>(["MCQ"]);
  const [numQuestions, setNumQuestions] = useState<number>(isMock ? 30 : 15);
  const [numQuestionsInput, setNumQuestionsInput] = useState<string>(String(isMock ? 30 : 15));
  const [timeLimitMinutes, setTimeLimitMinutes] = useState<number>(isMock ? 60 : 0);
  const [timeLimitInput, setTimeLimitInput] = useState<string>(String(isMock ? 60 : 0));
  const [positiveMarks, setPositiveMarks] = useState<number>(4);
  const [positiveMarksInput, setPositiveMarksInput] = useState<string>("4");
  const [negativeMarks, setNegativeMarks] = useState<number>(isMock ? 1 : 0);
  const [negativeMarksInput, setNegativeMarksInput] = useState<string>(String(isMock ? 1 : 0));

  useEffect(() => {
    setNumQuestionsInput(String(numQuestions));
  }, [numQuestions]);

  useEffect(() => {
    setTimeLimitInput(String(timeLimitMinutes));
  }, [timeLimitMinutes]);

  useEffect(() => {
    setPositiveMarksInput(String(positiveMarks));
  }, [positiveMarks]);

  useEffect(() => {
    setNegativeMarksInput(String(negativeMarks));
  }, [negativeMarks]);
  const [onlyBookmarked, setOnlyBookmarked] = useState(false);
  const [onlyUnattempted, setOnlyUnattempted] = useState(false);
  const [autoGenerateFresh, setAutoGenerateFresh] = useState(true);
  const [yearFilter, setYearFilter] = useState<string>("All");

  // Official 173-Shift PYQ Paper CBT Mock launcher (for Mock Test page)
  const [pyqPapers, setPyqPapers] = useState<PyqPaper[]>([]);
  const [pyqYears, setPyqYears] = useState<Array<{ year: number; count: number }>>([]);
  const [pyqYearFilter, setPyqYearFilter] = useState("All");
  const [pyqSearch, setPyqSearch] = useState("");
  const [visibleShiftCount, setVisibleShiftCount] = useState(24);

  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    router.prefetch("/session/0");
  }, [router]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams();
      if (subjects.length > 0) params.set("subjects", subjects.join(","));
      if (difficulties.length > 0) params.set("difficulties", difficulties.join(","));
      if (chapters.length > 0) params.set("chapters", chapters.join(","));
      if (questionTypes.length > 0) params.set("types", questionTypes.join(","));
      if (yearFilter !== "All") params.set("year", yearFilter);

      fetch(`/api/questions/meta?${params.toString()}`, { signal: controller.signal })
        .then((r) => r.json())
        .then((data: MetaResponse) => setMeta(data))
        .catch(() => {});
    }, 90);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [subjects, difficulties, chapters, questionTypes, yearFilter]);

  useEffect(() => {
    if (!isMock) return;
    const params = new URLSearchParams({
      year: pyqYearFilter,
      search: pyqSearch,
    });
    fetch(`/api/pyq-papers?${params.toString()}`)
      .then((r) => r.json())
      .then((data) => {
        setPyqPapers(data.papers ?? []);
        setVisibleShiftCount(24);
        if (Array.isArray(data.years) && data.years.length > 0) {
          setPyqYears(data.years);
        }
      })
      .catch(() => {});
  }, [isMock, pyqYearFilter, pyqSearch]);

  const activeUnits = useMemo(() => getUnitsForSubjects(subjects), [subjects]);

  // Include any user-added custom chapters that may not be in the static syllabus list
  const unitsWithExtraChapters = useMemo(() => {
    const knownChapters = new Set(activeUnits.flatMap((u) => u.chapters));
    const extras: SyllabusUnit[] = [];
    for (const s of subjects) {
      const dbChaps = meta?.chaptersBySubject[s] ?? [];
      const extraChaps = dbChaps.filter((c) => !knownChapters.has(c));
      if (extraChaps.length > 0) {
        extras.push({
          id: `${s.toLowerCase()}-custom`,
          name: "Other / Custom Topics",
          subject: s,
          chapters: extraChaps,
        });
      }
    }
    return [...activeUnits, ...extras];
  }, [activeUnits, meta, subjects]);

  function toggleItem<T>(list: T[], item: T, setter: (next: T[]) => void, minOne = true) {
    if (list.includes(item)) {
      if (minOne && list.length === 1) return;
      setter(list.filter((x) => x !== item));
    } else {
      setter([...list, item]);
    }
  }

  function toggleUnit(unit: SyllabusUnit) {
    const unitChaps = unit.chapters;
    const allSelected = unitChaps.every((c) => chapters.includes(c));
    if (allSelected) {
      setChapters((prev) => prev.filter((c) => !unitChaps.includes(c)));
    } else {
      setChapters((prev) => Array.from(new Set([...prev, ...unitChaps])));
    }
  }

  function applyPreset(preset: {
    label: string;
    subjects: Subject[];
    difficulties: Difficulty[];
    types: QuestionType[];
    num: number;
    time: number;
    neg: number;
    chapters?: string[];
    bookmarked?: boolean;
    yearPool?: "All" | "2026" | "2025" | "PRE_2025";
  }) {
    setTitle(preset.label);
    setSubjects(preset.subjects);
    setDifficulties(preset.difficulties);
    setChapters(preset.chapters ?? []);
    setQuestionTypes(preset.types);
    setNumQuestions(preset.num);
    setTimeLimitMinutes(preset.time);
    setPositiveMarks(4);
    setNegativeMarks(preset.neg);
    setOnlyBookmarked(Boolean(preset.bookmarked));
    if (preset.yearPool) setYearFilter(preset.yearPool);
    else setYearFilter("All");
  }

  async function handleStart() {
    setError(null);
    setStarting(true);
    const t0 = performance.now();
    beginManualHandoff({
      scope: "fullscreen",
      minDurationMs: 1000,
      label: `Preparing ${isMock ? "NTA CBT Mock Test" : "Practice Studio"} (${numQuestions}Q)...`,
    });
    try {
      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          title: title.trim() || undefined,
          subjects: activeSubjects,
          difficulties,
          chapters,
          questionTypes,
          numQuestions,
          timeLimitMinutes,
          positiveMarks,
          negativeMarks,
          onlyBookmarked,
          onlyUnattempted,
          autoGenerateFresh,
          yearFilter,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to create session");
        setStarting(false);
        endManualHandoff();
        return;
      }
      if (data.preload) {
        try {
          sessionStorage.setItem(
            `jee_preload_session_${data.sessionId}`,
            JSON.stringify(data.preload)
          );
        } catch {
          // ignore storage quota failures
        }
      }
      const remaining = Math.max(250, 1000 - (performance.now() - t0));
      navigate(`/session/${data.sessionId}`, {
        scope: "fullscreen",
        minDurationMs: Math.round(remaining),
        label: `Preparing ${isMock ? "NTA CBT Mock Test" : "Practice Studio"} (${numQuestions}Q)...`,
      });
    } catch {
      setError("Network error while starting session.");
      setStarting(false);
      endManualHandoff();
    }
  }

  const matchingCount = meta?.matchingCount ?? 0;
  const searchTerm = chapterSearch.trim().toLowerCase();

  const activeSubjects = useMemo(() => {
    if (chapters.length === 0) return subjects;
    const matched = subjects.filter((s) =>
      unitsWithExtraChapters.some(
        (u) => u.subject === s && u.chapters.some((c) => chapters.includes(c))
      )
    );
    return matched.length > 0 ? matched : subjects;
  }, [chapters, subjects, unitsWithExtraChapters]);

  return (
    <div className="space-y-8 animate-reveal w-full min-w-0">
      {/* Spacious Header Banner */}
      <div className="gradient-frame-brand p-[2px] rounded-[30px] shadow-[0_22px_60px_-18px_rgba(229,169,60,0.22)]">
        <div className="soft-blush-card rounded-[28px] px-6 py-7 sm:px-9 sm:py-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F6EFE6]">
                <span className="gradient-text-brand">
                  {isMock ? "Custom Mock Test" : "Custom Practice"}
                </span>{" "}
                {isMock ? "Builder (NTA CBT)" : "Studio"}
              </h1>
              <p className="text-[#B8A592] text-sm mt-1.5 max-w-2xl leading-relaxed">
                {isMock
                  ? "Pick subjects, main units (e.g. Organic Chemistry, Mechanics, Trigonometry), chapters, difficulty, and timer for zero-repeat NTA mock tests."
                  : "Customize subjects, units, chapters, difficulty, and optional timer with instant KaTeX solutions."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                href="/archive"
                className="px-4 py-3 rounded-2xl bg-[#211811] border border-[#3E2D20] hover:border-[#E5A93C]/60 text-[#F6EFE6] text-xs font-bold shadow-sm transition-all"
              >
                All {pyqYears.reduce((sum, y) => sum + y.count, 0) || initialStats.totalPapers} Shift PDFs (2002–2026) CBT &rarr;
              </Link>
              <div className="bg-[#18120D] border border-[#E5A93C]/35 rounded-2xl px-6 py-3 text-center shadow-sm">
                <div className="text-2xl font-extrabold gradient-text-brand">{matchingCount}</div>
                <div className="text-[11px] uppercase tracking-wider text-[#AB9884] font-semibold mt-0.5">
                  Bank ({meta?.unseenMatchingCount ?? matchingCount} Unseen)
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Presets */}
      <div className="espresso-card rounded-3xl p-6 sm:p-7">
        <div className="text-xs font-bold uppercase tracking-wider text-[#E5A93C] mb-4">
          Quick Presets
        </div>
        <div
          className={`grid grid-cols-1 sm:grid-cols-2 ${
            isMock ? "lg:grid-cols-5" : "lg:grid-cols-5"
          } gap-4`}
        >
          {isMock ? (
            <>
              <button
                type="button"
                onClick={() =>
                  applyPreset({
                    label: "Full JEE Main Mock (75Q)",
                    subjects: ["Physics", "Chemistry", "Mathematics"],
                    difficulties: ["Easy", "Medium", "Hard"],
                    types: ["MCQ", "NUMERICAL"],
                    num: 75,
                    time: 180,
                    neg: 1,
                  })
                }
                className="text-left p-4 rounded-2xl border border-[#36271C] bg-[#19120D] hover:border-[#E5A93C] hover:bg-[#241B14] transition-all duration-200 hover:-translate-y-0.5"
              >
                <div className="font-bold text-sm text-[#F6EFE6]">Full JEE Main (75Q)</div>
                <div className="text-xs text-[#AB9884] mt-1">PCM · 180 min · +4/-1</div>
              </button>
              <button
                type="button"
                onClick={() =>
                  applyPreset({
                    label: "2026 Real Shift PYQ Mock (75Q)",
                    subjects: ["Physics", "Chemistry", "Mathematics"],
                    difficulties: ["Easy", "Medium", "Hard"],
                    types: ["MCQ", "NUMERICAL"],
                    num: 75,
                    time: 180,
                    neg: 1,
                    yearPool: "2026",
                  })
                }
                className="text-left p-4 rounded-2xl border border-[#38C993]/40 bg-[#142019] hover:border-[#38C993] transition-all duration-200 hover:-translate-y-0.5"
              >
                <div className="font-bold text-sm text-[#F6EFE6]">2026 Real PYQs (75Q)</div>
                <div className="text-xs text-[#38C993] mt-1">Jan &amp; Apr 2026 · 180 min · +4/-1</div>
              </button>
              <button
                type="button"
                onClick={() =>
                  applyPreset({
                    label: "Mini PCM Mock (30Q)",
                    subjects: ["Physics", "Chemistry", "Mathematics"],
                    difficulties: ["Easy", "Medium", "Hard"],
                    types: ["MCQ", "NUMERICAL"],
                    num: 30,
                    time: 60,
                    neg: 1,
                  })
                }
                className="text-left p-4 rounded-2xl border border-[#36271C] bg-[#19120D] hover:border-[#E5A93C] hover:bg-[#241B14] transition-all duration-200 hover:-translate-y-0.5"
              >
                <div className="font-bold text-sm text-[#F6EFE6]">Mini PCM Mock (30Q)</div>
                <div className="text-xs text-[#AB9884] mt-1">PCM · 60 min · +4/-1</div>
              </button>
              <button
                type="button"
                onClick={() =>
                  applyPreset({
                    label: "Organic Chemistry Mock (20Q)",
                    subjects: ["Chemistry"],
                    chapters: [
                      "General Organic Chemistry (GOC)",
                      "Hydrocarbons & Haloalkanes",
                      "Alcohols, Phenols and Ethers",
                      "Aldehydes, Ketones and Carboxylic Acids",
                      "Amines & Diazonium Salts",
                      "Biomolecules",
                    ],
                    difficulties: ["Easy", "Medium", "Hard"],
                    types: ["MCQ", "NUMERICAL"],
                    num: 20,
                    time: 35,
                    neg: 1,
                  })
                }
                className="text-left p-4 rounded-2xl border border-[#36271C] bg-[#19120D] hover:border-[#E5A93C] hover:bg-[#241B14] transition-all duration-200 hover:-translate-y-0.5"
              >
                <div className="font-bold text-sm text-[#F6EFE6]">Organic Chem Mock (20Q)</div>
                <div className="text-xs text-[#AB9884] mt-1">Organic Unit · 35 min</div>
              </button>
              <button
                type="button"
                onClick={() =>
                  applyPreset({
                    label: "Calculus & Trig Mock (25Q)",
                    subjects: ["Mathematics"],
                    chapters: [
                      "Trigonometry",
                      "Limits, Continuity and Differentiability",
                      "Application of Derivatives",
                      "Indefinite & Definite Integration",
                      "Differential Equations",
                    ],
                    difficulties: ["Medium", "Hard"],
                    types: ["MCQ", "NUMERICAL"],
                    num: 25,
                    time: 50,
                    neg: 1,
                  })
                }
                className="text-left p-4 rounded-2xl border border-[#36271C] bg-[#19120D] hover:border-[#E5A93C] hover:bg-[#241B14] transition-all duration-200 hover:-translate-y-0.5"
              >
                <div className="font-bold text-sm text-[#F6EFE6]">Calculus + Trig (25Q)</div>
                <div className="text-xs text-[#AB9884] mt-1">Math Units · 50 min</div>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() =>
                  applyPreset({
                    label: "2026 PYQ Practice (30Q)",
                    subjects: ["Physics", "Chemistry", "Mathematics"],
                    difficulties: ["Easy", "Medium", "Hard"],
                    types: ["MCQ", "NUMERICAL"],
                    num: 30,
                    time: 0,
                    neg: 0,
                    yearPool: "2026",
                  })
                }
                className="text-left p-4 rounded-2xl border border-[#38C993]/40 bg-[#142019] hover:border-[#38C993] transition-all duration-200 hover:-translate-y-0.5"
              >
                <div className="font-bold text-sm text-[#F6EFE6]">2026 Real PYQs (30Q)</div>
                <div className="text-xs text-[#38C993] mt-1">Jan &amp; Apr 2026 · Untimed</div>
              </button>
              <button
                type="button"
                onClick={() =>
                  applyPreset({
                    label: "Daily Mixed Practice (15Q)",
                    subjects: ["Physics", "Chemistry", "Mathematics"],
                    difficulties: ["Easy", "Medium", "Hard"],
                    types: ["MCQ", "NUMERICAL"],
                    num: 15,
                    time: 0,
                    neg: 0,
                  })
                }
                className="text-left p-4 rounded-2xl border border-[#36271C] bg-[#19120D] hover:border-[#E5A93C] hover:bg-[#241B14] transition-all duration-200 hover:-translate-y-0.5"
              >
                <div className="font-bold text-sm text-[#F6EFE6]">Daily Mixed (15Q)</div>
                <div className="text-xs text-[#AB9884] mt-1">PCM · Untimed · Solutions on</div>
              </button>
              <button
                type="button"
                onClick={() =>
                  applyPreset({
                    label: "Mechanics Drill (15Q)",
                    subjects: ["Physics"],
                    chapters: [
                      "Units and Dimensions",
                      "Kinematics",
                      "Laws of Motion",
                      "Work, Energy and Power",
                      "Rotational Motion",
                      "Gravitation",
                      "Properties of Matter & Fluids",
                    ],
                    difficulties: ["Easy", "Medium", "Hard"],
                    types: ["MCQ", "NUMERICAL"],
                    num: 15,
                    time: 30,
                    neg: 1,
                  })
                }
                className="text-left p-4 rounded-2xl border border-[#36271C] bg-[#19120D] hover:border-[#E5A93C] hover:bg-[#241B14] transition-all duration-200 hover:-translate-y-0.5"
              >
                <div className="font-bold text-sm text-[#F6EFE6]">Mechanics Unit (15Q)</div>
                <div className="text-xs text-[#AB9884] mt-1">Physics · 30 min</div>
              </button>
              <button
                type="button"
                onClick={() =>
                  applyPreset({
                    label: "Numerical Value Practice",
                    subjects: ["Physics", "Chemistry", "Mathematics"],
                    difficulties: ["Easy", "Medium", "Hard"],
                    types: ["NUMERICAL"],
                    num: 15,
                    time: 0,
                    neg: 0,
                  })
                }
                className="text-left p-4 rounded-2xl border border-[#36271C] bg-[#19120D] hover:border-[#E5A93C] hover:bg-[#241B14] transition-all duration-200 hover:-translate-y-0.5"
              >
                <div className="font-bold text-sm text-[#F6EFE6]">Numerical Only (15Q)</div>
                <div className="text-xs text-[#AB9884] mt-1">Integer/Decimal · Untimed</div>
              </button>
              <button
                type="button"
                onClick={() =>
                  applyPreset({
                    label: "Bookmarked Revision",
                    subjects: ["Physics", "Chemistry", "Mathematics"],
                    difficulties: ["Easy", "Medium", "Hard"],
                    types: ["MCQ", "NUMERICAL"],
                    num: 20,
                    time: 0,
                    neg: 0,
                    bookmarked: true,
                  })
                }
                className="text-left p-4 rounded-2xl border border-[#36271C] bg-[#19120D] hover:border-[#E5A93C] hover:bg-[#241B14] transition-all duration-200 hover:-translate-y-0.5"
              >
                <div className="font-bold text-sm text-[#F6EFE6]">Bookmarked Revision</div>
                <div className="text-xs text-[#AB9884] mt-1">Review saved questions</div>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main Customizer Form with Generous Spacing */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
        <div className="lg:col-span-8 space-y-7 espresso-card rounded-3xl p-5 sm:p-8 min-w-0">
          <div className="text-base font-bold text-[#F6EFE6]">
            Customize Syllabus, Difficulty & Chapters
          </div>

          {/* Title */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#AB9884] mb-2">
              Session Name (Optional)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                isMock
                  ? "e.g. Organic + Calculus Mock Test #1"
                  : "e.g. Electrostatics & Trigonometry Practice"
              }
              className="w-full px-4 py-3 rounded-2xl bg-[#140E0A] border border-[#36271C] text-[#F6EFE6] placeholder:text-[#7D6C5A] text-sm focus:outline-none focus:ring-2 focus:ring-[#E5A93C]/40 focus:border-[#E5A93C]"
            />
          </div>

          {/* Step 1: Subjects */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#AB9884] mb-2.5">
              1. Select Subjects
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {ALL_SUBJECTS.map((s) => {
                const selected = subjects.includes(s);
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      toggleItem(subjects, s, (next) => {
                        setSubjects(next);
                        const valid = new Set(
                          next.flatMap((sub) => meta?.chaptersBySubject[sub] ?? [])
                        );
                        setChapters((prev) => prev.filter((c) => valid.has(c)));
                      });
                    }}
                    className={`px-4 py-3.5 rounded-2xl border text-sm font-bold flex items-center justify-between transition-all duration-200 ${
                      selected
                        ? "border-[#E5A93C] bg-[#E5A93C] text-[#140D07] shadow-[0_10px_22px_-8px_rgba(229,169,60,0.45)] scale-[1.01]"
                        : "border-[#36271C] bg-[#16100B] text-[#B8A592] hover:border-[#E5A93C]/40 hover:text-[#F6EFE6]"
                    }`}
                  >
                    <span>{s}</span>
                    <span className={`text-xs ${selected ? "text-[#140D07]/75" : "text-[#8E7C69]"}`}>
                      {meta?.bySubject[s] ?? 0} Q
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Main Sub-Units */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-[#AB9884]">
                2. Select Main Units (1-Click Branch Filter)
              </label>
              {chapters.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setChapters([])}
                  className="text-xs font-semibold text-[#F4BE52] hover:underline"
                >
                  Clear Unit Filter (Use All Chapters)
                </button>
              ) : (
                <span className="text-xs text-[#8E7C69]">
                  All units included · Click any unit to focus
                </span>
              )}
            </div>

            <div className="space-y-4">
              {subjects.map((subj) => {
                const subjUnits = unitsWithExtraChapters.filter((u) => u.subject === subj);
                return (
                  <div
                    key={subj}
                    className="rounded-2xl bg-[#150F0B] border border-[#36271C] p-4 space-y-2.5"
                  >
                    <div className="text-xs font-bold text-[#F4BE52]">{subj} Units</div>
                    <div className="flex flex-wrap gap-2.5">
                      {subjUnits.map((unit) => {
                        const selectedCount = unit.chapters.filter((c) =>
                          chapters.includes(c)
                        ).length;
                        const allSelected =
                          unit.chapters.length > 0 && selectedCount === unit.chapters.length;
                        const partial = selectedCount > 0 && !allSelected;

                        return (
                          <button
                            key={unit.id}
                            type="button"
                            onClick={() => toggleUnit(unit)}
                            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all duration-200 flex items-center gap-2 ${
                              allSelected
                                ? "bg-[#E5A93C] text-[#140D07] border-[#E5A93C] shadow-sm font-bold"
                                : partial
                                ? "bg-[#2C2014] text-[#F4BE52] border-[#E5A93C]/50"
                                : "bg-[#1C1510] text-[#B8A592] border-[#36271C] hover:border-[#E5A93C]/40 hover:text-[#F6EFE6]"
                            }`}
                          >
                            <span>{unit.name}</span>
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded-md ${
                                allSelected
                                  ? "bg-[#140D07]/20 text-[#140D07]"
                                  : "bg-[#120D09] text-[#AB9884]"
                              }`}
                            >
                              {partial
                                ? `${selectedCount}/${unit.chapters.length}`
                                : `${unit.chapters.length} ch`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Step 3: Scrollable Specific Chapters / Topics */}
          <div className="space-y-3">
            <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-[#AB9884] min-w-0 flex-1">
                3. Specific Chapters / Topics (Scrollable){" "}
                <span className="text-[#F4BE52] normal-case ml-1">
                  {chapters.length === 0
                    ? "· All Chapters Active"
                    : `· ${chapters.length} Selected`}
                </span>
              </label>

              <SearchExpandInput
                value={chapterSearch}
                onChange={setChapterSearch}
                placeholder="Filter chapter or unit..."
                collapsedLabel="Search Topics"
                expandedWidthClass="w-56 max-w-full"
                className="shrink-0"
              />
            </div>

            <div className="h-64 overflow-y-auto rounded-2xl border border-[#36271C] bg-[#140E0A] p-4 space-y-5">
              {unitsWithExtraChapters.map((unit) => {
                const visibleChaps = unit.chapters.filter(
                  (c) =>
                    !searchTerm ||
                    c.toLowerCase().includes(searchTerm) ||
                    unit.name.toLowerCase().includes(searchTerm) ||
                    unit.subject.toLowerCase().includes(searchTerm)
                );
                if (visibleChaps.length === 0) return null;

                return (
                  <div key={unit.id} className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#AB9884] px-1">
                      <span>
                        {unit.subject} · {unit.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleUnit(unit)}
                        className="text-[#F4BE52] hover:underline normal-case font-semibold"
                      >
                        {unit.chapters.every((c) => chapters.includes(c))
                          ? "Deselect unit"
                          : "Select unit"}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {visibleChaps.map((chap) => {
                        const selected = chapters.includes(chap);
                        return (
                          <button
                            key={`${unit.subject}-${chap}`}
                            type="button"
                            onClick={() => toggleItem(chapters, chap, setChapters, false)}
                            className={`px-3.5 py-2.5 rounded-xl text-left text-xs font-medium border flex items-center justify-between gap-2 transition-all ${
                              selected
                                ? "bg-[#2A2016] text-[#F6EFE6] border-[#E5A93C] font-semibold"
                                : "bg-[#1A130D] text-[#B8A592] border-[#36271C] hover:border-[#E5A93C]/40"
                            }`}
                          >
                            <span className="truncate">{chap}</span>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                                selected
                                  ? "bg-[#E5A93C] text-[#140D07]"
                                  : "bg-[#120D09] text-[#AB9884]"
                              }`}
                            >
                              {selected ? "ON" : "+"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Step 4: Difficulty & Format */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#AB9884] mb-2.5">
                4. Difficulty Level
              </label>
              <div className="flex flex-wrap gap-2.5">
                {ALL_DIFFICULTIES.map((d) => {
                  const active = difficulties.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => toggleItem(difficulties, d, setDifficulties)}
                      className={`px-4 py-2.5 rounded-xl border text-xs font-semibold transition-all ${
                        active
                          ? "border-[#E5A93C] bg-[#E5A93C] text-[#140D07] font-bold"
                          : "border-[#36271C] bg-[#16100B] text-[#B8A592] hover:border-[#E5A93C]/40"
                      }`}
                    >
                      {d} ({meta?.byDifficulty[d] ?? 0})
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#AB9884] mb-2.5">
                5. Question Format
              </label>
              <div className="flex flex-wrap gap-2.5">
                {ALL_TYPES.map((t) => {
                  const active = questionTypes.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleItem(questionTypes, t, setQuestionTypes)}
                      className={`px-4 py-2.5 rounded-xl border text-xs font-semibold transition-all ${
                        active
                          ? "border-[#E5A93C] bg-[#E5A93C] text-[#140D07] font-bold"
                          : "border-[#36271C] bg-[#16100B] text-[#B8A592] hover:border-[#E5A93C]/40"
                      }`}
                    >
                      {t === "MCQ" ? "MCQ" : "Numerical"} ({meta?.byType[t] ?? 0})
                    </button>
                  );
                })}
              </div>
              {!questionTypes.includes("NUMERICAL") && (
                <p className="text-[11px] text-[#AB9884] mt-1.5">
                  Numerical is OFF by default (+{meta?.byType.NUMERICAL ?? 0} more Qs when ON ·
                  Full DB: {(meta?.totalQuestions ?? initialStats.totalQuestions).toLocaleString()} Qs)
                </p>
              )}
            </div>
          </div>

          {/* Year Pool Filter */}
          <div className="pt-2 border-t border-[#36271C]">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#AB9884] mb-2.5">
              6. Question Bank Year Pool (2002–2026)
            </label>
            <div className="flex flex-wrap items-center gap-2.5">
              {[
                {
                  id: "All",
                  label: `All DB PYQs (${(meta?.totalQuestions ?? initialStats.totalQuestions).toLocaleString()})`,
                },
                { id: "2026", label: `2026 PYQs (${meta?.year2026Count ?? 1366})` },
                { id: "2025", label: `2025 PYQs (${meta?.year2025Count ?? 554})` },
                { id: "PRE_2025", label: "2002–2024 PYQs" },
              ].map((opt) => {
                const active = yearFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setYearFilter(opt.id)}
                    className={`px-4 py-2 rounded-xl border text-xs font-semibold transition-all ${
                      active
                        ? "border-[#E5A93C] bg-[#E5A93C] text-[#140D07] font-bold"
                        : "border-[#36271C] bg-[#16100B] text-[#B8A592] hover:border-[#E5A93C]/40"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
              <OriginSelect
                value={yearFilter}
                onChange={setYearFilter}
                title="Pick a specific exam year"
                className="w-44"
                options={[
                  { value: "All", label: "Specific Year..." },
                  ...(meta?.byYear ?? []).map((y) => ({
                    value: String(y.year),
                    label: `Year ${y.year} (${y.count} Qs)`,
                  })),
                ]}
              />
            </div>
          </div>

          {/* Smart Options with Squash Toggles */}
          <div className="flex flex-wrap gap-3 pt-2 border-t border-[#36271C]">
            <ToggleSquash
              checked={onlyBookmarked}
              onChange={setOnlyBookmarked}
              label="Only Bookmarked"
            />
            <ToggleSquash
              checked={onlyUnattempted}
              onChange={setOnlyUnattempted}
              label="Only Unattempted"
            />
            <ToggleSquash
              checked={autoGenerateFresh}
              onChange={setAutoGenerateFresh}
              label="Fresh variations"
              accentLabel="Zero Repeat"
            />
          </div>
        </div>

        {/* Right Summary & Animated Velocity Slider Card */}
        <div className="lg:col-span-4 espresso-card rounded-3xl p-5 sm:p-8 flex flex-col justify-between space-y-6 h-fit lg:sticky lg:top-24 min-w-0">
          <div className="space-y-6">
            <h2 className="text-base font-bold text-[#F6EFE6]">Count, Timer & Marking</h2>

            <div>
              <div className="flex justify-between text-xs font-semibold text-[#B8A592] mb-1">
                <span>Number of Questions</span>
                <span className="text-[#F4BE52] font-bold">
                  {(autoGenerateFresh && !onlyBookmarked
                    ? Math.min(120, Math.max(1, numQuestions))
                    : Math.min(numQuestions, Math.min(120, Math.max(1, matchingCount || 90))))}{" "}
                  Q
                </span>
              </div>
              <VelocitySlider
                min={1}
                max={
                  autoGenerateFresh && !onlyBookmarked
                    ? 120
                    : Math.min(120, Math.max(1, matchingCount || 90))
                }
                value={
                  autoGenerateFresh && !onlyBookmarked
                    ? Math.min(120, Math.max(1, numQuestions))
                    : Math.min(numQuestions, Math.min(120, Math.max(1, matchingCount || 90)))
                }
                onChange={(v) => setNumQuestions(v)}
                unitLabel="Q"
              />
              <div className="flex justify-between items-center mt-2 gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  value={numQuestionsInput}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/[^0-9]/g, "");
                    setNumQuestionsInput(raw);
                    if (raw !== "") {
                      const parsed = Math.min(120, Math.max(1, Number(raw)));
                      setNumQuestions(parsed);
                    }
                  }}
                  onBlur={() => {
                    const parsed =
                      numQuestionsInput === ""
                        ? numQuestions
                        : Math.min(120, Math.max(1, Number(numQuestionsInput) || 1));
                    setNumQuestions(parsed);
                    setNumQuestionsInput(String(parsed));
                  }}
                  className="w-24 px-3 py-2 rounded-xl bg-[#140E0A] border border-[#36271C] text-[#F6EFE6] text-sm font-bold"
                />
                <span className="text-xs text-[#AB9884]">
                  {autoGenerateFresh
                    ? `Fresh variations on (${matchingCount} in bank)`
                    : `Max available: ${matchingCount}`}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#B8A592] mb-2">
                Time Limit (Minutes) {mode === "PRACTICE" && "· 0 = Untimed"}
              </label>
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 min-w-0 max-w-full">
                <input
                  type="text"
                  inputMode="numeric"
                  value={timeLimitInput}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/[^0-9]/g, "");
                    setTimeLimitInput(raw);
                    if (raw !== "") {
                      setTimeLimitMinutes(Math.min(360, Math.max(0, Number(raw))));
                    }
                  }}
                  onBlur={() => {
                    const minVal = isMock ? 1 : 0;
                    const parsed =
                      timeLimitInput === ""
                        ? timeLimitMinutes
                        : Math.min(360, Math.max(minVal, Number(timeLimitInput) || minVal));
                    setTimeLimitMinutes(parsed);
                    setTimeLimitInput(String(parsed));
                  }}
                  className="w-16 shrink-0 px-2.5 py-2 rounded-xl bg-[#140E0A] border border-[#36271C] text-[#F6EFE6] text-sm font-bold text-center"
                />
                <div className="min-w-0 flex-1 max-w-full">
                  <TabPillGlide
                    compact
                    activeId={String(timeLimitMinutes)}
                    onSelect={(id) => setTimeLimitMinutes(Number(id))}
                    items={(isMock ? [10, 30, 60, 120, 180] : [0, 10, 30, 60]).map((mins) => ({
                      id: String(mins),
                      label: mins === 0 ? "Untimed" : `${mins}m`,
                    }))}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#B8A592] mb-1.5">
                  Correct (+ Marks)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={positiveMarksInput}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/[^0-9.]/g, "");
                    setPositiveMarksInput(raw);
                    const n = Number(raw);
                    if (raw !== "" && !Number.isNaN(n) && n >= 1) {
                      setPositiveMarks(Math.min(20, n));
                    }
                  }}
                  onBlur={() => {
                    const n = Number(positiveMarksInput);
                    const parsed =
                      positiveMarksInput === "" || Number.isNaN(n)
                        ? positiveMarks
                        : Math.min(20, Math.max(1, n));
                    setPositiveMarks(parsed);
                    setPositiveMarksInput(String(parsed));
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-[#140E0A] border border-[#36271C] text-[#F6EFE6] text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#B8A592] mb-1.5">
                  Wrong (- Marks)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={negativeMarksInput}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/[^0-9.]/g, "");
                    setNegativeMarksInput(raw);
                    const n = Number(raw);
                    if (raw !== "" && !Number.isNaN(n) && n >= 0) {
                      setNegativeMarks(Math.min(10, n));
                    }
                  }}
                  onBlur={() => {
                    const n = Number(negativeMarksInput);
                    const parsed =
                      negativeMarksInput === "" || Number.isNaN(n)
                        ? negativeMarks
                        : Math.min(10, Math.max(0, n));
                    setNegativeMarks(parsed);
                    setNegativeMarksInput(String(parsed));
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-[#140E0A] border border-[#36271C] text-[#F6EFE6] text-sm font-bold"
                />
              </div>
            </div>

            <div className="rounded-2xl bg-[#140E0A] border border-[#36271C] p-4 text-xs space-y-2 text-[#B8A592]">
              <div className="flex justify-between">
                <span>Mode:</span>
                <span className="font-bold text-[#F6EFE6]">
                  {isMock ? "NTA Mock Test" : "Practice Mode"}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Subjects:</span>
                <span className="font-bold text-[#F6EFE6]">{activeSubjects.join(", ")}</span>
              </div>
              <div className="flex justify-between">
                <span>Chapters Scope:</span>
                <span className="font-bold text-[#F6EFE6]">
                  {chapters.length === 0 ? "All Chapters" : `${chapters.length} Selected`}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Max Marks:</span>
                <span className="font-bold text-[#F4BE52]">
                  {(autoGenerateFresh && !onlyBookmarked
                    ? numQuestions
                    : Math.min(numQuestions, matchingCount || numQuestions)) * positiveMarks}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Solutions:</span>
                <span className="font-bold text-[#38C993]">
                  {isMock ? "After Submit" : "Instant Per Question"}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {error && (
              <div className="p-3.5 rounded-xl bg-[#2A1412] border border-[#D94E3E]/40 text-[#F7C5BE] text-xs">
                {error}
              </div>
            )}

            <HoldConfirmButton
              idleLabel={
                starting
                  ? "Creating Session..."
                  : isMock
                  ? "Hold to Launch Mock Test"
                  : "Hold to Start Practice"
              }
              holdingLabel="Keep holding..."
              releasedLabel="Hold longer to start"
              confirmedLabel="Launching..."
              holdDurationMs={650}
              variant="amber"
              disabled={starting || (matchingCount === 0 && !onlyBookmarked && !onlyUnattempted)}
              onConfirm={handleStart}
              className="w-full py-3.5 px-4 rounded-2xl text-sm font-medium"
            />
          </div>
        </div>
      </div>

      {/* ALL OFFICIAL SHIFT MOCK TESTS (2002-2026) RIGHT INSIDE MOCK TEST PAGE */}
      {isMock && (
        <div className="espresso-card rounded-3xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <div className="inline-block px-3 py-1 rounded-full bg-[#38C993]/15 border border-[#38C993]/35 text-[#38C993] text-[11px] font-bold mb-2">
                ALL {pyqYears.reduce((sum, y) => sum + y.count, 0) || initialStats.totalPapers} OFFICIAL SHIFTS (2002–2026) · ZERO AI LIMIT
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#F6EFE6]">
                Official Shift-Wise CBT Mock Tests (All Years & All Shifts)
              </h2>
              <p className="text-xs text-[#AB9884] mt-1">
                Kisi bhi saal aur kisi bhi shift ka real paper split-screen NTA OMR + Countdown Timer ke
                saath solve karein aur score seedha Reports me save karein.
              </p>
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
              <OriginSelect
                value={pyqYearFilter}
                onChange={setPyqYearFilter}
                className="flex-1 min-w-[140px] sm:w-48 transition-all duration-300"
                options={[
                  { value: "All", label: "All Years (2002–2026)" },
                  ...pyqYears.map((y) => ({
                    value: String(y.year),
                    label: `${y.year} (${y.count} shifts)`,
                  })),
                ]}
              />

              <SearchExpandInput
                value={pyqSearch}
                onChange={setPyqSearch}
                placeholder="Search Jan, April, Shift 1..."
                collapsedLabel="Search Shift"
                expandedWidthClass="w-full sm:w-56 max-w-full"
                className="max-w-full"
              />
            </div>
          </div>

          <div className="max-h-[420px] overflow-y-auto pr-1 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {(pyqSearch.trim() ? pyqPapers : pyqPapers.slice(0, visibleShiftCount)).map((p) => (
              <div
                key={p.id}
                className="rounded-2xl border border-[#36271C] bg-[#17110C] p-4 flex flex-col justify-between gap-3 hover:border-[#E5A93C]/70 transition-all duration-200 hover:-translate-y-0.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="px-2 py-0.5 rounded-md bg-[#E5A93C]/15 text-[#F4BE52] text-[11px] font-bold">
                      {p.exam_name} · {p.year}
                    </span>
                    <span className="text-[11px] text-[#AB9884] font-medium">
                      {p.session_or_mode}
                    </span>
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-[#F6EFE6] leading-snug">
                    {p.title}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    href={`/papers/${p.id}`}
                    className="flex-1 py-2 px-3 rounded-xl gradient-btn-brand text-xs font-extrabold inline-flex items-center justify-center"
                  >
                    Start CBT ({p.year >= 2025 ? "75Q" : "90Q"})
                  </Link>
                </div>
              </div>
            ))}
          </div>

          {!pyqSearch.trim() && pyqPapers.length > visibleShiftCount && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setVisibleShiftCount((c) => c + 36)}
                className="px-4 py-2 rounded-xl bg-[#211811] border border-[#3E2D20] hover:border-[#E5A93C]/60 text-xs font-bold text-[#F6EFE6]"
              >
                Load More Shifts ({visibleShiftCount} / {pyqPapers.length})
              </button>
              <button
                type="button"
                onClick={() => setVisibleShiftCount(pyqPapers.length)}
                className="px-4 py-2 rounded-xl bg-[#16100B] border border-[#36271C] hover:border-[#E5A93C]/50 text-xs font-semibold text-[#AB9884] hover:text-[#F6EFE6]"
              >
                Show All ({pyqPapers.length})
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
