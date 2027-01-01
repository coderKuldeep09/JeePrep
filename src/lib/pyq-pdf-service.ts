import fs from "node:fs";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import { extractText } from "unpdf";
import type { DbClient } from "@/db";
import { mapQuestionRow, type RawQuestionRow } from "@/lib/evaluator";
import type { PyqPaper, Question, Subject } from "@/types";

export interface ParsedPdfQuestion {
  qNum: number;
  pageNum: number;
  text: string;
}

export interface ParsedPaperPdf {
  totalPages: number;
  answerKeyStartPage: number; // 0-indexed page where Answer Key starts
  answerKeys: Record<number, string>;
  questionsByNum: Record<number, ParsedPdfQuestion>;
}

declare global {
  // eslint-disable-next-line no-var
  var __jeePdfBytesCache: Map<string, Uint8Array> | undefined;
  // eslint-disable-next-line no-var
  var __jeePdfParsedCache: Map<string, ParsedPaperPdf> | undefined;
}

function getBytesCache(): Map<string, Uint8Array> {
  if (!global.__jeePdfBytesCache) global.__jeePdfBytesCache = new Map();
  return global.__jeePdfBytesCache;
}

function getParsedCache(): Map<string, ParsedPaperPdf> {
  if (!global.__jeePdfParsedCache) global.__jeePdfParsedCache = new Map();
  return global.__jeePdfParsedCache;
}

function getCacheDir(): string {
  const isReadOnlyEnv = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
  const dir = isReadOnlyEnv
    ? "/tmp/jee-pdf-cache"
    : path.join(process.cwd(), "data", "pdf-cache");
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function isPdfBuffer(buf: Uint8Array): boolean {
  return (
    buf.length > 8 &&
    buf[0] === 0x25 && // %
    buf[1] === 0x50 && // P
    buf[2] === 0x44 && // D
    buf[3] === 0x46 // F
  );
}

export interface PaperLocationMeta {
  year: number;
  session_or_mode?: string;
  title: string;
}

function sanitizeVaultName(name: string): string {
  return String(name || "document")
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 110);
}

function buildVaultRelativeParts(meta: PaperLocationMeta): string[] {
  return [
    "02-PYQ-Papers-2002-2025",
    String(meta.year),
    sanitizeVaultName(meta.session_or_mode || "General"),
    `${sanitizeVaultName(meta.title)}.pdf`,
  ];
}

export async function getPaperPdfBytes(
  driveFileId: string,
  paperMeta?: PaperLocationMeta
): Promise<Uint8Array> {
  const mem = getBytesCache();
  const cached = mem.get(driveFileId);
  if (cached) return cached;

  const cacheFile = path.join(getCacheDir(), `${driveFileId.replace(/[^a-zA-Z0-9_-]/g, "")}.pdf`);
  if (fs.existsSync(cacheFile)) {
    const fileBuf = new Uint8Array(fs.readFileSync(cacheFile));
    if (isPdfBuffer(fileBuf)) {
      if (mem.size >= 15) {
        const firstKey = mem.keys().next().value;
        if (firstKey) mem.delete(firstKey);
      }
      mem.set(driveFileId, fileBuf);
      return fileBuf;
    }
  }

  let buf: Uint8Array | null = null;

  if (paperMeta) {
    const relParts = buildVaultRelativeParts(paperMeta);
    // Fetch directly from user's own GitHub repositories (pyq-pdfs branch in main repo, then pyq-vault backup)
    const encodedRel = relParts.map((seg) => encodeURIComponent(seg)).join("/");
    const githubUrls = [
      `https://raw.githubusercontent.com/coderKuldeep09/JeePrep/pyq-pdfs/${encodedRel}`,
      `https://raw.githubusercontent.com/coderKuldeep09/jee-mains-pyq-vault/main/${encodedRel}`,
    ];
    for (const ghUrl of githubUrls) {
      try {
        const ghRes = await fetch(ghUrl, {
          redirect: "follow",
          signal: AbortSignal.timeout(25000),
        });
        if (ghRes.ok) {
          const candidate = new Uint8Array(await ghRes.arrayBuffer());
          if (isPdfBuffer(candidate)) {
            buf = candidate;
            break;
          }
        }
      } catch {
        // Try next source
      }
    }
  }

  // 3. Fallback to Google Drive if GitHub/local sources didn't yield a PDF
  if (!buf) {
    const downloadUrl = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(driveFileId)}`;
    const res = await fetch(downloadUrl, {
      redirect: "follow",
      signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) {
      throw new Error(`PDF download failed (${res.status})`);
    }

    let driveBuf = new Uint8Array(await res.arrayBuffer());
    if (!isPdfBuffer(driveBuf)) {
      const html = Buffer.from(driveBuf).toString("utf8");
      const confirmMatch = html.match(/confirm=([0-9A-Za-z_]+)&?/);
      const uuidMatch = html.match(/name="uuid"\s+value="([^"]+)"/);
      if (confirmMatch || uuidMatch) {
        const retryUrl = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(
          driveFileId
        )}&export=download&confirm=${confirmMatch ? confirmMatch[1] : "t"}${
          uuidMatch ? `&uuid=${encodeURIComponent(uuidMatch[1])}` : ""
        }`;
        const res2 = await fetch(retryUrl, {
          redirect: "follow",
          signal: AbortSignal.timeout(25000),
        });
        if (res2.ok) {
          driveBuf = new Uint8Array(await res2.arrayBuffer());
        }
      }
    }
    buf = driveBuf;
  }

  if (!isPdfBuffer(buf)) {
    throw new Error("Downloaded file is not a valid PDF");
  }

  try {
    fs.writeFileSync(cacheFile, buf);
  } catch {
    // Non-fatal if cache write fails
  }

  if (mem.size >= 15) {
    const firstKey = mem.keys().next().value;
    if (firstKey) mem.delete(firstKey);
  }
  mem.set(driveFileId, buf);
  return buf;
}

