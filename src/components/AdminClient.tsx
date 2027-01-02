"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  MagneticButton,
  OriginSelect,
  PortalSkeletonLayout,
  SearchExpandInput,
  TabPillGlide,
  useTabHandoff,
} from "./MotionPrimitives";
import { AdminStudentModal } from "./AdminStudentModal";
import { AdminSessionModal } from "./AdminSessionModal";
import { PasswordInput } from "./PasswordInput";
import { UserAvatar } from "./UserAvatar";
import { BASELINE_PLATFORM_STATS, type PlatformStats } from "@/lib/platform-stats-shared";
import type {
  Difficulty,
  PyqPaper,
  Question,
  QuestionType,
  StudyNote,
  Subject,
  UserRole,
} from "@/types";

const MathText = dynamic(() => import("./MathText").then((m) => m.MathText), {
  ssr: false,
  loading: () => <span className="text-xs text-[#AB9884]">Rendering LaTeX...</span>,
});

interface AdminClientProps {
  currentAdminId: number;
  currentAdminEmail: string;
  initialStats?: PlatformStats;
}

interface OverviewResponse {
  counts: {
    totalUsers: number;
    activeUsers: number;
    adminUsers: number;
    totalQuestions: number;
    totalPapers: number;
    totalNotes: number;
    totalSessions: number;
    completedSessions: number;
    deletedByStudentCount?: number;
    avgAccuracy: number;
    totalAttempts: number;
    bySubject: Record<string, number>;
    byDifficulty: Record<string, number>;
    byType: Record<string, number>;
  };
  recentSessions: Array<{
    id: number;
    mode: string;
    title: string;
    total_questions: number;
    score: number;
    max_score: number;
    correct_count?: number;
    wrong_count?: number;
    unattempted_count?: number;
    accuracy: number;
    time_taken_sec?: number;
    status: string;
    started_at: string;
    completed_at?: string | null;
    user_deleted?: boolean;
    user_deleted_at?: string | null;
    user_id: number;
    user_name: string;
    user_email: string;
  }>;
  recentLogins?: Array<{
    id: number;
    user_id: number;
    user_name: string;
    user_email: string;
    target_exam: string;
    method: string;
    logged_in_at: string;
  }>;
  auditLogs: Array<{
    id: number;
    admin_id: number | null;
    admin_email: string | null;
    action: string;
    entity_type: string;
    entity_id: string | null;
    details: string | null;
    created_at: string;
  }>;
}

interface AdminUserRow {
  id: number;
  student_uid?: string;
  name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  target_exam: string;
  avatar_url?: string | null;
  created_at: string;
  last_login_at?: string | null;
  sessionsCount: number;
  completedCount: number;
  deletedSessionsCount?: number;
  avgAccuracy: number;
  bookmarksCount: number;
  loginCount?: number;
}

interface AdminReportRow {
  id: number;
  user_id: number;
  user_name: string;
  user_email: string;
  user_target_exam: string;
  mode: string;
  title: string;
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
}

