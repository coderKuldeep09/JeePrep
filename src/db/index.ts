import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync as SqliteDatabaseSync } from "node:sqlite";
import { Pool, type PoolClient } from "pg";

export interface DbClient {
  isPostgres: boolean;
  queryAll<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | undefined>;
  execute(sql: string, params?: unknown[]): Promise<{ changes: number; lastInsertRowid?: number }>;
  insertAndGetId(sql: string, params?: unknown[]): Promise<number>;
  transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T>;
}

declare global {
  // eslint-disable-next-line no-var
  var __jeePgPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __jeeSqliteDb: SqliteDatabaseSync | undefined;
  // eslint-disable-next-line no-var
  var __jeeSchemaInitPromise: Promise<void> | undefined;
}

const PG_SCHEMA = "jeeprep";
const JEE_TABLES =
  "users|questions|pyq_papers|study_notes|test_sessions|session_attempts|bookmarks|admin_audit_logs|user_logins|app_settings|login_otps|signup_otps";
const PG_TABLE_QUALIFY_RE = new RegExp(
  `(\\b(?:FROM|JOIN|INTO|UPDATE|REFERENCES)\\s+)(?!${PG_SCHEMA}\\.)(${JEE_TABLES})\\b`,
  "gi"
);

function getPostgresUrl(): string | undefined {
  const raw =
    process.env.DATABASE_URL_POOLED ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    undefined;
  if (!raw) return undefined;
  // On serverless (Vercel), switch Supabase Shared Session Pooler (:5432, pool_size=15)
  // to Transaction Pooler (:6543) to eliminate EMAXCONNSESSION connection exhaustion.
  if (process.env.VERCEL && /pooler\.supabase\.com:5432\b/i.test(raw)) {
    return raw.replace(/(pooler\.supabase\.com):5432\b/i, "$1:6543");
  }
  return raw;
}

/** Rewrite `?` placeholders to `$1..$n` and scope unqualified JEEPrep tables to `jeeprep.*`. */
function toPgSql(sql: string): string {
  let idx = 0;
  const withSchema = sql.replace(PG_TABLE_QUALIFY_RE, `$1${PG_SCHEMA}.$2`);
  return withSchema.replace(/\?/g, () => `$${++idx}`);
}

function isTransientPgPoolError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = "code" in err ? String((err as { code?: unknown }).code) : "";
  const msg = "message" in err ? String((err as { message?: unknown }).message) : "";
  return (
    code === "XX000" ||
    code === "53300" ||
    /MaxClientsInSessionMode|max clients reached|too many clients/i.test(msg)
  );
}

async function queryWithRetry<T>(fn: () => Promise<T>, maxRetries = 3): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      if (attempt < maxRetries && isTransientPgPoolError(err)) {
        attempt++;
        await new Promise((r) => setTimeout(r, 120 * attempt));
        continue;
      }
      throw err;
    }
  }
}

function makePgClient(executor: Pool | PoolClient, pool: Pool): DbClient {
  const isTxConn = executor !== pool;
  const exec = <T>(fn: () => Promise<T>) => (isTxConn ? fn() : queryWithRetry(fn));
  const client: DbClient = {
    isPostgres: true,
    async queryAll<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      const res = await exec(() => executor.query(toPgSql(sql), params));
      return res.rows as T[];
    },
    async queryOne<T = Record<string, unknown>>(
      sql: string,
      params: unknown[] = []
    ): Promise<T | undefined> {
      const res = await exec(() => executor.query(toPgSql(sql), params));
      return (res.rows[0] as T | undefined) ?? undefined;
    },
    async execute(sql: string, params: unknown[] = []) {
      const res = await exec(() => executor.query(toPgSql(sql), params));
      return { changes: res.rowCount ?? 0 };
    },
    async insertAndGetId(sql: string, params: unknown[] = []): Promise<number> {
      const pgSql = toPgSql(sql).replace(/;\s*$/, "") + " RETURNING id";
      const res = await exec(() => executor.query(pgSql, params));
      return Number(res.rows[0]?.id ?? 0);
    },
    async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      const conn = await queryWithRetry(() => pool.connect());
      try {
        await conn.query("BEGIN");
        await conn.query(`SET LOCAL search_path TO ${PG_SCHEMA}, public`);
        const txClient = makePgClient(conn, pool);
        const result = await fn(txClient);
        await conn.query("COMMIT");
        return result;
      } catch (err) {
        await conn.query("ROLLBACK").catch(() => {});
        throw err;
      } finally {
        conn.release();
      }
    },
  };
  return client;
}