/**
 * Parse Answer Key entries like:
 * - `1. (4) 2. (3) ... 21. (34) ... 46. (-2.7)` (MathonGo 2002-2025)
 * - `1. (2) 3 (4) ... 21. 1 22. 2 23. 1333 ... 35. (1,2)` (2026 shifts)
 */
export function parseAnswerKeysFromText(rawText: string): Record<number, string> {
  const keys: Record<number, string> = {};
  const cleanedText = rawText.replace(/www\.competishun\.com[\s\S]*$/i, "");

  // 1. Parenthesized answers like `1. (2)`, `3 (4)`, `35. (1,2)`, `64. Competishun Ans. (2)`
  const parenRegex =
    /(?:^|[\s,;])(\d{1,3})\s*\.?\s*(?:Competishun\s+Ans\.\s*)?\(\s*([A-Da-d]|-?\d+(?:\.\d+)?(?:\s*,\s*\d+)*)\s*\)/g;
  let match: RegExpExecArray | null;
  while ((match = parenRegex.exec(cleanedText)) !== null) {
    const qNum = Number(match[1]);
    const rawVal = match[2].replace(/\s+/g, "").trim();
    if (qNum >= 1 && qNum <= 150) {
      keys[qNum] = rawVal;
    }
  }

  // 2. Unparenthesized numeric answers like `21. 49`, `46. 600` (common in 2026 numerical section)
  const plainNumRegex = /(?:^|[\s,;])(\d{1,3})\s*\.\s*(-?\d+(?:\.\d+)?)(?=\s+(?:\d{1,3}\.|[A-Za-z])|\s*$)/g;
  while ((match = plainNumRegex.exec(cleanedText)) !== null) {
    const qNum = Number(match[1]);
    const rawVal = match[2].trim();
    if (qNum >= 1 && qNum <= 150 && !keys[qNum]) {
      keys[qNum] = rawVal;
    }
  }

  return keys;
}