function formatAdminDateTime(iso: string | null | undefined): string {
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

function formatAdminDuration(sec: number | undefined): string {
  const s = Math.max(0, Math.round(sec ?? 0));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return rem > 0 ? `${m}m ${rem}s` : `${m}m`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

interface QuestionFormState {
  id?: number;
  subject: Subject;
  chapter: string;
  topic: string;
  difficulty: Difficulty;
  type: QuestionType;
  year: string;
  shift: string;
  question_text: string;
  optA: string;
  optB: string;
  optC: string;
  optD: string;
  correct_answer: string;
  solution_steps: string;
  formula_hint: string;
  source: string;
}

const EMPTY_Q_FORM: QuestionFormState = {
  subject: "Physics",
  chapter: "",
  topic: "",
  difficulty: "Medium",
  type: "MCQ",
  year: "2025",
  shift: "",
  question_text: "",
  optA: "",
  optB: "",
  optC: "",
  optD: "",
  correct_answer: "0",
  solution_steps: "",
  formula_hint: "",
  source: "Admin Added Question",
};

export function AdminClient({
  currentAdminId,
  currentAdminEmail,
  initialStats = BASELINE_PLATFORM_STATS,
}: AdminClientProps) {
  const [tab, tabHandingOff, switchTab] = useTabHandoff<
    "overview" | "reports" | "users" | "questions" | "papers" | "notes"
  >("overview", 1000);
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);
  const [inspectSessionId, setInspectSessionId] = useState<number | null>(null);

  // Live Reports Feed state
  const [reports, setReports] = useState<AdminReportRow[]>([]);
  const [reportsTotal, setReportsTotal] = useState(0);
  const [reportsSummary, setReportsSummary] = useState({
    totalReports: 0,
    completedReports: 0,
    deletedByStudentCount: 0,
  });
  const [rSearch, setRSearch] = useState("");
  const [rMode, setRMode] = useState("ALL");
  const [rStatus, setRStatus] = useState("ALL");
  const [rDeleted, setRDeleted] = useState("ALL");
  const [rPage, setRPage] = useState(1);
  const [rLoading, setRLoading] = useState(false);
  const [livePolling, setLivePolling] = useState(true);
  const [lastLiveSync, setLastLiveSync] = useState<string | null>(null);

  // Overview state
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);

  // Google OAuth settings state
  const [oauthState, setOauthState] = useState<{
    configured: boolean;
    source: "env" | "db" | "none";
    secretPreview: string;
    redirectUri: string;
  }>({
    configured: false,
    source: "none",
    secretPreview: "",
    redirectUri: "",
  });
  const [oauthClientId, setOauthClientId] = useState("");
  const [oauthClientSecret, setOauthClientSecret] = useState("");
  const [oauthSaving, setOauthSaving] = useState(false);

  // Student Login OTP Email delivery state
  const [otpEmailState, setOtpEmailState] = useState<{
    configured: boolean;
    source: "env" | "db" | "none";
    fromEmail: string;
    apiKeyPreview: string;
  }>({
    configured: false,
    source: "none",
    fromEmail: "",
    apiKeyPreview: "",
  });
  const [otpResendKey, setOtpResendKey] = useState("");
  const [otpFromEmail, setOtpFromEmail] = useState("");
  const [otpSaving, setOtpSaving] = useState(false);

  // Questions state
  const [questions, setQuestions] = useState<Question[]>([]);
  const [qTotal, setQTotal] = useState(0);
  const [qPage, setQPage] = useState(1);
  const [qTotalPages, setQTotalPages] = useState(1);
  const [qSubject, setQSubject] = useState("All");
  const [qDifficulty, setQDifficulty] = useState("All");
  const [qType, setQType] = useState("All");
  const [qSearch, setQSearch] = useState("");
  const [qLoading, setQLoading] = useState(false);
  const [qModalOpen, setQModalOpen] = useState(false);
  const [qForm, setQForm] = useState<QuestionFormState>(EMPTY_Q_FORM);
  const [qSaving, setQSaving] = useState(false);

  // Bulk import state
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkJson, setBulkJson] = useState("");
  const [bulkSaving, setBulkSaving] = useState(false);

  // Papers state
  const [papers, setPapers] = useState<PyqPaper[]>([]);
  const [pYear, setPYear] = useState("All");
  const [pSearch, setPSearch] = useState("");
  const [pLoading, setPLoading] = useState(false);
  const [pModalOpen, setPModalOpen] = useState(false);
  const [pForm, setPForm] = useState<{
    id?: number;
    year: string;
    exam_name: string;
    title: string;
    session_or_mode: string;
    pdf_url: string;
    drive_file_id: string;
  }>({
    year: "2025",
    exam_name: "JEE Main",
    title: "",
    session_or_mode: "January Session",
    pdf_url: "",
    drive_file_id: "",
  });
  const [pSaving, setPSaving] = useState(false);

  // Notes state
  const [notes, setNotes] = useState<StudyNote[]>([]);
  const [nSubject, setNSubject] = useState("All");
  const [nSearch, setNSearch] = useState("");
  const [nLoading, setNLoading] = useState(false);
  const [nModalOpen, setNModalOpen] = useState(false);
  const [nForm, setNForm] = useState<{
    id?: number;
    subject: Subject;
    unit: string;
    title: string;
    chapters: string;
    pages: string;
    drive_file_id: string;
    pdf_url: string;
  }>({
    subject: "Physics",
    unit: "Class XI",
    title: "",
    chapters: "",
    pages: "50",
    drive_file_id: "",
    pdf_url: "",
  });
  const [nSaving, setNSaving] = useState(false);

  // Users state
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [uRole, setURole] = useState("ALL");
  const [uSearch, setUSearch] = useState("");
  const [uLoading, setULoading] = useState(false);
  const [uModalOpen, setUModalOpen] = useState(false);
  const [uForm, setUForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "student" as UserRole,
    target_exam: "JEE Main 2027",
  });
  const [uSaving, setUSaving] = useState(false);
  const [resetPwTarget, setResetPwTarget] = useState<AdminUserRow | null>(null);
  const [resetPwValue, setResetPwValue] = useState("");

  function notify(kind: "ok" | "err", text: string) {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  }

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    try {
      const [ovRes, oauthRes] = await Promise.all([
        fetch("/api/admin/overview"),
        fetch("/api/admin/settings"),
      ]);
      if (ovRes.ok) {
        setOverview(await ovRes.json());
      }
      if (oauthRes.ok) {
        const sData = await oauthRes.json();
        setOauthState({
          configured: Boolean(sData.configured),
          source: sData.source ?? "none",
          secretPreview: sData.secretPreview ?? "",
          redirectUri: sData.redirectUri ?? "",
        });
        setOauthClientId(sData.clientId ?? "");
        if (sData.otpEmail) {
          setOtpEmailState({
            configured: Boolean(sData.otpEmail.configured),
            source: sData.otpEmail.source ?? "none",
            fromEmail: sData.otpEmail.fromEmail ?? "",
            apiKeyPreview: sData.otpEmail.apiKeyPreview ?? "",
          });
          setOtpFromEmail(sData.otpEmail.fromEmail ?? "");
        }
      }
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  async function saveGoogleOAuth(clear = false) {
    setOauthSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          clear
            ? { googleClientId: "", clear: true }
            : {
                googleClientId: oauthClientId.trim(),
                googleClientSecret: oauthClientSecret.trim() || undefined,
              }
        ),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify("err", data.error || "Failed to update Google OAuth settings.");
        return;
      }
      setOauthState({
        configured: Boolean(data.configured),
        source: data.source ?? "none",
        secretPreview: data.secretPreview ?? "",
        redirectUri: data.redirectUri ?? oauthState.redirectUri,
      });
      setOauthClientId(data.clientId ?? "");
      setOauthClientSecret("");
      notify(
        "ok",
        clear
          ? "Cleared DB Google OAuth credentials."
          : "Google OAuth settings saved. Continue with Google is now live on /login!"
      );
      void loadOverview();
    } finally {
      setOauthSaving(false);
    }
  }

  async function saveOtpEmailSettings(clear = false) {
    setOtpSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          clear
            ? { section: "otp_email", clear: true }
            : {
                section: "otp_email",
                resendApiKey: otpResendKey.trim() || undefined,
                otpFromEmail: otpFromEmail.trim() || undefined,
              }
        ),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify("err", data.error || "Failed to update OTP email settings.");
        return;
      }
      if (data.otpEmail) {
        setOtpEmailState({
          configured: Boolean(data.otpEmail.configured),
          source: data.otpEmail.source ?? "none",
          fromEmail: data.otpEmail.fromEmail ?? "",
          apiKeyPreview: data.otpEmail.apiKeyPreview ?? "",
        });
        setOtpFromEmail(data.otpEmail.fromEmail ?? "");
      }
      setOtpResendKey("");
      notify(
        "ok",
        clear
          ? "Cleared DB Resend OTP key (preview mode active)."
          : "Student login OTP email delivery saved cleanly!"
      );
      void loadOverview();
    } finally {
      setOtpSaving(false);
    }
  }

  const loadQuestions = useCallback(async () => {
    setQLoading(true);
    try {
      const params = new URLSearchParams({
        subject: qSubject,
        difficulty: qDifficulty,
        type: qType,
        search: qSearch,
        page: String(qPage),
        limit: "20",
      });
      const res = await fetch(`/api/admin/questions?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setQuestions(data.questions ?? []);
        setQTotal(data.total ?? 0);
        setQTotalPages(data.totalPages ?? 1);
      }
    } finally {
      setQLoading(false);
    }
  }, [qSubject, qDifficulty, qType, qSearch, qPage]);

  const loadPapers = useCallback(async () => {
    setPLoading(true);
    try {
      const params = new URLSearchParams({ year: pYear, search: pSearch });
      const res = await fetch(`/api/admin/papers?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setPapers(data.papers ?? []);
      }
    } finally {
      setPLoading(false);
    }
  }, [pYear, pSearch]);

  const loadNotes = useCallback(async () => {
    setNLoading(true);
    try {
      const params = new URLSearchParams({ subject: nSubject, search: nSearch });
      const res = await fetch(`/api/admin/notes?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setNotes(data.notes ?? []);
      }
    } finally {
      setNLoading(false);
    }
  }, [nSubject, nSearch]);

  const loadUsers = useCallback(async () => {
    setULoading(true);
    try {
      const params = new URLSearchParams({ role: uRole, search: uSearch });
      const res = await fetch(`/api/admin/users?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users ?? []);
      }
    } finally {
      setULoading(false);
    }
  }, [uRole, uSearch]);

  const loadReports = useCallback(async (silent = false) => {
    if (!silent) setRLoading(true);
    try {
      const params = new URLSearchParams({
        search: rSearch,
        mode: rMode,
        status: rStatus,
        deleted: rDeleted,
        page: String(rPage),
        limit: "50",
      });
      const res = await fetch(`/api/admin/reports?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setReports(data.reports ?? []);
        setReportsTotal(data.total ?? 0);
        if (data.summary) setReportsSummary(data.summary);
        setLastLiveSync(new Date().toISOString());
      }
    } finally {
      if (!silent) setRLoading(false);
    }
  }, [rSearch, rMode, rStatus, rDeleted, rPage]);

  useEffect(() => {
    if (tab === "overview") void loadOverview();
  }, [tab, loadOverview]);

  useEffect(() => {
    if (tab === "questions") void loadQuestions();
  }, [tab, loadQuestions]);

  useEffect(() => {
    if (tab === "papers") void loadPapers();
  }, [tab, loadPapers]);

  useEffect(() => {
    if (tab === "notes") void loadNotes();
  }, [tab, loadNotes]);

  useEffect(() => {
    if (tab === "users") void loadUsers();
  }, [tab, loadUsers]);

  useEffect(() => {
    if (tab === "reports") {
      void loadReports();
    }
  }, [tab, loadReports]);

  useEffect(() => {
    if (tab !== "reports" || !livePolling) return;
    const id = window.setInterval(() => {
      void loadReports(true);
    }, 10000);
    return () => window.clearInterval(id);
  }, [tab, livePolling, loadReports]);

  function openEditQuestion(q: Question) {
    setQForm({
      id: q.id,
      subject: q.subject,
      chapter: q.chapter,
      topic: q.topic,
      difficulty: q.difficulty,
      type: q.type,
      year: q.year ? String(q.year) : "",
      shift: q.shift ?? "",
      question_text: q.question_text,
      optA: q.options?.[0] ?? "",
      optB: q.options?.[1] ?? "",
      optC: q.options?.[2] ?? "",
      optD: q.options?.[3] ?? "",
      correct_answer: q.correct_answer,
      solution_steps: q.solution_steps,
      formula_hint: q.formula_hint ?? "",
      source: q.source || "JEE Main PYQ Bank",
    });
    setQModalOpen(true);
  }

  async function saveQuestion(e: React.FormEvent) {
    e.preventDefault();
    setQSaving(true);
    try {
      const payload = {
        subject: qForm.subject,
        chapter: qForm.chapter.trim(),
        topic: qForm.topic.trim() || qForm.chapter.trim(),
        difficulty: qForm.difficulty,
        type: qForm.type,
        year: qForm.year.trim() ? Number(qForm.year) : null,
        shift: qForm.shift.trim() || null,
        question_text: qForm.question_text.trim(),
        options:
          qForm.type === "MCQ"
            ? [qForm.optA.trim(), qForm.optB.trim(), qForm.optC.trim(), qForm.optD.trim()]
            : null,
        correct_answer: qForm.correct_answer.trim(),
        solution_steps: qForm.solution_steps.trim(),
        formula_hint: qForm.formula_hint.trim() || null,
        source: qForm.source.trim() || "Admin Added Question",
      };

      const url = qForm.id ? `/api/admin/questions/${qForm.id}` : "/api/admin/questions";
      const method = qForm.id ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        notify("err", data.error || "Failed saving question");
        return;
      }
      setQModalOpen(false);
      notify("ok", qForm.id ? `Updated Question #${qForm.id}` : "Added new question");
      void loadQuestions();
      void loadOverview();
    } finally {
      setQSaving(false);
    }
  }

  async function deleteQuestion(id: number) {
    if (!window.confirm(`Delete Question #${id} permanently?`)) return;
    const res = await fetch(`/api/admin/questions/${id}`, { method: "DELETE" });
    if (res.ok) {
      notify("ok", `Deleted Question #${id}`);
      void loadQuestions();
      void loadOverview();
    } else {
      const data = await res.json().catch(() => ({}));
      notify("err", data.error || "Delete failed");
    }
  }

  async function submitBulkImport(e: React.FormEvent) {
    e.preventDefault();
    setBulkSaving(true);
    try {
      const parsedJson = JSON.parse(bulkJson);
      const list = Array.isArray(parsedJson) ? parsedJson : parsedJson.questions;
      if (!Array.isArray(list)) {
        notify("err", "JSON must be an array or { questions: [...] }");
        return;
      }
      const res = await fetch("/api/questions/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questions: list, replaceExisting: true, dedupeTableFirst: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify("err", data.error || "Bulk import failed");
        return;
      }
      setBulkOpen(false);
      setBulkJson("");
      notify(
        "ok",
        `Imported: +${data.inserted} new, ${data.updated} updated, ${data.totalQuestionsInDb} total`
      );
      void loadQuestions();
      void loadOverview();
    } catch {
      notify("err", "Invalid JSON syntax");
    } finally {
      setBulkSaving(false);
    }
  }

  async function savePaper(e: React.FormEvent) {
    e.preventDefault();
    setPSaving(true);
    try {
      const payload = {
        year: Number(pForm.year),
        exam_name: pForm.exam_name.trim(),
        title: pForm.title.trim(),
        session_or_mode: pForm.session_or_mode.trim(),
        pdf_url: pForm.pdf_url.trim(),
        drive_file_id: pForm.drive_file_id.trim(),
      };
      const url = pForm.id ? `/api/admin/papers/${pForm.id}` : "/api/admin/papers";
      const method = pForm.id ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        notify("err", data.error || "Failed saving paper");
        return;
      }
      setPModalOpen(false);
      notify("ok", pForm.id ? "Updated PYQ paper" : "Added new PYQ paper");
      void loadPapers();
      void loadOverview();
    } finally {
      setPSaving(false);
    }
  }

  async function deletePaper(id: number) {
    if (!window.confirm(`Delete PYQ Paper #${id}?`)) return;
    const res = await fetch(`/api/admin/papers/${id}`, { method: "DELETE" });
    if (res.ok) {
      notify("ok", `Deleted PYQ Paper #${id}`);
      void loadPapers();
      void loadOverview();
    } else {
      notify("err", "Failed deleting paper");
    }
  }

  async function saveNote(e: React.FormEvent) {
    e.preventDefault();
    setNSaving(true);
    try {
      const payload = {
        subject: nForm.subject,
        unit: nForm.unit.trim(),
        title: nForm.title.trim(),
        chapters: nForm.chapters.trim(),
        pages: Number(nForm.pages) || 1,
        drive_file_id: nForm.drive_file_id.trim(),
        pdf_url: nForm.pdf_url.trim(),
      };
      const url = nForm.id ? `/api/admin/notes/${nForm.id}` : "/api/admin/notes";
      const method = nForm.id ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        notify("err", data.error || "Failed saving study note");
        return;
      }
      setNModalOpen(false);
      notify("ok", nForm.id ? "Updated study note" : "Added study note");
      void loadNotes();
      void loadOverview();
    } finally {
      setNSaving(false);
    }
  }

  async function deleteNote(id: number) {
    if (!window.confirm(`Delete Study Note #${id}?`)) return;
    const res = await fetch(`/api/admin/notes/${id}`, { method: "DELETE" });
    if (res.ok) {
      notify("ok", `Deleted Study Note #${id}`);
      void loadNotes();
      void loadOverview();
    } else {
      notify("err", "Failed deleting note");
    }
  }

  async function createUser(e: React.FormEvent) {
    e.preventDefault();
    setUSaving(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(uForm),
      });
      const data = await res.json();
      if (!res.ok) {
        notify("err", data.error || "Failed creating user");
        return;
      }
      setUModalOpen(false);
      setUForm({
        name: "",
        email: "",
        password: "",
        role: "student",
        target_exam: "JEE Main 2027",
      });
      notify("ok", `Created user ${data.user?.email}`);
      void loadUsers();
      void loadOverview();
    } finally {
      setUSaving(false);
    }
  }

  async function updateUserPatch(
    userId: number,
    patch: { role?: UserRole; is_active?: boolean; new_password?: string }
  ) {
    const res = await fetch(`/api/admin/users/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) {
      notify("err", data.error || "Update failed");
      return;
    }
    notify("ok", "User updated");
    void loadUsers();
    void loadOverview();
  }

  async function deleteUser(u: AdminUserRow) {
    if (!window.confirm(`Delete user ${u.email} and all their test sessions?`)) return;
    const res = await fetch(`/api/admin/users/${u.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      notify("err", data.error || "Delete failed");
      return;
    }
    notify("ok", `Deleted user ${u.email}`);
    void loadUsers();
    void loadOverview();
  }

  async function deleteSession(id: number) {
    if (!window.confirm(`Delete test session #${id}?`)) return;
    const res = await fetch(`/api/admin/sessions/${id}`, { method: "DELETE" });
    if (res.ok) {
      notify("ok", `Deleted session #${id}`);
      void loadOverview();
      if (tab === "reports") void loadReports(true);
    } else {
      notify("err", "Failed deleting session");
    }
  }

  return (
    <div className="space-y-6">
      {/* Admin Top Header */}
      <div className="espresso-card rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center px-3 py-1 rounded-full bg-[#E5A93C]/15 border border-[#E5A93C]/30 text-[11px] font-bold text-[#F4BE52] mb-2">
            Supabase Postgres Admin Console · {currentAdminEmail}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#F6EFE6] tracking-tight">
            Platform Management Center
          </h1>
          <p className="text-xs sm:text-sm text-[#AB9884] mt-1">
            Manage questions &amp; LaTeX, PYQ shift PDFs, study notes, user accounts, roles, and
            live test analytics from one workspace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <MagneticButton
            type="button"
            strength={6}
            onClick={() => {
              if (tab === "overview") void loadOverview();
              if (tab === "reports") void loadReports();
              if (tab === "questions") void loadQuestions();
              if (tab === "papers") void loadPapers();
              if (tab === "notes") void loadNotes();
              if (tab === "users") void loadUsers();
            }}
            className="px-4 py-2 rounded-xl border border-[#3E2D20] bg-[#1E1610] hover:border-[#E5A93C]/60 text-xs font-bold text-[#F6EFE6]"
          >
            Refresh Data
          </MagneticButton>
          <Link
            href="/dashboard"
            className="px-4 py-2 rounded-xl border border-[#3E2D20] bg-[#1E1610] hover:border-[#E5A93C]/60 text-xs font-bold text-[#AB9884] hover:text-[#F6EFE6]"
          >
            Student View
          </Link>
        </div>
      </div>

      {toast && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-bold border ${
            toast.kind === "ok"
              ? "bg-[#132920] border-[#38C993]/50 text-[#9CF2CF]"
              : "bg-[#3A1614] border-[#EF6B63]/50 text-[#FFD0CD]"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Navigation Tabs */}
      <TabPillGlide
        items={[
          { id: "overview", label: "Overview & Activity" },
          { id: "reports", label: `Live Reports (${overview?.counts.totalSessions ?? reportsSummary.totalReports})` },
          { id: "users", label: `Students & Users (${overview?.counts.totalUsers ?? "..."})` },
          {
            id: "questions",
            label: `Questions (${(overview?.counts.totalQuestions ?? initialStats.totalQuestions).toLocaleString()})`,
          },
          {
            id: "papers",
            label: `PYQ Papers (${overview?.counts.totalPapers ?? initialStats.totalPapers})`,
          },
          {
            id: "notes",
            label: `Study Notes (${overview?.counts.totalNotes ?? initialStats.totalNotes})`,
          },
        ]}
        activeId={tab}
        onSelect={(id) => switchTab(id as typeof tab)}
        persistenceKey="admin-tabs"
      />

      {tabHandingOff && <PortalSkeletonLayout compact />}

      {/* TAB 1: OVERVIEW & ACTIVITY */}
      {!tabHandingOff && tab === "overview" && (
        <div className="space-y-6">
          {overviewLoading && !overview ? (
            <div className="espresso-card rounded-2xl p-8 text-sm text-[#AB9884]">
              Loading live platform analytics...
            </div>
          ) : overview ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
                {[
                  {
                    label: "Total Questions",
                    val: overview.counts.totalQuestions.toLocaleString(),
                    sub: `${overview.counts.byType.MCQ ?? 0} MCQ · ${overview.counts.byType.NUMERICAL ?? 0} Num`,
                  },
                  {
                    label: "Users",
                    val: overview.counts.totalUsers.toLocaleString(),
                    sub: `${overview.counts.activeUsers} active · ${overview.counts.adminUsers} admin`,
                  },
                  {
                    label: "PYQ Papers",
                    val: overview.counts.totalPapers.toLocaleString(),
                    sub: "2002–2026 Shifts",
                  },
                  {
                    label: "Study Notes",
                    val: overview.counts.totalNotes.toLocaleString(),
                    sub: "DB Managed PDFs",
                  },
                  {
                    label: "Test Sessions",
                    val: overview.counts.totalSessions.toLocaleString(),
                    sub: `${overview.counts.completedSessions} completed`,
                  },
                  {
                    label: "Avg Accuracy",
                    val: `${overview.counts.avgAccuracy}%`,
                    sub: `${overview.counts.totalAttempts.toLocaleString()} attempts`,
                  },
                ].map((kpi) => (
                  <div key={kpi.label} className="espresso-card rounded-2xl p-4 space-y-1">
                    <div className="text-[11px] font-semibold text-[#AB9884]">{kpi.label}</div>
                    <div className="text-xl font-extrabold text-[#F6EFE6]">{kpi.val}</div>
                    <div className="text-[11px] text-[#8E7C6A]">{kpi.sub}</div>
                  </div>
                ))}
              </div>

              {/* Breakdown cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="espresso-card rounded-2xl p-5 space-y-3">
                  <h2 className="text-sm font-bold text-[#F6EFE6]">Questions by Subject</h2>
                  {(["Physics", "Chemistry", "Mathematics"] as Subject[]).map((subj) => {
                    const count = overview.counts.bySubject[subj] ?? 0;
                    const pct =
                      overview.counts.totalQuestions > 0
                        ? Math.round((count / overview.counts.totalQuestions) * 100)
                        : 0;
                    return (
                      <div key={subj} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold text-[#F6EFE6]">{subj}</span>
                          <span className="text-[#AB9884]">
                            {count.toLocaleString()} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#1C140E] overflow-hidden">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full rounded-full bg-gradient-to-r from-[#F2BE54] to-[#CF6D28]"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="espresso-card rounded-2xl p-5 space-y-3">
                  <h2 className="text-sm font-bold text-[#F6EFE6]">Questions by Difficulty</h2>
                  {(["Easy", "Medium", "Hard"] as Difficulty[]).map((diff) => {
                    const count = overview.counts.byDifficulty[diff] ?? 0;
                    const pct =
                      overview.counts.totalQuestions > 0
                        ? Math.round((count / overview.counts.totalQuestions) * 100)
                        : 0;
                    return (
                      <div key={diff} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold text-[#F6EFE6]">{diff}</span>
                          <span className="text-[#AB9884]">
                            {count.toLocaleString()} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#1C140E] overflow-hidden">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full rounded-full bg-gradient-to-r from-[#38C993] to-[#218D66]"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Recent Student Logins */}
              <div className="espresso-card rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#F6EFE6]">
                    Recent Student Logins
                  </h2>
                  <button
                    type="button"
                    onClick={() => switchTab("users")}
                    className="text-xs font-bold text-[#F4BE52] hover:underline"
                  >
                    Manage All Students
                  </button>
                </div>
                {!overview.recentLogins || overview.recentLogins.length === 0 ? (
                  <p className="text-xs text-[#AB9884]">
                    Login events will stream here automatically with date and time whenever a student signs in.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {overview.recentLogins.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => setSelectedStudentId(l.user_id)}
                        className="text-left rounded-xl bg-[#16100B] border border-[#2B1F16] hover:border-[#E5A93C]/50 px-3.5 py-2.5 transition-colors space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#F6EFE6] truncate">
                            {l.user_name}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-[#241B14] border border-[#3E2D20] text-[10px] font-bold uppercase text-[#F4BE52]">
                            {l.method}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#8E7C6A] truncate">
                          {l.user_email} · {l.target_exam}
                        </div>
                        <div className="text-[10px] text-[#AB9884]">
                          {formatAdminDateTime(l.logged_in_at)}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent Test Sessions across all users */}
              <div className="espresso-card rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#F6EFE6]">
                    Recent Platform Test Sessions (All Students)
                  </h2>
                  <button
                    type="button"
                    onClick={() => switchTab("reports")}
                    className="text-xs font-bold text-[#F4BE52] hover:underline"
                  >
                    Open Live Reports Feed
                  </button>
                </div>
                {overview.recentSessions.length === 0 ? (
                  <p className="text-xs text-[#AB9884]">No test sessions recorded yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="text-[#AB9884] border-b border-[#36271C]">
                        <tr>
                          <th className="py-2 pr-3">Date &amp; Time</th>
                          <th className="py-2 pr-3">Student</th>
                          <th className="py-2 pr-3">Test Title</th>
                          <th className="py-2 pr-3">Mode</th>
                          <th className="py-2 pr-3">Score</th>
                          <th className="py-2 pr-3">Accuracy</th>
                          <th className="py-2 pr-3">Status</th>
                          <th className="py-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#2B1F16]">
                        {overview.recentSessions.map((s) => (
                          <tr key={s.id}>
                            <td className="py-2.5 pr-3 whitespace-nowrap text-[#AB9884]">
                              {formatAdminDateTime(s.completed_at || s.started_at)}
                            </td>
                            <td className="py-2.5 pr-3">
                              <button
                                type="button"
                                onClick={() => setSelectedStudentId(s.user_id)}
                                className="text-left group"
                              >
                                <div className="font-semibold text-[#F4BE52] group-hover:underline">
                                  {s.user_name}
                                </div>
                                <div className="text-[11px] text-[#8E7C6A]">{s.user_email}</div>
                              </button>
                            </td>
                            <td className="py-2.5 pr-3 text-[#F6EFE6] max-w-[220px] truncate">
                              {s.title}
                            </td>
                            <td className="py-2.5 pr-3">
                              <span className="px-2 py-0.5 rounded bg-[#241B14] border border-[#3E2D20] text-[10px] font-bold">
                                {s.mode}
                              </span>
                            </td>
                            <td className="py-2.5 pr-3 font-bold text-[#F4BE52]">
                              {s.score}/{s.max_score}
                            </td>
                            <td className="py-2.5 pr-3">{Math.round(s.accuracy)}%</td>
                            <td className="py-2.5 pr-3 whitespace-nowrap">
                              {s.user_deleted ? (
                                <span className="px-2 py-0.5 rounded bg-[#3A1614] border border-[#EF6B63]/50 text-[10px] font-bold text-[#FFD0CD]">
                                  Deleted by Student
                                </span>
                              ) : (
                                <span
                                  className={`text-[11px] font-bold ${
                                    s.status === "COMPLETED" ? "text-[#38C993]" : "text-[#F4BE52]"
                                  }`}
                                >
                                  {s.status}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 text-right space-x-2 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setInspectSessionId(s.id)}
                                className="text-[#F4BE52] hover:underline font-semibold"
                              >
                                Inspect Report
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteSession(s.id)}
                                className="text-[#EF6B63] hover:underline font-semibold"
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Google OAuth 2.0 Settings */}
              <div className="espresso-card rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#F6EFE6]">
                      Google OAuth 2.0 Sign-In Configuration
                    </h2>
                    <p className="text-xs text-[#AB9884] mt-0.5">
                      Save Google Cloud OAuth credentials here (takes effect instantly without redeploy) or via Vercel Env Vars.
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                      oauthState.configured
                        ? "bg-[#132920] border-[#38C993]/40 text-[#9CF2CF]"
                        : "bg-[#241B14] border-[#E5A93C]/30 text-[#F4BE52]"
                    }`}
                  >
                    {oauthState.configured
                      ? `Active (${oauthState.source === "env" ? "Env Vars" : "Admin DB"})`
                      : "Setup Required"}
                  </span>
                </div>

                {oauthState.redirectUri && (
                  <div className="rounded-xl bg-[#16100B] border border-[#2B1F16] px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[#8E7C6A] font-semibold mr-2">
                        Authorized Redirect URI:
                      </span>
                      <code className="text-[#F4BE52] break-all select-all">
                        {oauthState.redirectUri}
                      </code>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#AB9884]">
                      Google Client ID
                    </label>
                    <input
                      type="text"
                      value={oauthClientId}
                      onChange={(e) => setOauthClientId(e.target.value)}
                      placeholder="123456789-xxxx.apps.googleusercontent.com"
                      disabled={oauthState.source === "env"}
                      className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] focus:border-[#E5A93C] text-xs text-[#F6EFE6] placeholder:text-[#7B6958] outline-none disabled:opacity-60"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#AB9884]">
                      Google Client Secret{" "}
                      {oauthState.secretPreview && (
                        <span className="normal-case text-[#38C993] font-semibold">
                          (Saved: {oauthState.secretPreview})
                        </span>
                      )}
                    </label>
                    <PasswordInput
                      value={oauthClientSecret}
                      onChange={(e) => setOauthClientSecret(e.target.value)}
                      placeholder={
                        oauthState.secretPreview
                          ? "Leave blank to keep saved secret"
                          : "GOCSPX-..."
                      }
                      disabled={oauthState.source === "env"}
                      className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] focus:border-[#E5A93C] text-xs text-[#F6EFE6] placeholder:text-[#7B6958] outline-none disabled:opacity-60"
                    />
                  </div>
                </div>

                {oauthState.source === "env" ? (
                  <p className="text-[11px] text-[#38C993]">
                    Managed via server environment variables (`GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`).
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <MagneticButton
                      type="button"
                      disabled={oauthSaving}
                      onClick={() => saveGoogleOAuth(false)}
                      className="px-4 py-2 rounded-xl gradient-btn-brand text-xs font-extrabold disabled:opacity-60"
                    >
                      {oauthSaving ? "Saving..." : "Save Google OAuth"}
                    </MagneticButton>
                    {oauthState.source === "db" && (
                      <button
                        type="button"
                        disabled={oauthSaving}
                        onClick={() => saveGoogleOAuth(true)}
                        className="px-3.5 py-2 rounded-xl border border-[#3E2D20] bg-[#16100B] hover:border-[#EF6B63]/50 text-xs font-semibold text-[#EF6B63] disabled:opacity-60"
                      >
                        Clear Saved Credentials
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Student Login OTP Email Delivery */}
              <div className="espresso-card rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#F6EFE6]">
                      Student Login Email OTP Delivery (Resend)
                    </h2>
                    <p className="text-xs text-[#AB9884] mt-0.5">
                      Every student email + password login requires a 6-digit OTP. Add a Resend API
                      key to send OTPs directly to students&apos; inboxes (preview mode works until configured).
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                      otpEmailState.configured
                        ? "bg-[#132920] border-[#38C993]/40 text-[#9CF2CF]"
                        : "bg-[#241B14] border-[#E5A93C]/30 text-[#F4BE52]"
                    }`}
                  >
                    {otpEmailState.configured
                      ? `Live Email (${otpEmailState.source === "env" ? "Env Vars" : "Admin DB"})`
                      : "Preview Mode"}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#AB9884]">
                      Resend API Key{" "}
                      {otpEmailState.apiKeyPreview && (
                        <span className="normal-case text-[#38C993] font-semibold">
                          (Saved: {otpEmailState.apiKeyPreview})
                        </span>
                      )}
                    </label>
                    <PasswordInput
                      value={otpResendKey}
                      onChange={(e) => setOtpResendKey(e.target.value)}
                      placeholder={
                        otpEmailState.apiKeyPreview ? "Leave blank to keep saved key" : "re_..."
                      }
                      disabled={otpEmailState.source === "env"}
                      className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] focus:border-[#E5A93C] text-xs text-[#F6EFE6] placeholder:text-[#7B6958] outline-none disabled:opacity-60"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#AB9884]">
                      Sender From Address
                    </label>
                    <input
                      type="text"
                      value={otpFromEmail}
                      onChange={(e) => setOtpFromEmail(e.target.value)}
                      placeholder="JEEPrep <onboarding@resend.dev>"
                      disabled={otpEmailState.source === "env"}
                      className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] focus:border-[#E5A93C] text-xs text-[#F6EFE6] placeholder:text-[#7B6958] outline-none disabled:opacity-60"
                    />
                  </div>
                </div>

                {otpEmailState.source === "env" ? (
                  <p className="text-[11px] text-[#38C993]">
                    Managed via server environment variables (`RESEND_API_KEY` / `OTP_FROM_EMAIL`).
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <MagneticButton
                      type="button"
                      disabled={otpSaving}
                      onClick={() => saveOtpEmailSettings(false)}
                      className="px-4 py-2 rounded-xl gradient-btn-brand text-xs font-extrabold disabled:opacity-60"
                    >
                      {otpSaving ? "Saving..." : "Save OTP Email Settings"}
                    </MagneticButton>
                    {otpEmailState.source === "db" && (
                      <button
                        type="button"
                        disabled={otpSaving}
                        onClick={() => saveOtpEmailSettings(true)}
                        className="px-3.5 py-2 rounded-xl border border-[#3E2D20] bg-[#16100B] hover:border-[#EF6B63]/50 text-xs font-semibold text-[#EF6B63] disabled:opacity-60"
                      >
                        Clear Saved Key
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Audit Logs */}
              <div className="espresso-card rounded-2xl p-5 space-y-3">
                <h2 className="text-sm font-bold text-[#F6EFE6]">Admin Audit Log</h2>
                {overview.auditLogs.length === 0 ? (
                  <p className="text-xs text-[#AB9884]">
                    Admin create, update, and delete actions will appear here.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {overview.auditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#16100B] border border-[#2B1F16] px-3.5 py-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-[#E5A93C]/15 text-[#F4BE52] font-bold text-[10px]">
                            {log.action}
                          </span>
                          <span className="font-semibold text-[#F6EFE6]">
                            {log.entity_type}
                            {log.entity_id ? ` #${log.entity_id}` : ""}
                          </span>
                          {log.details && (
                            <span className="text-[#AB9884]">· {log.details}</span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#8E7C6A]">
                          {log.admin_email || "System"} ·{" "}
                          {new Date(log.created_at).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* TAB 2: LIVE REPORTS FEED ACROSS ALL STUDENTS */}
      {!tabHandingOff && tab === "reports" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="espresso-card rounded-2xl p-4">
              <div className="text-[11px] text-[#AB9884]">Total Reports Saved</div>
              <div className="text-xl font-extrabold text-[#F6EFE6] mt-0.5">
                {reportsSummary.totalReports.toLocaleString()}
              </div>
            </div>
            <div className="espresso-card rounded-2xl p-4">
              <div className="text-[11px] text-[#AB9884]">Submitted / Completed</div>
              <div className="text-xl font-extrabold text-[#38C993] mt-0.5">
                {reportsSummary.completedReports.toLocaleString()}
              </div>
            </div>
            <div className="espresso-card rounded-2xl p-4">
              <div className="text-[11px] text-[#AB9884]">Deleted by Students</div>
              <div className="text-xl font-extrabold text-[#F4BE52] mt-0.5">
                {reportsSummary.deletedByStudentCount.toLocaleString()} preserved
              </div>
            </div>
            <div className="espresso-card rounded-2xl p-4 flex flex-col justify-between">
              <div className="text-[11px] text-[#AB9884]">Live Feed Sync</div>
              <div className="flex items-center justify-between gap-2 mt-1">
                <button
                  type="button"
                  onClick={() => setLivePolling((v) => !v)}
                  className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold border ${
                    livePolling
                      ? "bg-[#132920] border-[#38C993]/50 text-[#9CF2CF]"
                      : "bg-[#241B14] border-[#3E2D20] text-[#AB9884]"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      livePolling ? "bg-[#38C993] animate-pulse" : "bg-[#8E7C6A]"
                    }`}
                  />
                  {livePolling ? "Auto 10s ON" : "Auto OFF"}
                </button>
                <span className="text-[10px] text-[#8E7C6A]">
                  {lastLiveSync ? formatAdminDateTime(lastLiveSync) : ""}
                </span>
              </div>
            </div>
          </div>

          <div className="espresso-card rounded-2xl p-4 flex flex-wrap gap-3 items-center justify-between">
            <div className="flex flex-wrap gap-2.5 items-center flex-1 min-w-[260px]">
              <OriginSelect
                value={rMode}
                onChange={(v) => {
                  setRMode(v);
                  setRPage(1);
                }}
                options={[
                  { value: "ALL", label: "All Modes" },
                  { value: "MOCK", label: "MOCK / CBT" },
                  { value: "PRACTICE", label: "PRACTICE" },
                ]}
              />
              <OriginSelect
                value={rStatus}
                onChange={(v) => {
                  setRStatus(v);
                  setRPage(1);
                }}
                options={[
                  { value: "ALL", label: "All Status" },
                  { value: "COMPLETED", label: "Completed" },
                  { value: "IN_PROGRESS", label: "In Progress" },
                ]}
              />
              <OriginSelect
                value={rDeleted}
                onChange={(v) => {
                  setRDeleted(v);
                  setRPage(1);
                }}
                options={[
                  { value: "ALL", label: "All Saved Reports" },
                  { value: "ACTIVE", label: "Active Only" },
                  { value: "DELETED", label: "Deleted by Student" },
                ]}
              />
              <SearchExpandInput
                value={rSearch}
                onChange={(v) => {
                  setRSearch(v);
                  setRPage(1);
                }}
                placeholder="Student name, email, or test title..."
                collapsedLabel="Search Reports"
                expandedWidthClass="w-64 max-w-full"
              />
            </div>

            <MagneticButton
              type="button"
              strength={6}
              onClick={() => void loadReports()}
              className="px-4 py-2 rounded-xl border border-[#3E2D20] bg-[#1E1610] hover:border-[#E5A93C]/60 text-xs font-bold text-[#F6EFE6]"
            >
              Refresh Feed
            </MagneticButton>
          </div>

          <div className="space-y-2.5">
            {rLoading && reports.length === 0 ? (
              <div className="espresso-card rounded-2xl p-6 text-xs text-[#AB9884]">
                Loading live student reports...
              </div>
            ) : reports.length === 0 ? (
              <div className="espresso-card rounded-2xl p-6 text-xs text-[#AB9884]">
                No test reports match your current filters.
              </div>
            ) : (
              reports.map((r) => (
                <div
                  key={r.id}
                  className="espresso-card rounded-2xl p-4 sm:px-5 border border-[#36271C] hover:border-[#E5A93C]/50 transition-colors grid grid-cols-1 lg:grid-cols-12 gap-3 items-center"
                >
                  <div className="lg:col-span-4 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedStudentId(r.user_id)}
                        className="font-bold text-sm text-[#F4BE52] hover:underline truncate"
                      >
                        {r.user_name}
                      </button>
                      <span className="text-[11px] text-[#8E7C6A] truncate">{r.user_email}</span>
                    </div>
                    <div className="font-semibold text-xs text-[#F6EFE6] truncate">{r.title}</div>
                    <div className="flex flex-wrap items-center gap-2 text-[10px]">
                      <span className="px-2 py-0.5 rounded bg-[#241B14] border border-[#3E2D20] font-bold text-[#D9C7B4]">
                        {r.mode} · {r.total_questions} Qs
                      </span>
                      <span className="text-[#7B6958] font-mono">Session #{r.id}</span>
                    </div>
                  </div>

                  <div className="lg:col-span-2 text-xs text-[#AB9884] space-y-0.5">
                    <div className="font-semibold text-[#F6EFE6]">
                      {formatAdminDateTime(r.completed_at || r.started_at)}
                    </div>
                    <div className="text-[11px] text-[#8E7C6A]">
                      Duration: {formatAdminDuration(r.time_taken_sec)}
                    </div>
                  </div>

                  <div className="lg:col-span-2 text-xs space-y-0.5">
                    <div className="font-extrabold text-[#F4BE52]">
                      {r.score}/{r.max_score}{" "}
                      <span className="text-[11px] font-semibold text-[#AB9884]">
                        ({r.accuracy}%)
                      </span>
                    </div>
                    <div className="text-[11px]">
                      <span className="text-[#38C993] font-bold">+{r.correct_count}</span>
                      {" / "}
                      <span className="text-[#EF6B63] font-bold">-{r.wrong_count}</span>
                      {" / "}
                      <span className="text-[#8E7C6A]">{r.unattempted_count}</span>
                    </div>
                  </div>

                  <div className="lg:col-span-2 text-xs">
                    {r.user_deleted ? (
                      <div>
                        <span className="inline-block px-2 py-0.5 rounded bg-[#3A1614] border border-[#EF6B63]/50 text-[10px] font-bold text-[#FFD0CD]">
                          Deleted by Student
                        </span>
                        <div className="text-[10px] text-[#8E7C6A] mt-0.5">
                          {formatAdminDateTime(r.user_deleted_at)}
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
                  </div>

                  <div className="lg:col-span-2 flex flex-wrap justify-start lg:justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setInspectSessionId(r.id)}
                      className="px-3 py-1.5 rounded-xl bg-[#241B14] border border-[#E5A93C]/50 text-[#F4BE52] hover:bg-[#2F231A] text-xs font-bold"
                    >
                      Full Report
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSession(r.id)}
                      className="px-3 py-1.5 rounded-xl bg-[#3A1614] border border-[#EF6B63]/40 text-[#FFD0CD] text-xs font-bold"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="flex items-center justify-between text-xs text-[#AB9884]">
            <span>Showing {reports.length} of {reportsTotal} reports</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={rPage <= 1}
                onClick={() => setRPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded-lg border border-[#3E2D20] bg-[#16100B] disabled:opacity-40"
              >
                Prev
              </button>
              <span className="font-bold text-[#F6EFE6]">Page {rPage}</span>
              <button
                type="button"
                disabled={rPage * 50 >= reportsTotal}
                onClick={() => setRPage((p) => p + 1)}
                className="px-3 py-1 rounded-lg border border-[#3E2D20] bg-[#16100B] disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: QUESTIONS MANAGER */}
      {!tabHandingOff && tab === "questions" && (
        <div className="space-y-4">
          <div className="espresso-card rounded-2xl p-4 flex flex-wrap gap-3 items-center justify-between">
            <div className="flex flex-wrap gap-2.5 items-center flex-1 min-w-[260px]">
              <OriginSelect
                value={qSubject}
                onChange={(v) => {
                  setQSubject(v);
                  setQPage(1);
                }}
                className="w-40"
                options={[
                  { value: "All", label: "All Subjects" },
                  { value: "Physics", label: "Physics" },
                  { value: "Chemistry", label: "Chemistry" },
                  { value: "Mathematics", label: "Mathematics" },
                ]}
              />
              <OriginSelect
                value={qDifficulty}
                onChange={(v) => {
                  setQDifficulty(v);
                  setQPage(1);
                }}
                className="w-36"
                options={[
                  { value: "All", label: "All Levels" },
                  { value: "Easy", label: "Easy" },
                  { value: "Medium", label: "Medium" },
                  { value: "Hard", label: "Hard" },
                ]}
              />
              <OriginSelect
                value={qType}
                onChange={(v) => {
                  setQType(v);
                  setQPage(1);
                }}
                className="w-36"
                options={[
                  { value: "All", label: "All Types" },
                  { value: "MCQ", label: "MCQ" },
                  { value: "NUMERICAL", label: "Numerical" },
                ]}
              />
              <SearchExpandInput
                value={qSearch}
                onChange={(val) => {
                  setQSearch(val);
                  setQPage(1);
                }}
                placeholder="Search ID, LaTeX text, chapter..."
                collapsedLabel="Search Qs"
                expandedWidthClass="w-64 max-w-full"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <MagneticButton
                type="button"
                strength={6}
                onClick={() => setBulkOpen(true)}
                className="px-4 py-2 rounded-xl border border-[#3E2D20] bg-[#1E1610] hover:border-[#E5A93C]/50 text-xs font-bold text-[#F6EFE6]"
              >
                Bulk JSON Import
              </MagneticButton>
              <MagneticButton
                type="button"
                strength={6}
                onClick={() => {
                  setQForm(EMPTY_Q_FORM);
                  setQModalOpen(true);
                }}
                className="gradient-btn-brand px-4 py-2 rounded-xl text-xs font-extrabold"
              >
                + Add Question
              </MagneticButton>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-[#AB9884] px-1">
            <span>
              Showing page {qPage} of {qTotalPages} ({qTotal.toLocaleString()} matching questions)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={qPage <= 1 || qLoading}
                onClick={() => setQPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded-lg bg-[#1C140E] border border-[#36271C] disabled:opacity-40 font-semibold text-[#F6EFE6]"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={qPage >= qTotalPages || qLoading}
                onClick={() => setQPage((p) => Math.min(qTotalPages, p + 1))}
                className="px-3 py-1 rounded-lg bg-[#1C140E] border border-[#36271C] disabled:opacity-40 font-semibold text-[#F6EFE6]"
              >
                Next
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {qLoading ? (
              <div className="espresso-card rounded-2xl p-6 text-xs text-[#AB9884]">
                Loading questions...
              </div>
            ) : questions.length === 0 ? (
              <div className="espresso-card rounded-2xl p-6 text-xs text-[#AB9884]">
                No questions match the selected filters.
              </div>
            ) : (
              questions.map((q) => (
                <div key={q.id} className="espresso-card rounded-2xl p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-mono font-bold text-[#F4BE52]">#{q.id}</span>
                      <span className="px-2 py-0.5 rounded bg-[#E5A93C]/15 text-[#F4BE52] font-bold">
                        {q.subject}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#241B14] text-[#D9C7B4]">
                        {q.chapter}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#1C140E] border border-[#36271C] text-[#AB9884]">
                        {q.difficulty} · {q.type}
                        {q.year ? ` · ${q.year}` : ""}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => openEditQuestion(q)}
                        className="px-3 py-1 rounded-lg bg-[#241B14] border border-[#E5A93C]/40 text-[#F4BE52] font-bold hover:bg-[#332419]"
                      >
                        Edit / Fix LaTeX
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteQuestion(q.id)}
                        className="px-3 py-1 rounded-lg bg-[#3A1614] border border-[#EF6B63]/40 text-[#FFD0CD] font-bold hover:bg-[#4D1D1A]"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  <div className="text-sm text-[#F6EFE6] leading-relaxed">
                    <MathText text={q.question_text} />
                  </div>
                  <div className="text-[11px] text-[#38C993] font-semibold">
                    Correct Answer:{" "}
                    {q.type === "MCQ" && q.options
                      ? `Option ${Number(q.correct_answer) + 1}`
                      : q.correct_answer}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: PYQ PAPERS MANAGER */}
      {!tabHandingOff && tab === "papers" && (
        <div className="space-y-4">
          <div className="espresso-card rounded-2xl p-4 flex flex-wrap gap-3 items-center justify-between">
            <div className="flex flex-wrap gap-2.5 items-center flex-1">
              <OriginSelect
                value={pYear}
                onChange={setPYear}
                className="w-36"
                options={[
                  { value: "All", label: "All Years" },
                  ...Array.from({ length: 24 }, (_, idx) => {
                    const y = String(2025 - idx);
                    return { value: y, label: y };
                  }),
                ]}
              />
              <SearchExpandInput
                value={pSearch}
                onChange={setPSearch}
                placeholder="Search paper title or shift..."
                collapsedLabel="Search Papers"
                expandedWidthClass="w-60 max-w-full"
              />
            </div>

            <MagneticButton
              type="button"
              strength={6}
              onClick={() => {
                setPForm({
                  year: "2025",
                  exam_name: "JEE Main",
                  title: "",
                  session_or_mode: "January Session",
                  pdf_url: "",
                  drive_file_id: "",
                });
                setPModalOpen(true);
              }}
              className="gradient-btn-brand px-4 py-2 rounded-xl text-xs font-extrabold"
            >
              + Add PYQ Paper
            </MagneticButton>
          </div>

          {pLoading ? (
            <div className="espresso-card rounded-2xl p-6 text-xs text-[#AB9884]">
              Loading papers...
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {papers.map((p) => (
                <div
                  key={p.id}
                  className="espresso-card rounded-2xl p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="px-2 py-0.5 rounded bg-[#E5A93C]/15 text-[#F4BE52] font-bold">
                        {p.year} · {p.exam_name}
                      </span>
                      <span className="font-mono text-[#8E7C6A]">#{p.id}</span>
                    </div>
                    <h3 className="text-sm font-bold text-[#F6EFE6]">{p.title}</h3>
                    <p className="text-xs text-[#AB9884] mt-0.5">{p.session_or_mode}</p>
                    <p className="text-[11px] font-mono text-[#7B6958] mt-1 truncate">
                      ID: {p.drive_file_id}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-[#2B1F16] text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setPForm({
                          id: p.id,
                          year: String(p.year),
                          exam_name: p.exam_name,
                          title: p.title,
                          session_or_mode: p.session_or_mode,
                          pdf_url: p.pdf_url,
                          drive_file_id: p.drive_file_id,
                        });
                        setPModalOpen(true);
                      }}
                      className="flex-1 py-1.5 rounded-lg bg-[#241B14] border border-[#E5A93C]/40 text-[#F4BE52] font-bold"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => deletePaper(p.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#3A1614] border border-[#EF6B63]/40 text-[#FFD0CD] font-bold"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: STUDY NOTES MANAGER */}
      {!tabHandingOff && tab === "notes" && (
        <div className="space-y-4">
          <div className="espresso-card rounded-2xl p-4 flex flex-wrap gap-3 items-center justify-between">
            <div className="flex flex-wrap gap-2.5 items-center flex-1">
              <OriginSelect
                value={nSubject}
                onChange={setNSubject}
                className="w-40"
                options={[
                  { value: "All", label: "All Subjects" },
                  { value: "Physics", label: "Physics" },
                  { value: "Chemistry", label: "Chemistry" },
                  { value: "Mathematics", label: "Mathematics" },
                ]}
              />
              <SearchExpandInput
                value={nSearch}
                onChange={setNSearch}
                placeholder="Search note title or chapters..."
                collapsedLabel="Search Notes"
                expandedWidthClass="w-60 max-w-full"
              />
            </div>

            <MagneticButton
              type="button"
              strength={6}
              onClick={() => {
                setNForm({
                  subject: "Physics",
                  unit: "Class XI",
                  title: "",
                  chapters: "",
                  pages: "50",
                  drive_file_id: "",
                  pdf_url: "",
                });
                setNModalOpen(true);
              }}
              className="gradient-btn-brand px-4 py-2 rounded-xl text-xs font-extrabold"
            >
              + Add Study Note
            </MagneticButton>
          </div>

          {nLoading ? (
            <div className="espresso-card rounded-2xl p-6 text-xs text-[#AB9884]">
              Loading study notes...
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {notes.map((n) => (
                <div
                  key={n.id}
                  className="espresso-card rounded-2xl p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="px-2 py-0.5 rounded bg-[#E5A93C]/15 text-[#F4BE52] font-bold">
                        {n.subject} · {n.unit}
                      </span>
                      <span className="text-[#AB9884]">{n.pages} pages</span>
                    </div>
                    <h3 className="text-sm font-bold text-[#F6EFE6]">{n.title}</h3>
                    <p className="text-xs text-[#B8A592] mt-1 line-clamp-2">{n.chapters}</p>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-[#2B1F16] text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setNForm({
                          id: n.id,
                          subject: n.subject,
                          unit: n.unit,
                          title: n.title,
                          chapters: n.chapters,
                          pages: String(n.pages),
                          drive_file_id: n.drive_file_id,
                          pdf_url: n.pdf_url,
                        });
                        setNModalOpen(true);
                      }}
                      className="flex-1 py-1.5 rounded-lg bg-[#241B14] border border-[#E5A93C]/40 text-[#F4BE52] font-bold"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteNote(n.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#3A1614] border border-[#EF6B63]/40 text-[#FFD0CD] font-bold"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: USERS & ROLES MANAGER */}
      {!tabHandingOff && tab === "users" && (
        <div className="space-y-4">
          <div className="espresso-card rounded-2xl p-4 flex flex-wrap gap-3 items-center justify-between">
            <div className="flex flex-wrap gap-2.5 items-center flex-1">
              <OriginSelect
                value={uRole}
                onChange={setURole}
                className="w-40"
                options={[
                  { value: "ALL", label: "All Roles" },
                  { value: "student", label: "Students Only" },
                  { value: "admin", label: "Admins Only" },
                ]}
              />
              <SearchExpandInput
                value={uSearch}
                onChange={setUSearch}
                placeholder="Search name or email..."
                collapsedLabel="Search Users"
                expandedWidthClass="w-60 max-w-full"
              />
            </div>

            <MagneticButton
              type="button"
              strength={6}
              onClick={() => setUModalOpen(true)}
              className="gradient-btn-brand px-4 py-2 rounded-xl text-xs font-extrabold"
            >
              + Create User
            </MagneticButton>
          </div>

          <div className="espresso-card rounded-2xl p-4 overflow-x-auto">
            {uLoading ? (
              <div className="text-xs text-[#AB9884] p-2">Loading users...</div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="text-[#AB9884] border-b border-[#36271C]">
                  <tr>
                    <th className="py-2 pr-3">User (Click for Profile)</th>
                    <th className="py-2 pr-3">Role</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Tests</th>
                    <th className="py-2 pr-3">Accuracy</th>
                    <th className="py-2 pr-3">Last Login</th>
                    <th className="py-2 text-right">Manage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2B1F16]">
                  {users.map((u) => {
                    const isSelf = u.id === currentAdminId;
                    return (
                      <tr key={u.id}>
                        <td className="py-3 pr-3">
                          <button
                            type="button"
                            onClick={() => setSelectedStudentId(u.id)}
                            className="text-left group flex items-center gap-2.5"
                          >
                            <UserAvatar
                              name={u.name}
                              avatarUrl={u.avatar_url}
                              size="sm"
                              className="ring-1 ring-[#E5A93C]/30"
                            />
                            <div>
                              <div className="font-bold text-[#F4BE52] group-hover:underline">
                                {u.name}{" "}
                                {u.student_uid && (
                                  <span className="ml-1 px-1.5 py-0.5 rounded bg-[#241B14] border border-[#E5A93C]/30 font-mono text-[10px] text-[#F4BE52]">
                                    {u.student_uid}
                                  </span>
                                )}
                                {isSelf && (
                                  <span className="ml-1 text-[10px] text-[#38C993]">(You)</span>
                                )}
                              </div>
                              <div className="text-[11px] text-[#8E7C6A]">
                                {u.email} · {u.target_exam}
                              </div>
                            </div>
                          </button>
                        </td>
                        <td className="py-3 pr-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                              u.role === "admin"
                                ? "bg-[#E5A93C]/20 text-[#F4BE52]"
                                : "bg-[#241B14] text-[#D9C7B4]"
                            }`}
                          >
                            {u.role}
                          </span>
                        </td>
                        <td className="py-3 pr-3">
                          <span
                            className={`font-bold ${
                              u.is_active ? "text-[#38C993]" : "text-[#EF6B63]"
                            }`}
                          >
                            {u.is_active ? "Active" : "Deactivated"}
                          </span>
                        </td>
                        <td className="py-3 pr-3 whitespace-nowrap">
                          <span>
                            {u.completedCount}/{u.sessionsCount}
                          </span>
                          {(u.deletedSessionsCount ?? 0) > 0 && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#3A1614] text-[10px] font-bold text-[#FFD0CD]">
                              {u.deletedSessionsCount} del
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-3">{u.avgAccuracy}%</td>
                        <td className="py-3 pr-3 whitespace-nowrap text-[#8E7C6A]">
                          <div>
                            {u.last_login_at ? formatAdminDateTime(u.last_login_at) : "Never"}
                          </div>
                          {(u.loginCount ?? 0) > 0 && (
                            <div className="text-[10px] text-[#7B6958]">
                              {u.loginCount} login{u.loginCount === 1 ? "" : "s"}
                            </div>
                          )}
                        </td>
                        <td className="py-3 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setSelectedStudentId(u.id)}
                            className="px-2.5 py-1 rounded bg-[#E5A93C]/15 border border-[#E5A93C]/50 text-[#F4BE52] font-bold"
                          >
                            Details &amp; Reports
                          </button>
                          {!isSelf && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  updateUserPatch(u.id, {
                                    role: u.role === "admin" ? "student" : "admin",
                                  })
                                }
                                className="px-2.5 py-1 rounded bg-[#241B14] border border-[#3E2D20] text-[#F4BE52] font-semibold"
                              >
                                {u.role === "admin" ? "Make Student" : "Make Admin"}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateUserPatch(u.id, { is_active: !u.is_active })
                                }
                                className="px-2.5 py-1 rounded bg-[#241B14] border border-[#3E2D20] text-[#D9C7B4] font-semibold"
                              >
                                {u.is_active ? "Suspend" : "Activate"}
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setResetPwTarget(u);
                              setResetPwValue("");
                            }}
                            className="px-2.5 py-1 rounded bg-[#241B14] border border-[#3E2D20] text-[#F6EFE6] font-semibold"
                          >
                            Reset PW
                          </button>
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => deleteUser(u)}
                              className="px-2.5 py-1 rounded bg-[#3A1614] border border-[#EF6B63]/40 text-[#FFD0CD] font-semibold"
                            >
                              Delete
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* MODAL: ADD/EDIT QUESTION WITH LIVE KATEX PREVIEW */}
      {qModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={saveQuestion}
            className="espresso-card rounded-3xl p-6 w-full max-w-4xl max-h-[90vh] overflow-y-auto space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#36271C] pb-3">
              <h2 className="text-lg font-extrabold text-[#F6EFE6]">
                {qForm.id ? `Edit Question #${qForm.id}` : "Create New Question"}
              </h2>
              <button
                type="button"
                onClick={() => setQModalOpen(false)}
                className="px-3 py-1 rounded-lg bg-[#241B14] text-xs font-bold text-[#AB9884]"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#AB9884] mb-1">Subject</label>
                <OriginSelect
                  value={qForm.subject}
                  onChange={(v) => setQForm((s) => ({ ...s, subject: v as Subject }))}
                  options={[
                    { value: "Physics", label: "Physics" },
                    { value: "Chemistry", label: "Chemistry" },
                    { value: "Mathematics", label: "Mathematics" },
                  ]}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#AB9884] mb-1">Difficulty</label>
                <OriginSelect
                  value={qForm.difficulty}
                  onChange={(v) => setQForm((s) => ({ ...s, difficulty: v as Difficulty }))}
                  options={[
                    { value: "Easy", label: "Easy" },
                    { value: "Medium", label: "Medium" },
                    { value: "Hard", label: "Hard" },
                  ]}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#AB9884] mb-1">Type</label>
                <OriginSelect
                  value={qForm.type}
                  onChange={(v) => setQForm((s) => ({ ...s, type: v as QuestionType }))}
                  options={[
                    { value: "MCQ", label: "MCQ" },
                    { value: "NUMERICAL", label: "Numerical" },
                  ]}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#AB9884] mb-1">Year</label>
                <input
                  type="number"
                  min={2002}
                  max={2026}
                  value={qForm.year}
                  onChange={(e) => setQForm((s) => ({ ...s, year: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs text-[#F6EFE6]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#AB9884] mb-1">Chapter</label>
                <input
                  required
                  value={qForm.chapter}
                  onChange={(e) => setQForm((s) => ({ ...s, chapter: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs text-[#F6EFE6]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#AB9884] mb-1">Topic</label>
                <input
                  required
                  value={qForm.topic}
                  onChange={(e) => setQForm((s) => ({ ...s, topic: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs text-[#F6EFE6]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#AB9884] mb-1">Shift / Tag</label>
                <input
                  value={qForm.shift}
                  onChange={(e) => setQForm((s) => ({ ...s, shift: e.target.value }))}
                  placeholder="e.g. Jan 22 Shift 1"
                  className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs text-[#F6EFE6]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-bold text-[#AB9884] mb-1">
                  Question Text (supports $...$ / $$...$$ LaTeX)
                </label>
                <textarea
                  required
                  rows={4}
                  value={qForm.question_text}
                  onChange={(e) => setQForm((s) => ({ ...s, question_text: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs font-mono text-[#F6EFE6]"
                />
              </div>
              <div className="rounded-xl bg-[#120D09] border border-[#36271C] p-3">
                <div className="text-[11px] font-bold text-[#F4BE52] mb-1.5">
                  Live KaTeX Preview
                </div>
                <div className="text-xs text-[#F6EFE6] leading-relaxed">
                  {qForm.question_text ? (
                    <MathText text={qForm.question_text} />
                  ) : (
                    <span className="text-[#7B6958]">Preview will appear here...</span>
                  )}
                </div>
              </div>
            </div>

            {qForm.type === "MCQ" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(["optA", "optB", "optC", "optD"] as const).map((key, idx) => (
                  <div key={key}>
                    <label className="block text-[11px] font-bold text-[#AB9884] mb-1">
                      Option {idx + 1}
                    </label>
                    <input
                      required
                      value={qForm[key]}
                      onChange={(e) => setQForm((s) => ({ ...s, [key]: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs text-[#F6EFE6]"
                    />
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#AB9884] mb-1">
                  Correct Answer {qForm.type === "MCQ" ? "(0, 1, 2, or 3)" : "(numeric value)"}
                </label>
                <input
                  required
                  value={qForm.correct_answer}
                  onChange={(e) => setQForm((s) => ({ ...s, correct_answer: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs text-[#F6EFE6]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#AB9884] mb-1">
                  Formula Hint (optional)
                </label>
                <input
                  value={qForm.formula_hint}
                  onChange={(e) => setQForm((s) => ({ ...s, formula_hint: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs text-[#F6EFE6]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-bold text-[#AB9884] mb-1">
                  Solution Steps (LaTeX)
                </label>
                <textarea
                  required
                  rows={4}
                  value={qForm.solution_steps}
                  onChange={(e) => setQForm((s) => ({ ...s, solution_steps: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs font-mono text-[#F6EFE6]"
                />
              </div>
              <div className="rounded-xl bg-[#120D09] border border-[#36271C] p-3">
                <div className="text-[11px] font-bold text-[#38C993] mb-1.5">
                  Solution KaTeX Preview
                </div>
                <div className="text-xs text-[#F6EFE6] leading-relaxed">
                  {qForm.solution_steps ? (
                    <MathText text={qForm.solution_steps} />
                  ) : (
                    <span className="text-[#7B6958]">Solution preview...</span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setQModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#241B14] text-xs font-bold text-[#AB9884]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={qSaving}
                className="gradient-btn-brand px-5 py-2 rounded-xl text-xs font-extrabold disabled:opacity-60"
              >
                {qSaving ? "Saving..." : qForm.id ? "Save Changes" : "Create Question"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: BULK JSON IMPORT */}
      {bulkOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={submitBulkImport}
            className="espresso-card rounded-3xl p-6 w-full max-w-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[#F6EFE6]">Bulk Import Questions (JSON)</h2>
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="px-3 py-1 rounded-lg bg-[#241B14] text-xs font-bold text-[#AB9884]"
              >
                Close
              </button>
            </div>
            <textarea
              required
              rows={10}
              value={bulkJson}
              onChange={(e) => setBulkJson(e.target.value)}
              placeholder='[{"subject":"Physics","chapter":"Electrostatics","topic":"Gauss Law","difficulty":"Medium","type":"MCQ","year":2025,"question_text":"...","options":["A","B","C","D"],"correct_answer":"0","solution_steps":"..."}]'
              className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs font-mono text-[#F6EFE6]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#241B14] text-xs font-bold text-[#AB9884]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={bulkSaving}
                className="gradient-btn-brand px-5 py-2 rounded-xl text-xs font-extrabold disabled:opacity-60"
              >
                {bulkSaving ? "Importing..." : "Import to Database"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ADD/EDIT PYQ PAPER */}
      {pModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={savePaper}
            className="espresso-card rounded-3xl p-6 w-full max-w-lg space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[#F6EFE6]">
                {pForm.id ? "Edit PYQ Paper" : "Add PYQ Paper"}
              </h2>
              <button
                type="button"
                onClick={() => setPModalOpen(false)}
                className="px-3 py-1 rounded-lg bg-[#241B14] text-xs font-bold text-[#AB9884]"
              >
                Close
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#AB9884] mb-1">Year</label>
                <input
                  required
                  type="number"
                  min={2002}
                  max={2026}
                  value={pForm.year}
                  onChange={(e) => setPForm((s) => ({ ...s, year: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs text-[#F6EFE6]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#AB9884] mb-1">Exam</label>
                <input
                  required
                  value={pForm.exam_name}
                  onChange={(e) => setPForm((s) => ({ ...s, exam_name: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs text-[#F6EFE6]"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#AB9884] mb-1">Paper Title</label>
              <input
                required
                value={pForm.title}
                onChange={(e) => setPForm((s) => ({ ...s, title: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs text-[#F6EFE6]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#AB9884] mb-1">
                Session / Mode
              </label>
              <input
                required
                value={pForm.session_or_mode}
                onChange={(e) => setPForm((s) => ({ ...s, session_or_mode: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs text-[#F6EFE6]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#AB9884] mb-1">PDF URL</label>
              <input
                required
                type="url"
                value={pForm.pdf_url}
                onChange={(e) => setPForm((s) => ({ ...s, pdf_url: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs text-[#F6EFE6]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#AB9884] mb-1">
                Drive / Storage File ID
              </label>
              <input
                required
                value={pForm.drive_file_id}
                onChange={(e) => setPForm((s) => ({ ...s, drive_file_id: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs text-[#F6EFE6]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="submit"
                disabled={pSaving}
                className="gradient-btn-brand px-5 py-2 rounded-xl text-xs font-extrabold disabled:opacity-60"
              >
                {pSaving ? "Saving..." : "Save Paper"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ADD/EDIT STUDY NOTE */}
      {nModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={saveNote}
            className="espresso-card rounded-3xl p-6 w-full max-w-lg space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[#F6EFE6]">
                {nForm.id ? "Edit Study Note" : "Add Study Note"}
              </h2>
              <button
                type="button"
                onClick={() => setNModalOpen(false)}
                className="px-3 py-1 rounded-lg bg-[#241B14] text-xs font-bold text-[#AB9884]"
              >
                Close
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#AB9884] mb-1">Subject</label>
                <OriginSelect
                  value={nForm.subject}
                  onChange={(v) => setNForm((s) => ({ ...s, subject: v as Subject }))}
                  options={[
                    { value: "Physics", label: "Physics" },
                    { value: "Chemistry", label: "Chemistry" },
                    { value: "Mathematics", label: "Mathematics" },
                  ]}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#AB9884] mb-1">Unit</label>
                <input
                  required
                  value={nForm.unit}
                  onChange={(e) => setNForm((s) => ({ ...s, unit: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs text-[#F6EFE6]"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block text-[11px] font-bold text-[#AB9884] mb-1">Title</label>
                <input
                  required
                  value={nForm.title}
                  onChange={(e) => setNForm((s) => ({ ...s, title: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs text-[#F6EFE6]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#AB9884] mb-1">Pages</label>
                <input
                  required
                  type="number"
                  min={1}
                  value={nForm.pages}
                  onChange={(e) => setNForm((s) => ({ ...s, pages: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs text-[#F6EFE6]"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#AB9884] mb-1">
                Chapters Covered
              </label>
              <textarea
                required
                rows={3}
                value={nForm.chapters}
                onChange={(e) => setNForm((s) => ({ ...s, chapters: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs text-[#F6EFE6]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#AB9884] mb-1">PDF URL</label>
              <input
                required
                type="url"
                value={nForm.pdf_url}
                onChange={(e) => setNForm((s) => ({ ...s, pdf_url: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs text-[#F6EFE6]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#AB9884] mb-1">
                Drive File ID
              </label>
              <input
                required
                value={nForm.drive_file_id}
                onChange={(e) => setNForm((s) => ({ ...s, drive_file_id: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs text-[#F6EFE6]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="submit"
                disabled={nSaving}
                className="gradient-btn-brand px-5 py-2 rounded-xl text-xs font-extrabold disabled:opacity-60"
              >
                {nSaving ? "Saving..." : "Save Note"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: CREATE USER */}
      {uModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={createUser}
            className="espresso-card rounded-3xl p-6 w-full max-w-md space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[#F6EFE6]">Create User Account</h2>
              <button
                type="button"
                onClick={() => setUModalOpen(false)}
                className="px-3 py-1 rounded-lg bg-[#241B14] text-xs font-bold text-[#AB9884]"
              >
                Close
              </button>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#AB9884] mb-1">Name</label>
              <input
                required
                value={uForm.name}
                onChange={(e) => setUForm((s) => ({ ...s, name: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs text-[#F6EFE6]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#AB9884] mb-1">Email</label>
              <input
                required
                type="email"
                value={uForm.email}
                onChange={(e) => setUForm((s) => ({ ...s, email: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs text-[#F6EFE6]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#AB9884] mb-1">Password</label>
              <PasswordInput
                required
                minLength={6}
                value={uForm.password}
                onChange={(e) => setUForm((s) => ({ ...s, password: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs text-[#F6EFE6]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#AB9884] mb-1">Role</label>
                <OriginSelect
                  value={uForm.role}
                  onChange={(v) => setUForm((s) => ({ ...s, role: v as UserRole }))}
                  options={[
                    { value: "student", label: "Student" },
                    { value: "admin", label: "Admin" },
                  ]}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#AB9884] mb-1">
                  Target Exam
                </label>
                <input
                  required
                  value={uForm.target_exam}
                  onChange={(e) => setUForm((s) => ({ ...s, target_exam: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs text-[#F6EFE6]"
                />
              </div>
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={uSaving}
                className="gradient-btn-brand px-5 py-2 rounded-xl text-xs font-extrabold disabled:opacity-60"
              >
                {uSaving ? "Creating..." : "Create User"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: RESET USER PASSWORD */}
      {resetPwTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await updateUserPatch(resetPwTarget.id, { new_password: resetPwValue });
              setResetPwTarget(null);
            }}
            className="espresso-card rounded-3xl p-6 w-full max-w-sm space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-[#F6EFE6]">Reset Password</h2>
              <button
                type="button"
                onClick={() => setResetPwTarget(null)}
                className="px-2.5 py-1 rounded-lg bg-[#241B14] text-xs font-bold text-[#AB9884]"
              >
                Close
              </button>
            </div>
            <p className="text-xs text-[#AB9884]">
              Setting new password for <strong className="text-[#F6EFE6]">{resetPwTarget.email}</strong>
            </p>
            <PasswordInput
              required
              minLength={6}
              value={resetPwValue}
              onChange={(e) => setResetPwValue(e.target.value)}
              placeholder="New password (min 6 chars)"
              className="w-full px-3 py-2 rounded-xl bg-[#120D09] border border-[#3E2D20] text-xs text-[#F6EFE6]"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                className="gradient-btn-brand px-4 py-2 rounded-xl text-xs font-extrabold"
              >
                Update Password
              </button>
            </div>
          </form>
        </div>
      )}

      <AdminStudentModal
        studentId={selectedStudentId}
        onClose={() => setSelectedStudentId(null)}
        onInspectSession={(sessionId) => setInspectSessionId(sessionId)}
      />

      <AdminSessionModal
        sessionId={inspectSessionId}
        onClose={() => setInspectSessionId(null)}
        onOpenStudent={(userId) => setSelectedStudentId(userId)}
      />
    </div>
  );
}