function getSqliteInstance(): SqliteDatabaseSync {
  if (!global.__jeeSqliteDb) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { DatabaseSync } = require("node:sqlite") as typeof import("node:sqlite");
    const isReadOnlyEnv = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
    const dataDir = isReadOnlyEnv ? "/tmp/jee-data" : path.join(process.cwd(), "data");
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    const dbPath = path.join(dataDir, "jee.db");
    const db = new DatabaseSync(dbPath);
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA foreign_keys = ON;");
    global.__jeeSqliteDb = db;
  }
  return global.__jeeSqliteDb;
}

function makeSqliteClient(db: SqliteDatabaseSync): DbClient {
  const client: DbClient = {
    isPostgres: false,
    async queryAll<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rows = db.prepare(sql).all(...(params as any[]));
      return rows.map((r) => ({ ...r })) as T[];
    },
    async queryOne<T = Record<string, unknown>>(
      sql: string,
      params: unknown[] = []
    ): Promise<T | undefined> {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const row = db.prepare(sql).get(...(params as any[]));
      return row ? ({ ...row } as T) : undefined;
    },
    async execute(sql: string, params: unknown[] = []) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const res = db.prepare(sql).run(...(params as any[]));
      return {
        changes: Number(res.changes ?? 0),
        lastInsertRowid: Number(res.lastInsertRowid ?? 0),
      };
    },
    async insertAndGetId(sql: string, params: unknown[] = []): Promise<number> {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const res = db.prepare(sql).run(...(params as any[]));
      return Number(res.lastInsertRowid ?? 0);
    },
    async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      db.exec("BEGIN IMMEDIATE");
      try {
        const result = await fn(client);
        db.exec("COMMIT");
        return result;
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    },
  };
  return client;
}