export async function parsePaperPdf(
  driveFileId: string,
  paperMeta?: PaperLocationMeta
): Promise<ParsedPaperPdf> {
  const cache = getParsedCache();
  const cached = cache.get(driveFileId);
  if (cached) return cached;

  const bytes = await getPaperPdfBytes(driveFileId, paperMeta);
  const { totalPages, text } = await extractText(new Uint8Array(bytes), { mergePages: false });
  const pages = Array.isArray(text) ? text : [String(text ?? "")];

  // Detect Answer Key pages starting from near the end
  let answerKeyStartPage = totalPages > 1 ? totalPages - 1 : 0;
  let answerKeyHeadingIdx = -1;
  const searchFrom = Math.max(1, totalPages - 4);
  for (let p = searchFrom; p < totalPages; p++) {
    const pageText = pages[p] ?? "";
    const akMatch = pageText.search(/ANSWER\s+KEYS?\b/i);
    const parsedHere = parseAnswerKeysFromText(akMatch !== -1 ? pageText.slice(akMatch) : pageText);
    if (akMatch !== -1 || Object.keys(parsedHere).length >= 10) {
      answerKeyStartPage = p;
      answerKeyHeadingIdx = akMatch;
      break;
    }
  }

  const firstAkSlice =
    answerKeyHeadingIdx > 0
      ? (pages[answerKeyStartPage] ?? "").slice(answerKeyHeadingIdx)
      : pages[answerKeyStartPage] ?? "";
  const answerText = [firstAkSlice, ...pages.slice(answerKeyStartPage + 1)].join("\n");
  const answerKeys = parseAnswerKeysFromText(answerText);

  // Extract Q1..QN text and starting 1-indexed page number from question pages
  const akPageHasLeadingQuestions =
    answerKeyHeadingIdx > 0 &&
    /(?:^|\n)\s*Q?\d{2}\.\s+\S/.test((pages[answerKeyStartPage] ?? "").slice(0, answerKeyHeadingIdx));
  const questionPagesCount = akPageHasLeadingQuestions
    ? Math.min(totalPages, answerKeyStartPage + 1)
    : Math.max(1, answerKeyStartPage);

  const questionsByNum: Record<number, ParsedPdfQuestion> = {};
  let activeQ: number | null = null;

  for (let pIdx = 0; pIdx < questionPagesCount; pIdx++) {
    let pageText = pages[pIdx] ?? "";
    if (pIdx === answerKeyStartPage && answerKeyHeadingIdx > 0) {
      pageText = pageText.slice(0, answerKeyHeadingIdx);
    }
    const chunks = pageText.split(/(?=(?:^|\n)\s*Q?\d{1,3}\.\s+)/g);
    for (const chunk of chunks) {
      const m = chunk.match(/^\s*Q?(\d{1,3})\.\s+([\s\S]*)$/);
      if (m) {
        const qNum = Number(m[1]);
        if (qNum >= 1 && qNum <= 150) {
          activeQ = qNum;
          const cleaned = m[2]
            .replace(/Join the Most Relevant Test Series[\s\S]*$/i, "")
            .replace(/JEE Main (?:Previous Year Paper|20\d{2}[\s\S]{0,60}MathonGo)/gi, "")
            .trim();
          questionsByNum[qNum] = {
            qNum,
            pageNum: pIdx + 1,
            text: cleaned,
          };
        }
      } else if (activeQ !== null && questionsByNum[activeQ]) {
        const extra = chunk
          .replace(/Join the Most Relevant Test Series[\s\S]*$/i, "")
          .replace(/JEE Main (?:Previous Year Paper|20\d{2}[\s\S]{0,60}MathonGo)/gi, "")
          .trim();
        if (extra && !/MathonGo/i.test(extra)) {
          questionsByNum[activeQ].text = `${questionsByNum[activeQ].text}\n${extra}`.trim();
        }
      }
    }
  }

  const result: ParsedPaperPdf = {
    totalPages,
    answerKeyStartPage: akPageHasLeadingQuestions ? answerKeyStartPage + 0.5 : answerKeyStartPage,
    answerKeys,
    questionsByNum,
  };
  if (cache.size >= 25) {
    const firstKey = cache.keys().next().value;
    if (firstKey) cache.delete(firstKey);
  }
  cache.set(driveFileId, result);
  return result;
}

