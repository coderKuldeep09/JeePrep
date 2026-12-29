import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { DatabaseSync } from "node:sqlite";

const VAULT_ROOT = path.join(process.cwd(), "JEE-Mains-Complete-Vault");
const PDF_CACHE_DIR = path.join(process.cwd(), "data", "pdf-cache");

function sanitizeFileName(name) {
  return String(name || "document")
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 110);
}

function isPdfBuffer(buf) {
  return (
    buf &&
    buf.length > 16 &&
    buf[0] === 0x25 && // %
    buf[1] === 0x50 && // P
    buf[2] === 0x44 && // D
    buf[3] === 0x46 // F
  );
}

async function downloadDrivePdf(driveFileId, destPath) {
  if (fs.existsSync(destPath)) {
    const existing = fs.readFileSync(destPath);
    if (isPdfBuffer(existing)) {
      return { status: "cached", bytes: existing.length };
    }
  }

  const cachedPath = path.join(
    PDF_CACHE_DIR,
    `${driveFileId.replace(/[^a-zA-Z0-9_-]/g, "")}.pdf`
  );
  if (fs.existsSync(cachedPath)) {
    const cached = fs.readFileSync(cachedPath);
    if (isPdfBuffer(cached)) {
      fs.copyFileSync(cachedPath, destPath);
      return { status: "from-cache", bytes: cached.length };
    }
  }

  const url1 = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(driveFileId)}`;
  let res = await fetch(url1, { redirect: "follow", signal: AbortSignal.timeout(120000) });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${driveFileId}`);
  }

  let buf = Buffer.from(await res.arrayBuffer());
  if (!isPdfBuffer(buf)) {
    const html = buf.toString("utf8");
    const confirmMatch = html.match(/confirm=([0-9A-Za-z_]+)&?/);
    const uuidMatch = html.match(/name="uuid"\s+value="([^"]+)"/);
    const url2 = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(
      driveFileId
    )}&export=download&confirm=${confirmMatch ? confirmMatch[1] : "t"}${
      uuidMatch ? `&uuid=${encodeURIComponent(uuidMatch[1])}` : ""
    }`;
    const res2 = await fetch(url2, { redirect: "follow", signal: AbortSignal.timeout(180000) });
    if (res2.ok) {
      buf = Buffer.from(await res2.arrayBuffer());
    }
  }

  if (!isPdfBuffer(buf)) {
    throw new Error(`Not a valid PDF response for ${driveFileId} (${buf.length} bytes)`);
  }

  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, buf);
  return { status: "downloaded", bytes: buf.length };
}

function getNotesDestFolder(note, idx) {
  const subj = note.subject;
  const cells = Array.isArray(note.cells) ? note.cells : [];
  const rawTitle = cells[0] || "";
  const col2 = cells[1] || "";

  if (subj === "Physics") {
    const cls = col2.includes("XII") ? "Class-12" : "Class-11";
    const partLabel = sanitizeFileName(cells[3] || `Physics Notes ${idx + 1}`).replace(
      /^Download\s+/i,
      ""
    );
    const topicHint = sanitizeFileName(rawTitle.split(",").slice(0, 3).join(" - "));
    return {
      dir: path.join(VAULT_ROOT, "01-Study-Notes-PDFs", "Physics", cls),
      file: `${String(idx + 1).padStart(2, "0")} - ${partLabel} (${topicHint}).pdf`,
    };
  }

  if (subj === "Chemistry") {
    const lower = rawTitle.toLowerCase();
    const branch = lower.startsWith("inorganic")
      ? "Inorganic-Chemistry"
      : lower.startsWith("organic")
      ? "Organic-Chemistry"
      : "Physical-Chemistry";
    const partLabel = sanitizeFileName(cells[3] || `Chemistry Notes ${idx + 1}`).replace(
      /^Download\s+/i,
      ""
    );
    return {
      dir: path.join(VAULT_ROOT, "01-Study-Notes-PDFs", "Chemistry", branch),
      file: `${String(idx + 1).padStart(2, "0")} - ${partLabel}.pdf`,
    };
  }

  // Mathematics: 26 unit/chapter PDFs organized neatly by topic
  const unitName = sanitizeFileName(rawTitle || `Maths Notes ${idx + 1}`);
  return {
    dir: path.join(VAULT_ROOT, "01-Study-Notes-PDFs", "Mathematics"),
    file: `${String(idx + 1).padStart(2, "0")} - ${unitName}.pdf`,
  };
}

async function runPool(items, concurrency, fn) {
  let nextIdx = 0;
  const results = new Array(items.length);
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (nextIdx < items.length) {
        const idx = nextIdx++;
        results[idx] = await fn(items[idx], idx);
      }
    })
  );
  return results;
}

async function main() {
  fs.mkdirSync(VAULT_ROOT, { recursive: true });

  // 1. Copy Markdown Archives
  const gistDir = path.join(VAULT_ROOT, "04-Source-Gists-And-Indexes");
  fs.mkdirSync(gistDir, { recursive: true });
  for (const f of [
    "jee-main-pyq-papers-2002-2025.md",
    "free-jee-main-physics-notes.md",
    "free-jee-main-chemistry-notes.md",
    "free-jee-main-maths-notes.md",
    "notes-links.json",
  ]) {
    const src = path.join(process.cwd(), "data-archive", f);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(gistDir, f));
  }

  // 2. Export All 13,444+ Questions + Solutions by Subject & Complete JSON
  const dbDir = path.join(VAULT_ROOT, "03-Questions-Database-JSON");
  fs.mkdirSync(dbDir, { recursive: true });
  const dbPath = path.join(process.cwd(), "data", "jee.db");
  let exportedCount = 0;

  if (fs.existsSync(dbPath)) {
    const db = new DatabaseSync(dbPath);
    const allQ = db
      .prepare(
        "SELECT id, subject, chapter, topic, difficulty, type, year, shift, question_text, options_json, correct_answer, solution_steps, formula_hint, source FROM questions ORDER BY subject, chapter, id"
      )
      .all()
      .map((r) => ({
        ...r,
        options: r.options_json ? JSON.parse(r.options_json) : null,
      }));
    fs.writeFileSync(
      path.join(dbDir, `all-questions-${allQ.length}.json`),
      JSON.stringify(allQ, null, 2),
      "utf8"
    );
    for (const subj of ["Physics", "Chemistry", "Mathematics"]) {
      const subList = allQ.filter((q) => q.subject === subj);
      const subDir = path.join(dbDir, subj);
      fs.mkdirSync(subDir, { recursive: true });
      fs.writeFileSync(
        path.join(subDir, `${subj}-all-${subList.length}.json`),
        JSON.stringify(subList, null, 2),
        "utf8"
      );
      // Also split per chapter cleanly
      const chapters = [...new Set(subList.map((q) => q.chapter))];
      for (const ch of chapters) {
        const chList = subList.filter((q) => q.chapter === ch);
        fs.writeFileSync(
          path.join(subDir, `${sanitizeFileName(ch)} (${chList.length}Q).json`),
          JSON.stringify(chList, null, 2),
          "utf8"
        );
      }
    }
    exportedCount = allQ.length;
  } else {
    const gz = fs.readFileSync(path.join(process.cwd(), "src", "db", "pyq-corpus.json.gz"));
    const corpus = JSON.parse(zlib.gunzipSync(gz).toString("utf8"));
    fs.writeFileSync(
      path.join(dbDir, `all-questions-${corpus.length}.json`),
      JSON.stringify(corpus, null, 2),
      "utf8"
    );
    exportedCount = corpus.length;
  }
  console.log("Exported JSON questions:", exportedCount);

  // 3. Download all 39 Study Notes PDFs
  const notes = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "data-archive", "notes-links.json"), "utf8")
  );
  const subjCounters = { Physics: 0, Chemistry: 0, Mathematics: 0 };
  const noteTasks = notes.map((n) => {
    const idx = subjCounters[n.subject] ?? 0;
    subjCounters[n.subject] = idx + 1;
    const { dir, file } = getNotesDestFolder(n, idx);
    return {
      label: `${n.subject}: ${file}`,
      id: n.drive_file_id,
      dest: path.join(dir, file),
    };
  });

  // 4. Download all 173 PYQ Question Paper PDFs (organized by Year + Session)
  const papersTs = fs.readFileSync(
    path.join(process.cwd(), "src", "db", "pyq-papers-data.ts"),
    "utf8"
  );
  const match = papersTs.match(/export const PYQ_PAPERS_SEED[^=]*=\s*(\[[\s\S]*\]);/);
  const papers = JSON.parse(match[1]);

  const paperTasks = papers.map((p, idx) => {
    const yearDir = path.join(
      VAULT_ROOT,
      "02-PYQ-Papers-2002-2025",
      String(p.year),
      sanitizeFileName(p.session_or_mode || "General")
    );
    const fname = `${sanitizeFileName(p.title)}.pdf`;
    return {
      label: `PYQ ${p.year}: ${fname}`,
      id: p.drive_file_id,
      dest: path.join(yearDir, fname),
      index: idx + 1,
    };
  });

  const allTasks = [...noteTasks, ...paperTasks];
  console.log(`Downloading ${noteTasks.length} Notes + ${paperTasks.length} PYQ PDFs = ${allTasks.length} PDFs...`);

  let done = 0;
  let failed = [];
  let totalBytes = 0;

  await runPool(allTasks, 6, async (t) => {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await downloadDrivePdf(t.id, t.dest);
        done++;
        totalBytes += res.bytes;
        if (done % 15 === 0 || done === allTasks.length) {
          console.log(
            `Progress: ${done}/${allTasks.length} PDFs (${(totalBytes / 1024 / 1024).toFixed(1)} MB)`
          );
        }
        return;
      } catch (err) {
        if (attempt === 3) {
          failed.push({ label: t.label, id: t.id, error: err.message });
          console.error(`FAILED [${t.label}]: ${err.message}`);
        } else {
          await new Promise((r) => setTimeout(r, 1500 * attempt));
        }
      }
    }
  });

  console.log("=== VAULT EXPORT COMPLETE ===");
  console.log("Folder:", VAULT_ROOT);
  console.log("Downloaded/Verified PDFs:", done, "/", allTasks.length);
  console.log("Total PDF size MB:", (totalBytes / 1024 / 1024).toFixed(1));
  console.log("Failed count:", failed.length);
  if (failed.length > 0) {
    console.log("Failures:", JSON.stringify(failed, null, 2));
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
