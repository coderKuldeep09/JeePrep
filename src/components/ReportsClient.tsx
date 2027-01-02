"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { useNavigationHandoff } from "./NavigationHandoff";
import {
  HoldConfirmButton,
  MagneticLink,
  OriginSelect,
  PortalSkeletonLayout,
  SearchExpandInput,
  SkeletonHandoff,
  TabPillGlide,
  useTabHandoff,
} from "./MotionPrimitives";
import { PeerReportLookup } from "./PeerReportLookup";
import type { TestSession } from "@/types";
import {
  readBrowserBackup,
  restoreBackupToServer,
  syncBackupToBrowser,
  type BackupSessionRecord,
  type PersonalBackupPayload,
} from "@/lib/local-backup";

function mapBackupToTestSession(b: BackupSessionRecord, idx: number): TestSession {
  let rawChapters: unknown = [];
  try {
    rawChapters = JSON.parse(b.chapters_json || "[]");
  } catch {
    rawChapters = [];
  }
  return {
    id: Number(b.id ?? idx + 1),
    user_id: 0,
    mode: b.mode,
    title: b.title,
    subjects: JSON.parse(b.subjects_json || "[]"),
    difficulties: JSON.parse(b.difficulties_json || "[]"),
    chapters: Array.isArray(rawChapters) ? (rawChapters as string[]) : [],
    paperId:
      rawChapters && typeof rawChapters === "object" && !Array.isArray(rawChapters)
        ? Number((rawChapters as { paperId?: number }).paperId ?? 0) || null
        : null,
    question_types: JSON.parse(b.question_types_json || "[]"),
    total_questions: Number(b.total_questions),
    time_limit_sec: Number(b.time_limit_sec),
    time_taken_sec: Number(b.time_taken_sec),
    positive_marks: Number(b.positive_marks),
    negative_marks: Number(b.negative_marks),
    status: b.status,
    score: Number(b.score),
    max_score: Number(b.max_score),
    correct_count: Number(b.correct_count),
    wrong_count: Number(b.wrong_count),
    unattempted_count: Number(b.unattempted_count),
    accuracy: Number(b.accuracy),
    started_at: b.started_at,
    completed_at: b.completed_at ?? null,
  };
}

interface AnalyticsData {
  overview: {
    totalSessions: number;
    practiceSessions: number;
    mockSessions: number;
    totalQuestionsSeen: number;
    totalSolved: number;
    totalCorrect: number;
    totalWrong: number;
    totalUnattempted: number;
    overallAccuracy: number;
    avgScorePercent: number;
    totalTimeSec: number;
  };
  bySubject: Array<{
    subject: string;
    total: number;
    attempted: number;
    correct: number;
    wrong: number;
    marks: number;
    accuracy: number;
    avgTimeSec: number;
  }>;
  byDifficulty: Array<{
    difficulty: string;
    total: number;
    attempted: number;
    correct: number;
    wrong: number;
    accuracy: number;
  }>;
  chapterBreakdown: Array<{
    subject: string;
    chapter: string;
    total: number;
    attempted: number;
    correct: number;
    wrong: number;
    accuracy: number;
  }>;
  trend: Array<{
    id: number;
    title: string;
    mode: string;
    score: number;
    maxScore: number;
    scorePercent: number;
    accuracy: number;
    date: string;
  }>;
}

