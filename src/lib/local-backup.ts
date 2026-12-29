import type { Question, SessionAttempt, Subject, TestSession } from "@/types";

export const BACKUP_STORAGE_KEY = "jee_personal_backup_v1";

export interface BackupAttemptRecord {
  id?: number;
  session_id?: number;
  question_id?: number;
  question_text?: string;
  question_order: number;
  user_answer?: string | null;
  is_correct?: number | boolean | null;
  is_marked_review?: number | boolean;
  is_visited?: number | boolean;
  marks_awarded?: number;
  time_spent_sec?: number;
  updated_at?: string;
  question?: Question;
}

export interface BackupSessionRecord {
  id?: number;
  mode: "PRACTICE" | "MOCK";
  title: string;
  subjects_json: string;
  difficulties_json: string;
  chapters_json: string;
  question_types_json: string;
  total_questions: number;
  time_limit_sec: number;
  time_taken_sec: number;
  positive_marks: number;
  negative_marks: number;
  status: "IN_PROGRESS" | "COMPLETED";
  score: number;
  max_score: number;
  correct_count: number;
  wrong_count: number;
  unattempted_count: number;
  accuracy: number;
  started_at: string;
  completed_at?: string | null;
  attempts: BackupAttemptRecord[];
}

export interface PersonalBackupPayload {
  version: number;
  profileName?: string;
  exportedAt: string;
  sessions: BackupSessionRecord[];
  bookmarks: unknown[];
}

export function readBrowserBackup(): PersonalBackupPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(BACKUP_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersonalBackupPayload;
    if (!Array.isArray(parsed?.sessions)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function upsertSessionInBrowserBackup(record: BackupSessionRecord): void {
  if (typeof window === "undefined") return;
  try {
    const current = readBrowserBackup() ?? {
      version: 1,
      exportedAt: new Date().toISOString(),
      sessions: [],
      bookmarks: [],
    };
    const filtered = current.sessions.filter(
      (s) =>
        !(s.id && record.id && s.id === record.id) &&
        !(s.title === record.title && s.started_at === record.started_at)
    );
    filtered.push(record);
    current.sessions = filtered;
    current.exportedAt = new Date().toISOString();
    localStorage.setItem(BACKUP_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}

export function findSessionInBrowserBackup(sessionId: number): {
  session: TestSession;
  attempts: SessionAttempt[];
  omrDetails: {
    label?: string;
    paperId?: number;
    pdfUrl?: string;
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
  } | null;
} | null {
  const backup = readBrowserBackup();
  if (!backup) return null;
  const match = backup.sessions.find((s) => Number(s.id) === sessionId);
  if (!match) return null;

  let rawChapters: unknown = [];
  try {
    rawChapters = JSON.parse(match.chapters_json);
  } catch {
    rawChapters = [];
  }

  const omrDetails =
    rawChapters && typeof rawChapters === "object" && !Array.isArray(rawChapters)
      ? (rawChapters as {
          label?: string;
          paperId?: number;
          pdfUrl?: string;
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
        })
      : null;

  const session: TestSession = {
    id: Number(match.id ?? sessionId),
    user_id: 0,
    mode: match.mode,
    title: match.title,
    subjects: JSON.parse(match.subjects_json || "[]"),
    difficulties: JSON.parse(match.difficulties_json || "[]"),
    chapters: Array.isArray(rawChapters) ? (rawChapters as string[]) : [],
    question_types: JSON.parse(match.question_types_json || "[]"),
    total_questions: Number(match.total_questions),
    time_limit_sec: Number(match.time_limit_sec),
    time_taken_sec: Number(match.time_taken_sec),
    positive_marks: Number(match.positive_marks),
    negative_marks: Number(match.negative_marks),
    status: match.status,
    score: Number(match.score),
    max_score: Number(match.max_score),
    correct_count: Number(match.correct_count),
    wrong_count: Number(match.wrong_count),
    unattempted_count: Number(match.unattempted_count),
    accuracy: Number(match.accuracy),
    started_at: match.started_at,
    completed_at: match.completed_at ?? null,
  };

  const attempts: SessionAttempt[] = (match.attempts ?? [])
    .filter((a) => Boolean(a.question))
    .map((a, idx) => ({
      id: Number(a.id ?? idx + 1),
      session_id: session.id,
      question_id: Number(a.question_id ?? a.question?.id ?? 0),
      question_order: Number(a.question_order),
      user_answer: a.user_answer ?? null,
      is_correct:
        a.is_correct === null || a.is_correct === undefined ? null : Boolean(a.is_correct),
      is_marked_review: Boolean(a.is_marked_review),
      is_visited: Boolean(a.is_visited),
      marks_awarded: Number(a.marks_awarded ?? 0),
      time_spent_sec: Number(a.time_spent_sec ?? 0),
      question: a.question,
    }));

  return { session, attempts, omrDetails };
}

export async function syncBackupToBrowser(): Promise<PersonalBackupPayload | null> {
  if (typeof window === "undefined") return null;
  try {
    const res = await fetch("/api/reports/backup");
    if (!res.ok) return null;
    const data = (await res.json()) as PersonalBackupPayload;
    if (Array.isArray(data.sessions)) {
      localStorage.setItem(BACKUP_STORAGE_KEY, JSON.stringify(data));
      return data;
    }
    return null;
  } catch {
    return null;
  }
}

export async function restoreBackupToServer(payload: PersonalBackupPayload): Promise<{
  restoredSessions: number;
  skippedSessions: number;
  restoredBookmarks: number;
} | null> {
  try {
    const res = await fetch("/api/reports/backup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessions: payload.sessions ?? [],
        bookmarks: payload.bookmarks ?? [],
      }),
    });
    if (!res.ok) return null;
    return (await res.json()) as {
      restoredSessions: number;
      skippedSessions: number;
      restoredBookmarks: number;
    };
  } catch {
    return null;
  }
}