export async function splitPaperPdf(
  driveFileId: string,
  part: "questions" | "answer-key" | "full",
  paperMeta?: PaperLocationMeta
): Promise<{ pdfBytes: Uint8Array; parsed: ParsedPaperPdf }> {
  const [bytes, parsed] = await Promise.all([
    getPaperPdfBytes(driveFileId, paperMeta),
    parsePaperPdf(driveFileId, paperMeta),
  ]);

  if (part === "full") {
    return { pdfBytes: bytes, parsed };
  }

  const srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = srcDoc.getPageCount();
  const akPageIdx = Math.floor(parsed.answerKeyStartPage);
  const sharedLastPage = parsed.answerKeyStartPage % 1 !== 0;

  let pageIndices: number[];
  if (part === "questions") {
    const end = sharedLastPage
      ? Math.min(total, akPageIdx + 1)
      : akPageIdx < total
      ? Math.max(1, akPageIdx)
      : Math.max(1, total - 1);
    pageIndices = Array.from({ length: end }, (_, i) => i);
  } else {
    const start = akPageIdx < total ? akPageIdx : Math.max(0, total - 1);
    pageIndices = Array.from({ length: total - start }, (_, i) => start + i);
  }

  const outDoc = await PDFDocument.create();
  const copied = await outDoc.copyPages(srcDoc, pageIndices);
  for (const page of copied) {
    outDoc.addPage(page);
  }

  const pdfBytes = await outDoc.save();
  return { pdfBytes, parsed };
}

export function isRichSolutionText(solutionSteps?: string | null): boolean {
  if (!solutionSteps) return false;
  const trimmed = solutionSteps.trim();
  if (trimmed.length < 35) return false;
  if (/^\s*Official\s+.*Answer\s+Key:/i.test(trimmed)) return false;
  return true;
}

export function formatOfficialKeyDisplay(rawKey: string, qType?: string): string {
  const trimmed = rawKey.trim().toUpperCase();
  if (qType === "NUMERICAL") return trimmed;
  if (trimmed === "1" || trimmed === "A") return "A (1)";
  if (trimmed === "2" || trimmed === "B") return "B (2)";
  if (trimmed === "3" || trimmed === "C") return "C (3)";
  if (trimmed === "4" || trimmed === "D") return "D (4)";
  return trimmed;
}

export function doesUserAnswerMatchKey(
  userAnswer: string | null | undefined,
  rawOfficialKey: string | null | undefined,
  kindHint: "MCQ" | "NUMERICAL" = "MCQ"
): boolean {
  if (!userAnswer || !rawOfficialKey) return false;
  const u = userAnswer.trim().toUpperCase();
  const k = rawOfficialKey.trim().toUpperCase();
  if (!u || !k) return false;

  const letterToNum: Record<string, string> = { A: "1", B: "2", C: "3", D: "4" };
  const numToLetter: Record<string, string> = { "1": "A", "2": "B", "3": "C", "4": "D" };

  // If user entered A/B/C/D (MCQ mode) OR key is A/B/C/D
  if (letterToNum[u] || letterToNum[k]) {
    const normU = numToLetter[u] ?? u;
    const normK = numToLetter[k] ?? k;
    return normU === normK;
  }

  // Numerical comparison
  const uNum = Number(u);
  const kNum = Number(k);
  if (!Number.isNaN(uNum) && !Number.isNaN(kNum)) {
    return Math.abs(uNum - kNum) <= 0.01;
  }

  if (kindHint === "MCQ") {
    return (numToLetter[u] ?? u) === (numToLetter[k] ?? k);
  }
  return u === k;
}

function tokenizeWords(text: string): string[] {
  const stop = new Set([
    "which",
    "following",
    "equal",
    "value",
    "find",
    "given",
    "below",
    "statements",
    "statement",
    "choose",
    "correct",
    "answer",
    "options",
    "respectively",
    "then",
    "that",
    "this",
    "with",
    "from",
    "where",
    "when",
  ]);
  return (text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !stop.has(w));
}

function mapRawKeyToZeroIndex(rawKey: string | undefined): string | null {
  if (!rawKey) return null;
  const k = rawKey.trim().toUpperCase();
  if (k === "1" || k === "A") return "0";
  if (k === "2" || k === "B") return "1";
  if (k === "3" || k === "C") return "2";
  if (k === "4" || k === "D") return "3";
  return k;
}