export function ReportsClient({ currentUserUid }: { currentUserUid?: string }) {
  const { navigate } = useNavigationHandoff();
  const [viewTab, tabHandingOff, switchViewTab] = useTabHandoff<"mine" | "peer">("mine", 1000);
  const [mode, setMode] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [subject, setSubject] = useState("All");
  const [difficulty, setDifficulty] = useState("All");
  const [days, setDays] = useState("0");
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [sessions, setSessions] = useState<TestSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const autoRestoredRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isUnfiltered =
    mode === "ALL" &&
    status === "ALL" &&
    subject === "All" &&
    difficulty === "All" &&
    !search.trim() &&
    !fromDate &&
    !toDate;

  const fetchData = useCallback(async () => {
    setLoading(true);
    const aParams = new URLSearchParams({ mode, subject, difficulty, days });
    const sParams = new URLSearchParams({ mode, status, subject, difficulty });
    if (search.trim()) sParams.set("search", search.trim());
    if (fromDate) sParams.set("from", fromDate);
    if (toDate) sParams.set("to", toDate);

    try {
      const [aRes, sRes] = await Promise.all([
        fetch(`/api/reports/analytics?${aParams.toString()}`),
        fetch(`/api/sessions?${sParams.toString()}`),
      ]);
      const aData = await aRes.json();
      const sData = await sRes.json();
      let fetchedSessions: TestSession[] = sData.sessions ?? [];

      // If ephemeral server DB started fresh but this browser has saved tests, restore them automatically
      if (fetchedSessions.length === 0 && !autoRestoredRef.current) {
        const cached = readBrowserBackup();
        if (cached && cached.sessions.length > 0) {
          autoRestoredRef.current = true;
          const restored = await restoreBackupToServer(cached);
          if (restored && restored.restoredSessions > 0) {
            const [aRes2, sRes2] = await Promise.all([
              fetch(`/api/reports/analytics?${aParams.toString()}`),
              fetch(`/api/sessions?${sParams.toString()}`),
            ]);
            setAnalytics(await aRes2.json());
            const sData2 = await sRes2.json();
            fetchedSessions = sData2.sessions ?? [];
            setBackupNotice(
              `Restored ${restored.restoredSessions} saved test record(s) from your browser backup.`
            );
          } else if (isUnfiltered) {
            fetchedSessions = cached.sessions.map(mapBackupToTestSession);
          }
        }
      }

      setAnalytics(aData);
      setSessions(fetchedSessions);
      if (isUnfiltered && fetchedSessions.length > 0) {
        void syncBackupToBrowser();
      }
    } finally {
      setLoading(false);
    }
  }, [mode, status, subject, difficulty, days, search, fromDate, toDate, isUnfiltered]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  async function handleDelete(id: number) {
    if (!confirm("Delete this session record permanently?")) return;
    const res = await fetch(`/api/sessions/${id}`, { method: "DELETE" });
    if (res.ok) {
      await fetchData();
      await syncBackupToBrowser();
    }
  }

  async function handleExportBackup() {
    const data = await syncBackupToBrowser();
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `jee-prep-my-records-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice(
      `Exported ${data.sessions.length} test session(s) cleanly to your device.`
    );
  }

  async function handleImportBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as PersonalBackupPayload;
      const result = await restoreBackupToServer(parsed);
      if (result) {
        setBackupNotice(
          `Restored ${result.restoredSessions} new session(s) (${result.skippedSessions} already present).`
        );
        await fetchData();
        await syncBackupToBrowser();
      } else {
        setBackupNotice("Could not restore backup file. Check that it is a valid JSON export.");
      }
    } catch {
      setBackupNotice("Invalid backup JSON file.");
    } finally {
      e.target.value = "";
    }
  }

  const ov = analytics?.overview;
  const trend = analytics?.trend ?? [];

  return (
    <div className="space-y-6 animate-reveal w-full min-w-0">
      {/* Header */}
      <div className="gradient-frame-brand p-[2px] rounded-[28px] shadow-[0_22px_60px_-18px_rgba(229,169,60,0.22)]">
        <div className="soft-blush-card rounded-[26px] p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#F6EFE6]">
                <span className="gradient-text-brand">Reports</span> & Performance Analytics
              </h1>
              <p className="text-[#B8A592] text-sm mt-1">
                Your private browser profile keeps your mock tests separate from other students and
                auto-syncs to browser storage. Download a backup file anytime to move devices.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportBackup}
                className="px-3.5 py-2 rounded-xl bg-[#211811] border border-[#36271C] hover:border-[#E5A93C]/60 text-xs font-bold text-[#F6EFE6] transition-colors"
              >
                Save Backup (.json)
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3.5 py-2 rounded-xl bg-[#211811] border border-[#36271C] hover:border-[#E5A93C]/60 text-xs font-bold text-[#F6EFE6] transition-colors"
              >
                Restore Backup
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportBackup}
                className="hidden"
              />
              <MagneticLink
                href="/practice"
                strength={6}
                className="px-4 py-2 rounded-xl bg-[#211811] border border-[#36271C] hover:border-[#E5A93C]/60 text-xs font-bold text-[#F6EFE6]"
              >
                + Practice
              </MagneticLink>
              <MagneticLink
                href="/mock-test"
                strength={8}
                className="gradient-btn-brand px-4 py-2 rounded-xl text-xs font-extrabold"
              >
                + Mock Test
              </MagneticLink>
            </div>
          </div>
          {backupNotice && (
            <div className="mt-4 px-4 py-2.5 rounded-xl bg-[#142019] border border-[#38C993]/40 text-xs font-semibold text-[#38C993] animate-origin-pop">
              {backupNotice}
            </div>
          )}
        </div>
      </div>

      <TabPillGlide
        items={[
          { id: "mine", label: "My Reports & Analytics" },
          { id: "peer", label: "Check Peer Reports (By Student ID)" },
        ]}
        activeId={viewTab}
        onSelect={(id) => switchViewTab(id as "mine" | "peer")}
        persistenceKey="reports-view-tabs"
      />

      {tabHandingOff && <PortalSkeletonLayout compact />}

      {!tabHandingOff && viewTab === "peer" && (
        <PeerReportLookup currentUserUid={currentUserUid} />
      )}

      {!tabHandingOff && viewTab === "mine" && (
      <>
      {/* Filters Bar */}
      <div className="espresso-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="text-xs font-bold uppercase tracking-wider text-[#E5A93C]">
            Filter Records & Analytics
          </div>
          <button
            type="button"
            onClick={() => {
              setMode("ALL");
              setStatus("ALL");
              setSubject("All");
              setDifficulty("All");
              setDays("0");
              setSearch("");
              setFromDate("");
              setToDate("");
            }}
            className="text-xs font-semibold text-[#F4BE52] hover:underline"
          >
            Reset Filters
          </button>
        </div>

        <div className="flex flex-wrap lg:flex-nowrap items-end gap-3">
          <div className="flex-1 min-w-[115px] transition-all duration-300">
            <label className="block text-[11px] font-semibold text-[#AB9884] mb-1">Mode</label>
            <OriginSelect
              value={mode}
              onChange={setMode}
              options={[
                { value: "ALL", label: "All (Practice + Mock)" },
                { value: "PRACTICE", label: "Practice Only" },
                { value: "MOCK", label: "Mock Tests Only" },
              ]}
            />
          </div>

          <div className="flex-1 min-w-[110px] transition-all duration-300">
            <label className="block text-[11px] font-semibold text-[#AB9884] mb-1">Subject</label>
            <OriginSelect
              value={subject}
              onChange={setSubject}
              options={[
                { value: "All", label: "All Subjects" },
                { value: "Physics", label: "Physics" },
                { value: "Chemistry", label: "Chemistry" },
                { value: "Mathematics", label: "Mathematics" },
              ]}
            />
          </div>

          <div className="flex-1 min-w-[110px] transition-all duration-300">
            <label className="block text-[11px] font-semibold text-[#AB9884] mb-1">
              Difficulty
            </label>
            <OriginSelect
              value={difficulty}
              onChange={setDifficulty}
              options={[
                { value: "All", label: "All Difficulties" },
                { value: "Easy", label: "Easy" },
                { value: "Medium", label: "Medium" },
                { value: "Hard", label: "Hard" },
              ]}
            />
          </div>

          <div className="flex-1 min-w-[110px] transition-all duration-300">
            <label className="block text-[11px] font-semibold text-[#AB9884] mb-1">Status</label>
            <OriginSelect
              value={status}
              onChange={setStatus}
              options={[
                { value: "ALL", label: "All Statuses" },
                { value: "COMPLETED", label: "Completed" },
                { value: "IN_PROGRESS", label: "In Progress" },
              ]}
            />
          </div>

          <div className="flex-1 min-w-[105px] transition-all duration-300">
            <label className="block text-[11px] font-semibold text-[#AB9884] mb-1">Window</label>
            <OriginSelect
              value={days}
              onChange={setDays}
              menuAlign="right"
              options={[
                { value: "0", label: "All Time" },
                { value: "7", label: "Last 7 Days" },
                { value: "30", label: "Last 30 Days" },
              ]}
            />
          </div>

          <div className="w-full sm:w-auto max-w-full">
            <label className="block text-[11px] font-semibold text-[#AB9884] mb-1">Search</label>
            <SearchExpandInput
              value={search}
              onChange={setSearch}
              placeholder="Search title..."
              collapsedLabel="Search"
              expandedWidthClass="w-full sm:w-56 max-w-full"
            />
          </div>
        </div>
      </div>

      {/* KPI Overview */}
      {ov && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="espresso-card espresso-card-interactive rounded-2xl p-5">
            <div className="text-xs font-semibold text-[#AB9884] mb-1">Completed Records</div>
            <div className="text-2xl font-bold text-[#F6EFE6]">{ov.totalSessions}</div>
            <div className="text-xs text-[#8E7C69] mt-1">
              {ov.practiceSessions} Practice · {ov.mockSessions} Mock
            </div>
          </div>

          <div className="espresso-card espresso-card-interactive rounded-2xl p-5">
            <div className="text-xs font-semibold text-[#AB9884] mb-1">Overall Accuracy</div>
            <div className="text-2xl font-bold text-[#38C993]">{ov.overallAccuracy}%</div>
            <div className="text-xs text-[#8E7C69] mt-1">
              {ov.totalCorrect} right / {ov.totalWrong} wrong
            </div>
          </div>

          <div className="espresso-card espresso-card-interactive rounded-2xl p-5">
            <div className="text-xs font-semibold text-[#AB9884] mb-1">Avg Score %</div>
            <div className="text-2xl font-bold text-[#F4BE52]">{ov.avgScorePercent}%</div>
            <div className="text-xs text-[#8E7C69] mt-1">
              {ov.totalSolved} attempted of {ov.totalQuestionsSeen}
            </div>
          </div>

          <div className="espresso-card espresso-card-interactive rounded-2xl p-5">
            <div className="text-xs font-semibold text-[#AB9884] mb-1">Total Study Time</div>
            <div className="text-2xl font-bold text-[#F6EFE6]">
              {Math.round(ov.totalTimeSec / 60)}m
            </div>
            <div className="text-xs text-[#8E7C69] mt-1">
              {ov.totalSolved > 0
                ? `${Math.round(ov.totalTimeSec / ov.totalSolved)}s avg/question`
                : "No attempts yet"}
            </div>
          </div>
        </div>
      )}

      {/* Analytics Grid: Trend + Subject + Difficulty */}
      {analytics && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Trend Chart */}
          <div className="espresso-card rounded-2xl p-5 min-w-0">
            <h2 className="font-bold text-[#F6EFE6] text-sm mb-3">
              Score % Trend (Recent Sessions)
            </h2>
            {trend.length === 0 ? (
              <div className="h-44 flex items-center justify-center text-xs text-[#8E7C69]">
                Complete a test or practice to see your score trend
              </div>
            ) : (
              <div className="space-y-3">
                <div className="h-40 flex items-end gap-1.5 sm:gap-2 pt-4 pb-1 border-b border-[#36271C] overflow-x-auto no-scrollbar">
                  {trend.map((t) => {
                    const heightPct = Math.max(8, Math.min(100, Math.max(0, t.scorePercent)));
                    return (
                      <div
                        key={t.id}
                        className="flex-1 flex flex-col items-center justify-end h-full group relative"
                      >
                        <div className="text-[10px] font-bold text-[#AB9884] mb-1">
                          {Math.round(t.scorePercent)}%
                        </div>
                        <div
                          style={{ height: `${heightPct}%` }}
                          className={`w-full max-w-[32px] rounded-t-lg transition-all duration-500 ${
                            t.mode === "MOCK" ? "bg-[#E5A93C]" : "bg-[#38C993]"
                          }`}
                          title={`${t.title}: ${t.score}/${t.maxScore} (${t.accuracy}% acc)`}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center gap-4 text-[11px] text-[#AB9884]">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded bg-[#38C993] inline-block" /> Practice
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded bg-[#E5A93C] inline-block" /> Mock Test
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Subject Mastery */}
          <div className="espresso-card rounded-2xl p-5 space-y-4 min-w-0">
            <h2 className="font-bold text-[#F6EFE6] text-sm">Subject-Wise Accuracy</h2>
            <div className="space-y-3.5">
              {analytics.bySubject.map((s) => (
                <div key={s.subject} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-[#F6EFE6]">{s.subject}</span>
                    <span className="text-[#AB9884]">
                      {s.correct}/{s.attempted} ({s.accuracy}%) · {s.avgTimeSec}s/Q
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#241B14] overflow-hidden">
                    <div
                      style={{ width: `${s.accuracy}%` }}
                      className={`h-full rounded-full transition-all duration-700 ${
                        s.subject === "Physics"
                          ? "bg-[#E5A93C]"
                          : s.subject === "Chemistry"
                          ? "bg-[#38C993]"
                          : "bg-[#E47838]"
                      }`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Difficulty Breakdown */}
          <div className="espresso-card rounded-2xl p-5 space-y-4 min-w-0">
            <h2 className="font-bold text-[#F6EFE6] text-sm">Difficulty Breakdown</h2>
            <div className="space-y-3.5">
              {analytics.byDifficulty.map((d) => (
                <div key={d.difficulty} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-[#F6EFE6]">{d.difficulty}</span>
                    <span className="text-[#AB9884]">
                      {d.correct}/{d.attempted} ({d.accuracy}%)
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#241B14] overflow-hidden">
                    <div
                      style={{ width: `${d.accuracy}%` }}
                      className={`h-full rounded-full transition-all duration-700 ${
                        d.difficulty === "Easy"
                          ? "bg-[#38C993]"
                          : d.difficulty === "Medium"
                          ? "bg-[#E5A93C]"
                          : "bg-[#D94E3E]"
                      }`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Chapter-wise Performance Table */}
      {analytics && analytics.chapterBreakdown.length > 0 && (
        <div className="espresso-card rounded-2xl p-4 sm:p-5 space-y-3 min-w-0">
          <h2 className="font-bold text-[#F6EFE6] text-sm">
            Chapter-Wise Strength & Weakness Analysis
          </h2>
          <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] text-xs text-left">
            <thead>
              <tr className="border-b border-[#36271C] text-[#AB9884] uppercase">
                <th className="py-2 pr-4">Subject</th>
                <th className="py-2 pr-4">Chapter</th>
                <th className="py-2 px-3">Seen</th>
                <th className="py-2 px-3">Attempted</th>
                <th className="py-2 px-3 text-[#38C993]">Correct</th>
                <th className="py-2 px-3 text-[#D94E3E]">Wrong</th>
                <th className="py-2 pl-3">Accuracy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#36271C]/60">
              {analytics.chapterBreakdown.map((c) => (
                <tr key={`${c.subject}-${c.chapter}`} className="hover:bg-[#1E1610]/60">
                  <td className="py-2.5 pr-4 font-semibold text-[#B8A592]">{c.subject}</td>
                  <td className="py-2.5 pr-4 font-medium text-[#F6EFE6]">{c.chapter}</td>
                  <td className="py-2.5 px-3">{c.total}</td>
                  <td className="py-2.5 px-3">{c.attempted}</td>
                  <td className="py-2.5 px-3 font-semibold text-[#38C993]">{c.correct}</td>
                  <td className="py-2.5 px-3 font-semibold text-[#D94E3E]">{c.wrong}</td>
                  <td className="py-2.5 pl-3">
                    <span
                      className={`px-2 py-0.5 rounded-md font-bold ${
                        c.accuracy >= 70
                          ? "bg-[#38C993]/15 text-[#38C993]"
                          : c.accuracy >= 40
                          ? "bg-[#E5A93C]/15 text-[#F4BE52]"
                          : "bg-[#D94E3E]/15 text-[#F79A8E]"
                      }`}
                    >
                      {c.accuracy}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {/* All Recorded Sessions List */}
      <div className="espresso-card rounded-2xl p-4 sm:p-5 space-y-4 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold text-[#F6EFE6] text-sm">
            All Recorded Sessions ({sessions.length})
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-2.5 py-1 rounded-lg bg-[#140E0A] border border-[#36271C] text-[#F6EFE6]"
              title="From date"
            />
            <span className="text-[#8E7C69]">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-2.5 py-1 rounded-lg bg-[#140E0A] border border-[#36271C] text-[#F6EFE6]"
              title="To date"
            />
          </div>
        </div>

        {loading ? (
          <div className="space-y-3 py-2">
            <SkeletonHandoff lines={2} />
            <SkeletonHandoff lines={2} />
          </div>
        ) : sessions.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#AB9884]">
            No matching sessions found. Start a Practice session or Mock Test!
          </div>
        ) : (
          <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm text-left">
            <thead>
              <tr className="border-b border-[#36271C] text-xs text-[#AB9884] uppercase">
                <th className="py-2.5 pr-3">Mode</th>
                <th className="py-2.5 pr-4">Title</th>
                <th className="py-2.5 px-3">Subjects</th>
                <th className="py-2.5 px-3">Score</th>
                <th className="py-2.5 px-3">Accuracy</th>
                <th className="py-2.5 px-3">Time</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 pl-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#36271C]/60">
              {sessions.map((s) => {
                const rowHref =
                  s.status === "IN_PROGRESS" && s.paperId
                    ? `/papers/${s.paperId}?sessionId=${s.id}`
                    : `/session/${s.id}`;
                return (
                <tr
                  key={s.id}
                  onClick={() => navigate(rowHref)}
                  className="hover:bg-[#1E1610] cursor-pointer transition-colors"
                >
                  <td className="py-3 pr-3">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                        s.mode === "MOCK"
                          ? "bg-[#E5A93C]/15 text-[#F4BE52]"
                          : "bg-[#CF6D28]/20 text-[#F7A36B]"
                      }`}
                    >
                      {s.mode}
                    </span>
                  </td>
                  <td className="py-3 pr-4">
                    <div className="font-semibold text-[#F6EFE6]">{s.title}</div>
                    <div className="text-xs text-[#AB9884] mt-0.5">
                      {new Date(s.started_at.includes("T") ? s.started_at : s.started_at.replace(" ", "T") + "Z").toLocaleString()}
                      {s.status === "COMPLETED" && (
                        <span className="ml-2 font-semibold">
                          · <span className="text-[#38C993]">+{s.correct_count} Right</span>
                          {" · "}
                          <span className="text-[#D94E3E]">-{s.wrong_count} Wrong</span>
                          {" · "}
                          <span className="text-[#8E7C69]">{s.unattempted_count} Skipped</span>
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-xs text-[#B8A592]">{s.subjects.join(", ")}</td>
                  <td className="py-3 px-3 font-bold text-[#F6EFE6] whitespace-nowrap">
                    {s.status === "COMPLETED" ? `${s.score}/${s.max_score}` : "—"}
                  </td>
                  <td className="py-3 px-3 text-xs font-semibold text-[#F4BE52] whitespace-nowrap">
                    {s.status === "COMPLETED" ? `${s.accuracy}%` : "—"}
                  </td>
                  <td className="py-3 px-3 text-xs text-[#B8A592] whitespace-nowrap">
                    {Math.round(s.time_taken_sec / 60)}m {s.time_taken_sec % 60}s
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    {s.status === "COMPLETED" ? (
                      <span className="px-2 py-0.5 rounded bg-[#38C993]/15 text-xs font-semibold text-[#38C993] whitespace-nowrap">
                        Completed
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-[#E5A93C]/15 text-[#F4BE52] text-xs font-semibold whitespace-nowrap">
                        In Progress
                      </span>
                    )}
                  </td>
                  <td
                    className="py-3 pl-3 text-right whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center gap-2 whitespace-nowrap">
                      <Link
                        href={rowHref}
                        className="px-3 py-1.5 rounded-lg bg-[#241B14] border border-[#3E2D20] hover:border-[#E5A93C]/60 text-[#F6EFE6] text-xs font-semibold whitespace-nowrap inline-flex items-center"
                      >
                        {s.status === "COMPLETED" ? "Full History" : "Resume"}
                      </Link>
                      <HoldConfirmButton
                        idleLabel="Hold Delete"
                        holdingLabel="Deleting..."
                        releasedLabel="Kept Safe"
                        confirmedLabel="Deleted"
                        holdDurationMs={750}
                        variant="danger"
                        onConfirm={() => handleDelete(s.id)}
                        className="px-2.5 py-1.5 rounded-lg text-xs whitespace-nowrap shrink-0"
                      />
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        )}
      </div>
      </>
      )}
    </div>
  );
}
