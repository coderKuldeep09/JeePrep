export const BACKUP_STORAGE_KEY = "jee_personal_backup_v1";

export interface PersonalBackupPayload {
  version: number;
  profileName?: string;
  exportedAt: string;
  sessions: unknown[];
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