async function initPostgresSchema(pool: Pool): Promise<void> {
  // Fast read-only probe so warm/new serverless Lambdas skip heavyweight DDL & locks once initialized
  try {
    const check = await queryWithRetry(() =>
      pool.query(`
      SELECT
        to_regclass('${PG_SCHEMA}.users') IS NOT NULL AS has_users,
        to_regclass('${PG_SCHEMA}.user_logins') IS NOT NULL AS has_logins,
        to_regclass('${PG_SCHEMA}.login_otps') IS NOT NULL AS has_login_otps,
        to_regclass('${PG_SCHEMA}.signup_otps') IS NOT NULL AS has_signup_otps,
        EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = '${PG_SCHEMA}'
            AND table_name = 'test_sessions'
            AND column_name = 'user_deleted'
        ) AS has_soft_del,
        EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = '${PG_SCHEMA}'
            AND table_name = 'users'
            AND column_name = 'student_uid'
        ) AS has_student_uid,
        EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = '${PG_SCHEMA}'
            AND table_name = 'users'
            AND column_name = 'share_reports'
        ) AS has_share_reports,
        EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = '${PG_SCHEMA}'
            AND table_name = 'users'
            AND column_name = 'avatar_url'
        ) AS has_avatar_url
    `)
    );
    const row = check.rows[0] as
      | {
          has_users?: boolean;
          has_logins?: boolean;
          has_login_otps?: boolean;
          has_signup_otps?: boolean;
          has_soft_del?: boolean;
          has_student_uid?: boolean;
          has_share_reports?: boolean;
          has_avatar_url?: boolean;
        }
      | undefined;
    if (
      row?.has_users &&
      row?.has_logins &&
      row?.has_login_otps &&
      row?.has_signup_otps &&
      row?.has_soft_del &&
      row?.has_student_uid &&
      row?.has_share_reports &&
      row?.has_avatar_url
    ) {
      return;
    }
  } catch {
    // Proceed to full schema creation if schema does not exist yet
  }

  await pool.query(`
    CREATE SCHEMA IF NOT EXISTS ${PG_SCHEMA};
    REVOKE ALL ON SCHEMA ${PG_SCHEMA} FROM PUBLIC;

    CREATE TABLE IF NOT EXISTS ${PG_SCHEMA}.users (
      id SERIAL PRIMARY KEY,
      student_uid TEXT UNIQUE,
      avatar_url TEXT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
      is_active INTEGER NOT NULL DEFAULT 1,
      share_reports INTEGER NOT NULL DEFAULT 1,
      target_exam TEXT NOT NULL DEFAULT 'JEE Main 2027',
      created_at TEXT NOT NULL,
      last_login_at TEXT
    );

    ALTER TABLE ${PG_SCHEMA}.users ADD COLUMN IF NOT EXISTS student_uid TEXT;
    ALTER TABLE ${PG_SCHEMA}.users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
    ALTER TABLE ${PG_SCHEMA}.users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'student';
    ALTER TABLE ${PG_SCHEMA}.users ADD COLUMN IF NOT EXISTS is_active INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE ${PG_SCHEMA}.users ADD COLUMN IF NOT EXISTS share_reports INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE ${PG_SCHEMA}.users ADD COLUMN IF NOT EXISTS last_login_at TEXT;

    CREATE INDEX IF NOT EXISTS idx_jeeprep_users_role ON ${PG_SCHEMA}.users(role);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_jeeprep_users_student_uid ON ${PG_SCHEMA}.users(student_uid);

    CREATE TABLE IF NOT EXISTS ${PG_SCHEMA}.questions (
      id SERIAL PRIMARY KEY,
      subject TEXT NOT NULL CHECK(subject IN ('Physics', 'Chemistry', 'Mathematics')),
      chapter TEXT NOT NULL,
      topic TEXT NOT NULL,
      difficulty TEXT NOT NULL CHECK(difficulty IN ('Easy', 'Medium', 'Hard')),
      type TEXT NOT NULL CHECK(type IN ('MCQ', 'NUMERICAL')),
      year INTEGER,
      shift TEXT,
      question_text TEXT NOT NULL,
      options_json TEXT,
      correct_answer TEXT NOT NULL,
      solution_steps TEXT NOT NULL,
      formula_hint TEXT,
      source TEXT NOT NULL DEFAULT 'JEE Main PYQ Bank',
      created_by INTEGER REFERENCES ${PG_SCHEMA}.users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT
    );

    ALTER TABLE ${PG_SCHEMA}.questions ADD COLUMN IF NOT EXISTS updated_at TEXT;

    CREATE INDEX IF NOT EXISTS idx_jeeprep_questions_subject ON ${PG_SCHEMA}.questions(subject);
    CREATE INDEX IF NOT EXISTS idx_jeeprep_questions_difficulty ON ${PG_SCHEMA}.questions(difficulty);
    CREATE INDEX IF NOT EXISTS idx_jeeprep_questions_chapter ON ${PG_SCHEMA}.questions(chapter);
    CREATE INDEX IF NOT EXISTS idx_jeeprep_questions_type ON ${PG_SCHEMA}.questions(type);
    CREATE INDEX IF NOT EXISTS idx_jeeprep_questions_year ON ${PG_SCHEMA}.questions(year);
    CREATE INDEX IF NOT EXISTS idx_jeeprep_questions_created_by ON ${PG_SCHEMA}.questions(created_by);

    CREATE TABLE IF NOT EXISTS ${PG_SCHEMA}.pyq_papers (
      id SERIAL PRIMARY KEY,
      year INTEGER NOT NULL,
      exam_name TEXT NOT NULL,
      title TEXT NOT NULL,
      session_or_mode TEXT NOT NULL,
      pdf_url TEXT NOT NULL UNIQUE,
      drive_file_id TEXT NOT NULL,
      gist_source TEXT NOT NULL DEFAULT 'https://gist.github.com/Alimammiya/d4279f7660aa6eca1fc873d81a4fdeaf'
    );

    CREATE INDEX IF NOT EXISTS idx_jeeprep_pyq_papers_year ON ${PG_SCHEMA}.pyq_papers(year);

    CREATE TABLE IF NOT EXISTS ${PG_SCHEMA}.study_notes (
      id SERIAL PRIMARY KEY,
      subject TEXT NOT NULL CHECK(subject IN ('Physics', 'Chemistry', 'Mathematics')),
      unit TEXT NOT NULL,
      title TEXT NOT NULL,
      chapters TEXT NOT NULL,
      pages INTEGER NOT NULL DEFAULT 1,
      drive_file_id TEXT NOT NULL,
      pdf_url TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_jeeprep_study_notes_subject ON ${PG_SCHEMA}.study_notes(subject);

    CREATE TABLE IF NOT EXISTS ${PG_SCHEMA}.test_sessions (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES ${PG_SCHEMA}.users(id) ON DELETE CASCADE,
      mode TEXT NOT NULL CHECK(mode IN ('PRACTICE', 'MOCK')),
      title TEXT NOT NULL,
      subjects_json TEXT NOT NULL,
      difficulties_json TEXT NOT NULL,
      chapters_json TEXT NOT NULL,
      question_types_json TEXT NOT NULL,
      total_questions INTEGER NOT NULL,
      time_limit_sec INTEGER NOT NULL DEFAULT 0,
      time_taken_sec INTEGER NOT NULL DEFAULT 0,
      positive_marks DOUBLE PRECISION NOT NULL DEFAULT 4,
      negative_marks DOUBLE PRECISION NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'IN_PROGRESS' CHECK(status IN ('IN_PROGRESS', 'COMPLETED')),
      score DOUBLE PRECISION NOT NULL DEFAULT 0,
      max_score DOUBLE PRECISION NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0,
      wrong_count INTEGER NOT NULL DEFAULT 0,
      unattempted_count INTEGER NOT NULL DEFAULT 0,
      accuracy DOUBLE PRECISION NOT NULL DEFAULT 0,
      started_at TEXT NOT NULL,
      completed_at TEXT,
      user_deleted INTEGER NOT NULL DEFAULT 0,
      user_deleted_at TEXT
    );

    ALTER TABLE ${PG_SCHEMA}.test_sessions ADD COLUMN IF NOT EXISTS user_deleted INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE ${PG_SCHEMA}.test_sessions ADD COLUMN IF NOT EXISTS user_deleted_at TEXT;

    CREATE INDEX IF NOT EXISTS idx_jeeprep_test_sessions_user ON ${PG_SCHEMA}.test_sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_jeeprep_test_sessions_mode ON ${PG_SCHEMA}.test_sessions(mode);
    CREATE INDEX IF NOT EXISTS idx_jeeprep_test_sessions_status ON ${PG_SCHEMA}.test_sessions(status);

    CREATE TABLE IF NOT EXISTS ${PG_SCHEMA}.session_attempts (
      id SERIAL PRIMARY KEY,
      session_id INTEGER NOT NULL REFERENCES ${PG_SCHEMA}.test_sessions(id) ON DELETE CASCADE,
      question_id INTEGER NOT NULL REFERENCES ${PG_SCHEMA}.questions(id) ON DELETE CASCADE,
      question_order INTEGER NOT NULL,
      user_answer TEXT,
      is_correct INTEGER,
      is_marked_review INTEGER NOT NULL DEFAULT 0,
      is_visited INTEGER NOT NULL DEFAULT 0,
      marks_awarded DOUBLE PRECISION NOT NULL DEFAULT 0,
      time_spent_sec INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      UNIQUE(session_id, question_id)
    );

    CREATE INDEX IF NOT EXISTS idx_jeeprep_session_attempts_session ON ${PG_SCHEMA}.session_attempts(session_id);
    CREATE INDEX IF NOT EXISTS idx_jeeprep_session_attempts_question ON ${PG_SCHEMA}.session_attempts(question_id);

    CREATE TABLE IF NOT EXISTS ${PG_SCHEMA}.bookmarks (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES ${PG_SCHEMA}.users(id) ON DELETE CASCADE,
      question_id INTEGER NOT NULL REFERENCES ${PG_SCHEMA}.questions(id) ON DELETE CASCADE,
      note TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(user_id, question_id)
    );

    CREATE INDEX IF NOT EXISTS idx_jeeprep_bookmarks_user ON ${PG_SCHEMA}.bookmarks(user_id);
    CREATE INDEX IF NOT EXISTS idx_jeeprep_bookmarks_question ON ${PG_SCHEMA}.bookmarks(question_id);

    CREATE TABLE IF NOT EXISTS ${PG_SCHEMA}.admin_audit_logs (
      id SERIAL PRIMARY KEY,
      admin_id INTEGER REFERENCES ${PG_SCHEMA}.users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_jeeprep_audit_created ON ${PG_SCHEMA}.admin_audit_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_jeeprep_audit_admin ON ${PG_SCHEMA}.admin_audit_logs(admin_id);

    CREATE TABLE IF NOT EXISTS ${PG_SCHEMA}.user_logins (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES ${PG_SCHEMA}.users(id) ON DELETE CASCADE,
      method TEXT NOT NULL DEFAULT 'password',
      ip_address TEXT,
      user_agent TEXT,
      logged_in_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_jeeprep_user_logins_user ON ${PG_SCHEMA}.user_logins(user_id);
    CREATE INDEX IF NOT EXISTS idx_jeeprep_user_logins_at ON ${PG_SCHEMA}.user_logins(logged_in_at DESC);

    CREATE TABLE IF NOT EXISTS ${PG_SCHEMA}.app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ${PG_SCHEMA}.login_otps (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES ${PG_SCHEMA}.users(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      otp_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      consumed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_jeeprep_login_otps_user ON ${PG_SCHEMA}.login_otps(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS ${PG_SCHEMA}.signup_otps (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      target_exam TEXT NOT NULL DEFAULT 'JEE Main 2027',
      otp_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      consumed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_jeeprep_signup_otps_email ON ${PG_SCHEMA}.signup_otps(email, created_at DESC);
  `);
}