export async function findPaperQuestionSolution(
  db: DbClient,
  paper: PyqPaper,
  qNum: number,
  subjectHint?: Subject
): Promise<{
  qNum: number;
  pageNum: number;
  pdfQuestionText: string;
  officialKey: string | null;
  matchedQuestion: Question | null;
  hasRichSolution: boolean;
}> {
  const parsed = await parsePaperPdf(paper.drive_file_id, paper);
  const extracted = parsed.questionsByNum[qNum];
  const pdfQuestionText = extracted?.text ?? "";
  const pageNum = extracted?.pageNum ?? 1;
  const officialKey = parsed.answerKeys[qNum] ?? null;

  // Check if we have exact shift questions (e.g. "22 Jan 2025, Shift 1" -> "22 Jan Shift 1")
  const shiftDateMatch = paper.title.match(/(\d{1,2}\s+[A-Za-z]+)\s+\d{4},\s*(Shift\s*\d)/i);
  if (shiftDateMatch) {
    const shiftFragment = `${shiftDateMatch[1].replace(/^0/, "")} ${shiftDateMatch[2]}`;
    const shiftRows = await db.queryAll<RawQuestionRow>(
      "SELECT * FROM questions WHERE year = ? AND LOWER(shift) LIKE LOWER(?) ORDER BY id ASC",
      [paper.year, `%${shiftFragment}%`]
    );
    if (shiftRows.length >= qNum && shiftRows.length >= 25) {
      const directRow = shiftRows[qNum - 1];
      if (directRow && isRichSolutionText(directRow.solution_steps)) {
        // Verify word overlap or key match before trusting positional alignment
        const qTokens = tokenizeWords(pdfQuestionText);
        const rWords = new Set(tokenizeWords(directRow.question_text));
        const hits = qTokens.filter((w) => rWords.has(w)).length;
        const expectedZero = mapRawKeyToZeroIndex(officialKey ?? undefined);
        if (hits >= 2 || (expectedZero && directRow.correct_answer.trim() === expectedZero)) {
          return {
            qNum,
            pageNum,
            pdfQuestionText,
            officialKey,
            matchedQuestion: mapQuestionRow(directRow, false),
            hasRichSolution: true,
          };
        }
      }
    }
  }

  const tokens = Array.from(new Set(tokenizeWords(pdfQuestionText))).slice(0, 28);
  if (tokens.length === 0) {
    return {
      qNum,
      pageNum,
      pdfQuestionText,
      officialKey,
      matchedQuestion: null,
      hasRichSolution: false,
    };
  }

  // Filter candidate rows quickly in SQL using longest rare tokens
  const topTokens = [...tokens].sort((a, b) => b.length - a.length).slice(0, 5);
  const tokenConds = topTokens.map(() => "LOWER(question_text) LIKE ?").join(" OR ");
  const likeParams = topTokens.map((t) => `%${t}%`);

  const candidates = await db.queryAll<RawQuestionRow>(
    `SELECT * FROM questions
     WHERE created_by IS NULL AND (${tokenConds})
     LIMIT 350`,
    likeParams
  );

  const expectedAns = mapRawKeyToZeroIndex(officialKey ?? undefined);
  let bestRow: RawQuestionRow | null = null;
  let bestScore = 0;

  for (const row of candidates) {
    const rowWords = new Set(tokenizeWords(row.question_text));
    let hits = 0;
    for (const t of tokens) {
      if (rowWords.has(t)) hits++;
    }
    if (hits < 3) continue;

    const overlap = hits / Math.max(Math.min(tokens.length, 12), 5);
    let score = overlap;
    if (row.year === paper.year) score += 0.28;
    if (isRichSolutionText(row.solution_steps)) score += 0.35;
    if (subjectHint && row.subject === subjectHint) score += 0.05;
    if (expectedAns && row.correct_answer.trim().toLowerCase() === expectedAns.toLowerCase()) {
      score += 0.15;
    }

    if (score > bestScore) {
      bestScore = score;
      bestRow = row;
    }
  }

  if (bestRow && bestScore >= 0.45) {
    return {
      qNum,
      pageNum,
      pdfQuestionText,
      officialKey,
      matchedQuestion: mapQuestionRow(bestRow, false),
      hasRichSolution: isRichSolutionText(bestRow.solution_steps),
    };
  }

  return {
    qNum,
    pageNum,
    pdfQuestionText,
    officialKey,
    matchedQuestion: null,
    hasRichSolution: false,
  };
}