function ensureSqliteColumn(
  db: SqliteDatabaseSync,
  table: string,
  column: string,
  definition: string
): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function initSqliteSchema(db: SqliteDatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_uid TEXT,
      avatar_url TEXT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'student' CHECK(role IN ('student', 'admin')),
      is_active INTEGER NOT NULL DEFAULT 1,
      share_reports INTEGER NOT NULL DEFAULT 1,
      target_exam TEXT NOT NULL DEFAULT 'JEE Main 2027',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject TEXT NOT NULL CHECK(subject IN ('Physics', 'Chemistry', 'Mathematics')),
      chapter TEXT NOT NULL,
      topic TEXT NOT NULL,
      difficulty TEXT NOT NULL CHECK(difficulty IN ('Easy', 'Medium', 'Hard')),
      type TEXT NOT NULL CHECK(type IN ('MCQ', 'NUMERICAL')),
      year INTEGER,
      shift TEXT,
      question_text TEXT NOT NULL,
      options_json TEXT,
      correct_answer TEXT NOT NULL,
      solution_steps TEXT NOT NULL,
      formula_hint TEXT,
      source TEXT NOT NULL DEFAULT 'JEE Main PYQ Bank',
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_questions_subject ON questions(subject);
    CREATE INDEX IF NOT EXISTS idx_questions_difficulty ON questions(difficulty);
    CREATE INDEX IF NOT EXISTS idx_questions_chapter ON questions(chapter);
    CREATE INDEX IF NOT EXISTS idx_questions_type ON questions(type);
    CREATE INDEX IF NOT EXISTS idx_questions_year ON questions(year);

    CREATE TABLE IF NOT EXISTS pyq_papers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      year INTEGER NOT NULL,
      exam_name TEXT NOT NULL,
      title TEXT NOT NULL,
      session_or_mode TEXT NOT NULL,
      pdf_url TEXT NOT NULL UNIQUE,
      drive_file_id TEXT NOT NULL,
      gist_source TEXT NOT NULL DEFAULT 'https://gist.github.com/Alimammiya/d4279f7660aa6eca1fc873d81a4fdeaf'
    );

    CREATE INDEX IF NOT EXISTS idx_pyq_papers_year ON pyq_papers(year);

    CREATE TABLE IF NOT EXISTS study_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject TEXT NOT NULL CHECK(subject IN ('Physics', 'Chemistry', 'Mathematics')),
      unit TEXT NOT NULL,
      title TEXT NOT NULL,
      chapters TEXT NOT NULL,
      pages INTEGER NOT NULL DEFAULT 1,
      drive_file_id TEXT NOT NULL,
      pdf_url TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_study_notes_subject ON study_notes(subject);

    CREATE TABLE IF NOT EXISTS test_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      mode TEXT NOT NULL CHECK(mode IN ('PRACTICE', 'MOCK')),
      title TEXT NOT NULL,
      subjects_json TEXT NOT NULL,
      difficulties_json TEXT NOT NULL,
      chapters_json TEXT NOT NULL,
      question_types_json TEXT NOT NULL,
      total_questions INTEGER NOT NULL,
      time_limit_sec INTEGER NOT NULL DEFAULT 0,
      time_taken_sec INTEGER NOT NULL DEFAULT 0,
      positive_marks REAL NOT NULL DEFAULT 4,
      negative_marks REAL NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'IN_PROGRESS' CHECK(status IN ('IN_PROGRESS', 'COMPLETED')),
      score REAL NOT NULL DEFAULT 0,
      max_score REAL NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0,
      wrong_count INTEGER NOT NULL DEFAULT 0,
      unattempted_count INTEGER NOT NULL DEFAULT 0,
      accuracy REAL NOT NULL DEFAULT 0,
      started_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT,
      user_deleted INTEGER NOT NULL DEFAULT 0,
      user_deleted_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_test_sessions_user ON test_sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_test_sessions_mode ON test_sessions(mode);
    CREATE INDEX IF NOT EXISTS idx_test_sessions_status ON test_sessions(status);

    CREATE TABLE IF NOT EXISTS session_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL,
      question_id INTEGER NOT NULL,
      question_order INTEGER NOT NULL,
      user_answer TEXT,
      is_correct INTEGER,
      is_marked_review INTEGER NOT NULL DEFAULT 0,
      is_visited INTEGER NOT NULL DEFAULT 0,
      marks_awarded REAL NOT NULL DEFAULT 0,
      time_spent_sec INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (session_id) REFERENCES test_sessions(id) ON DELETE CASCADE,
      FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
      UNIQUE(session_id, question_id)
    );

    CREATE INDEX IF NOT EXISTS idx_session_attempts_session ON session_attempts(session_id);

    CREATE TABLE IF NOT EXISTS bookmarks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      question_id INTEGER NOT NULL,
      note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
      UNIQUE(user_id, question_id)
    );

    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_id INTEGER,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (admin_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_audit_created ON admin_audit_logs(created_at);

    CREATE TABLE IF NOT EXISTS user_logins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      method TEXT NOT NULL DEFAULT 'password',
      ip_address TEXT,
      user_agent TEXT,
      logged_in_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_user_logins_user ON user_logins(user_id);
    CREATE INDEX IF NOT EXISTS idx_user_logins_at ON user_logins(logged_in_at);

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS login_otps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      email TEXT NOT NULL,
      otp_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      consumed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_login_otps_user ON login_otps(user_id, created_at);

    CREATE TABLE IF NOT EXISTS signup_otps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      target_exam TEXT NOT NULL DEFAULT 'JEE Main 2027',
      otp_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      consumed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_signup_otps_email ON signup_otps(email, created_at);
  `);

  ensureSqliteColumn(db, "users", "student_uid", "TEXT");
  ensureSqliteColumn(db, "users", "avatar_url", "TEXT");
  ensureSqliteColumn(db, "users", "role", "TEXT NOT NULL DEFAULT 'student'");
  ensureSqliteColumn(db, "users", "is_active", "INTEGER NOT NULL DEFAULT 1");
  ensureSqliteColumn(db, "users", "share_reports", "INTEGER NOT NULL DEFAULT 1");
  ensureSqliteColumn(db, "users", "last_login_at", "TEXT");
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_student_uid ON users(student_uid);");
  ensureSqliteColumn(db, "questions", "updated_at", "TEXT");
  ensureSqliteColumn(db, "test_sessions", "user_deleted", "INTEGER NOT NULL DEFAULT 0");
  ensureSqliteColumn(db, "test_sessions", "user_deleted_at", "TEXT");
}

export async function getDb(): Promise<DbClient> {
  const pgUrl = getPostgresUrl();
  if (pgUrl) {
    if (!global.__jeePgPool) {
      global.__jeePgPool = new Pool({
        connectionString: pgUrl,
        ssl: pgUrl.includes("localhost") || pgUrl.includes("127.0.0.1")
          ? false
          : { rejectUnauthorized: false },
        max: process.env.VERCEL ? 1 : 10,
        connectionTimeoutMillis: 8000,
        idleTimeoutMillis: process.env.VERCEL ? 1500 : 20000,
        allowExitOnIdle: Boolean(process.env.VERCEL),
      });
    }
    if (!global.__jeeSchemaInitPromise) {
      global.__jeeSchemaInitPromise = initPostgresSchema(global.__jeePgPool).catch((err) => {
        global.__jeeSchemaInitPromise = undefined;
        throw err;
      });
    }
    await global.__jeeSchemaInitPromise;
    return makePgClient(global.__jeePgPool, global.__jeePgPool);
  }

  const sqlite = getSqliteInstance();
  if (!global.__jeeSchemaInitPromise) {
    initSqliteSchema(sqlite);
    global.__jeeSchemaInitPromise = Promise.resolve();
  }
  await global.__jeeSchemaInitPromise;
  return makeSqliteClient(sqlite);
}
