import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { DatabaseSync } from "node:sqlite";
import katex from "katex";

const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu;

/**
 * Strip nested `$` inside braces like `^{$-$$}` or `$_{x$^{2}$ $-$ y$^{2}$}$`
 */
function stripNestedDollarsInBraces(input) {
  let out = "";
  let i = 0;
  while (i < input.length) {
    if ((input[i] === "^" || input[i] === "_") && input[i + 1] === "{") {
      out += input[i] + "{";
      i += 2;
      let depth = 1;
      let inner = "";
      while (i < input.length && depth > 0) {
        if (input[i] === "{") depth++;
        else if (input[i] === "}") {
          depth--;
          if (depth === 0) {
            i++;
            break;
          }
        }
        inner += input[i++];
      }
      // Remove any stray $ inside ^{...} or _{...}
      inner = inner.replace(/\$+/g, "");
      out += inner + "}";
      continue;
    }
    out += input[i++];
  }
  return out;
}

/**
 * Wrap bare `^{...}` / `_{...}` that appear outside any `$...$` math block into `$^{...}$`
 */
function wrapBareScriptsOutsideMath(text) {
  const parts = [];
  let i = 0;
  while (i < text.length) {
    if (text[i] === "$" && text[i + 1] === "$") {
      const end = text.indexOf("$$", i + 2);
      if (end !== -1) {
        parts.push({ math: true, val: text.slice(i, end + 2) });
        i = end + 2;
        continue;
      }
    }
    if (text[i] === "$") {
      const end = text.indexOf("$", i + 1);
      if (end !== -1 && !text.slice(i + 1, end).includes("\n")) {
        parts.push({ math: true, val: text.slice(i, end + 1) });
        i = end + 1;
        continue;
      }
    }
    const next = text.indexOf("$", i + 1);
    if (next === -1) {
      parts.push({ math: false, val: text.slice(i) });
      break;
    }
    parts.push({ math: false, val: text.slice(i, next) });
    i = next;
  }

  return parts
    .map((p) => {
      if (p.math) return p.val;
      // Replace bare ^{...} or _{...} in plain text with clean $...$
      return p.val.replace(/([_^])\{([^{}]*)\}/g, (_m, op, body) => {
        const cleanBody = body.trim();
        if (!cleanBody) return "";
        return `$${op}{${cleanBody}}$`;
      });
    })
    .join("");
}

/**
 * Convert plain-TeX `\matrix { ... \cr ... }` into KaTeX `\begin{matrix} ... \\ ... \end{matrix}`
 */
function convertPlainTexMatrices(text) {
  let result = text;
  let safety = 0;
  while (result.includes("\\matrix") && safety < 25) {
    safety++;
    const idx = result.search(/\\matrix\s*\{/);
    if (idx === -1) break;
    const braceStart = result.indexOf("{", idx);
    let depth = 1;
    let j = braceStart + 1;
    while (j < result.length && depth > 0) {
      if (result[j] === "{") depth++;
      else if (result[j] === "}") depth--;
      j++;
    }
    if (depth !== 0) break;
    const inner = result
      .slice(braceStart + 1, j - 1)
      .replace(/\\cr\b/g, " \\\\ ")
      .trim();
    result = `${result.slice(0, idx)}\\begin{matrix} ${inner} \\end{matrix}${result.slice(j)}`;
  }
  return result;
}

export function cleanMarkupAndLatex(raw, fallbackAnswerLabel = "") {
  if (!raw) return "";
  let s = String(raw);

  // 1. Strip CSS <style>...</style> and <script>...</script> completely
  s = s.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "\n");
  s = s.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "\n");
  // Also strip any unclosed CSS block like `.tg {border-collapse:...}` left over
  s = s.replace(/<style\b[^>]*>[\s\S]*$/gi, "\n");
  s = s.replace(/(?:^|\n)\s*(?:table|th|td|\.tg[^{]*)\s*\{[^}]*\}(?:\s*(?:table|th|td|\.tg[^{]*)\s*\{[^}]*\})*/gim, "\n");

  // 2. Strip <picture>...</picture> and <source ...> (Cloudinary 401 dead HTML)
  s = s.replace(/<picture\b[^>]*>[\s\S]*?<\/picture>/gi, "");
  s = s.replace(/<source\b[^>]*>/gi, "");
  s = s.replace(/<\/picture>/gi, "");

  // 3. Clean HTML tables into readable rows
  s = s.replace(/<colgroup\b[^>]*>[\s\S]*?<\/colgroup>/gi, "");
  s = s.replace(/<\/?(?:table|thead|tbody|tfoot|colgroup|col)\b[^>]*>/gi, "\n");
  s = s.replace(/<tr\b[^>]*>/gi, "\n");
  s = s.replace(/<\/tr>/gi, "\n");
  s = s.replace(/<\/(?:td|th)>/gi, "  |  ");
  s = s.replace(/<(?:td|th)\b[^>]*>/gi, "");

  // 4. Convert formatting HTML tags
  s = s.replace(/<\/?br\s*\/?>/gi, "\n");
  s = s.replace(/<\/?hr\s*\/?>/gi, "\n---\n");
  s = s.replace(/<\/?(?:p|div|h[1-6]|blockquote|pre|ul|ol)\b[^>]*>/gi, "\n");
  s = s.replace(/<li\b[^>]*>/gi, "\n- ");
  s = s.replace(/<\/li>/gi, "");
  s = s.replace(/<\/?(?:strong|b)>/gi, "**");
  s = s.replace(/<\/?(?:em|i|u|span)\b[^>]*>/gi, "");
  s = s.replace(/<sub\b[^>]*>([\s\S]*?)<\/sub>/gi, "_{$1}");
  s = s.replace(/<sup\b[^>]*>([\s\S]*?)<\/sup>/gi, "^{$1}");
  // Strip any remaining unknown HTML tags cleanly (avoid stripping math comparisons like x < y)
  s = s.replace(/<\/?(?:a|font|center|section|article|header|footer|figure|figcaption|img|svg|path|math|mrow|mi|mo|mn|msup|msub|mfrac)\b[^>]*>/gi, "");

  // 5. Decode HTML entities
  s = s
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&rarr;/gi, "→")
    .replace(/&larr;/gi, "←")
    .replace(/&Delta;/g, "Δ");

  // 6. Strip emojis
  s = s.replace(EMOJI_RE, "");

  // 7. Fix broken nested `$` inside braces & bare ^{...}/_{...}
  s = s.replace(/\$\\\$/g, "$");
  s = s.replace(/\${3,}/g, "$$");
  s = stripNestedDollarsInBraces(s);
  s = s.replace(
    /(?<=[^\s$])\$\$(?=\\(?:to|longrightarrow|rightarrow|Rightarrow|because|therefore|times|approx|equiv|sim|propto|pm|mp|cup|cap|in|notin|frac|mathrm|text|sqrt|left))/g,
    "$ $"
  );
  s = s.replace(/\$\$\s*\$/g, "$");
  // Merge adjacent `$A$$B$` carefully ONLY when not `$$` display math:
  s = s.replace(/\}\$\$\^\{/g, "}^{");
  s = s.replace(/\}\$\$_\{/g, "}_{");

  // Merge stray `$` / `$$` trapped inside open `{ ... }` braces within a math block (with rollback guard)
  s = (function mergeStrayDollarsInBraces(input) {
    let out = "";
    let i = 0;
    while (i < input.length) {
      if (input[i] === "$" && input[i + 1] === "$") {
        const start = i;
        i += 2;
        let buf = "$$";
        let depth = 0;
        let envDepth = 0;
        let closed = false;
        while (i < input.length && i - start < 900) {
          if (input[i] === "\\" && i + 1 < input.length) {
            if (input.startsWith("\\begin{", i)) envDepth++;
            else if (input.startsWith("\\end{", i)) envDepth = Math.max(0, envDepth - 1);
            buf += input[i] + input[i + 1];
            i += 2;
            continue;
          }
          if (input[i] === "{") depth++;
          else if (input[i] === "}") depth = Math.max(0, depth - 1);
          if (input[i] === "$" && input[i + 1] === "$") {
            if (depth === 0 && envDepth === 0) {
              buf += "$$";
              i += 2;
              closed = true;
              break;
            }
            i += 2;
            continue;
          }
          if (input[i] === "$" && (depth > 0 || envDepth > 0)) {
            i += 1;
            continue;
          }
          buf += input[i++];
        }
        if (closed) {
          out += buf;
        } else {
          out += "$$";
          i = start + 2;
        }
        continue;
      }
      if (input[i] === "$") {
        const start = i;
        i += 1;
        let buf = "$";
        let depth = 0;
        let envDepth = 0;
        let closed = false;
        while (i < input.length && i - start < 600) {
          if (input[i] === "\\" && i + 1 < input.length) {
            if (input.startsWith("\\begin{", i)) envDepth++;
            else if (input.startsWith("\\end{", i)) envDepth = Math.max(0, envDepth - 1);
            buf += input[i] + input[i + 1];
            i += 2;
            continue;
          }
          if (input[i] === "{") depth++;
          else if (input[i] === "}") depth = Math.max(0, depth - 1);
          if (input[i] === "$" && input[i + 1] === "$" && (depth > 0 || envDepth > 0)) {
            i += 2;
            continue;
          }
          if (input[i] === "$") {
            if (depth === 0 && envDepth === 0) {
              buf += "$";
              i += 1;
              closed = true;
              break;
            }
            i += 1;
            continue;
          }
          if (input[i] === "\n" && input[i + 1] === "\n") break;
          if (input[i] === "\n" && depth === 0 && envDepth === 0) break;
          buf += input[i++];
        }
        if (closed) {
          out += buf;
        } else {
          out += "$";
          i = start + 1;
        }
        continue;
      }
      out += input[i++];
    }
    return out;
  })(s);

  // Upgrade single-$ display environments to proper $$...$$ BEFORE wrapBareScriptsOutsideMath
  s = s.replace(
    /(?<!\$)\$\s*(\\begin\{(?:aligned|matrix|pmatrix|bmatrix|cases|array)\}[\s\S]*?\\end\{(?:aligned|matrix|pmatrix|bmatrix|cases|array)\})\s*\$(?!\$)/g,
    (_m, body) => `$$\n${body}\n$$`
  );
  s = wrapBareScriptsOutsideMath(s);

  // 8. Fix plain TeX macros & broken spacing unsupported by KaTeX
  s = s.replace(/_\s*\\limits(?![a-zA-Z])/g, "\\limits_");
  s = s.replace(/\^\s*\\limits(?![a-zA-Z])/g, "\\limits^");
  s = s.replace(/\\begin\{align\*?\}([\s\S]*?)\\end\{align\*?\}/g, (_m, body) => {
    const cleanBody = body.replace(/\$/g, "").trim();
    return `$$\n\\begin{aligned}\n${cleanBody}\n\\end{aligned}\n$$`;
  });
  s = s.replace(/\\begin\{equation\*?\}([\s\S]*?)\\end\{equation\*?\}/g, (_m, body) => {
    const cleanBody = body.replace(/\$/g, "").trim();
    return `$$\n${cleanBody}\n$$`;
  });
  s = s.replace(
    /\\buildrel\s*\{([^}]*)\}\s*\\over\s*(?:\\longrightarrow|\\to)\b/gs,
    "\\xrightarrow{$1}"
  );
  s = s.replace(
    /\\buildrel\s*(\\[a-zA-Z]+|[^\s\\]+)\s*\\over\s*(?:\\longrightarrow|\\to)\b/gs,
    "\\xrightarrow{$1}"
  );
  s = s.replace(
    /\\buildrel\s*\\,\s*\\over\s*(?:\\longrightarrow|\\to)\b/gs,
    "\\longrightarrow"
  );
  s = s.replace(/\\adj\b/g, "\\operatorname{adj}");
  s = s.replace(/\\cosec\b/g, "\\csc");
  s = s.replace(/\\mspace\s*\{[^}]*\}/g, " ");
  s = s.replace(/\\(?:raise|lower)\s*-?[\d.]+[a-z]+\s*\\hbox\s*\{\s*(?:\\scriptstyle\s*)?([^}]*)\}/gi, "$1");
  s = s.replace(/\\(?:raise|lower)\s*-?[\d.]+[a-z]+/gi, "");
  s = s.replace(/\\root\s*(\d+|[a-z])\s*\\of\s*\{([^}]*)\}/gi, "\\sqrt[$1]{$2}");
  s = s.replace(/\^\{\s*\}/g, "").replace(/_\{\s*\}/g, "");
  s = s.replace(
    /\\(Rightarrow|rightarrow|longrightarrow|leftarrow|Leftarrow|Leftrightarrow|because|therefore|times|equiv|approx|propto|omega|lambda)([A-Za-z0-9])/g,
    "\\$1 $2"
  );
  s = s.replace(/\\to([A-Z])/g, "\\to $1");
  s = s.replace(/\\circ([CFK])\b/g, "\\circ $1");
  s = s.replace(
    /\\(theta|alpha|beta|gamma|pi)(is|are|and|or|in|of|to|for|we|at|by|as|on|if|then|so|cos|sin|tan|Then|For|So|R|T|x|t|a|f|wheren|represents)\b/g,
    "\\$1 $2"
  );
  s = s.replace(/\\sims\b/g, "\\sim s");
  s = s.replace(/\\Delta([A-Za-z])/g, "\\Delta $1");
  s = s.replace(
    /\b(Then|And|If|For|Let|So|Since|Where)\$(\\(?:sum|lim|int|prod|max|min|frac|sqrt|vec|overrightarrow))\b/g,
    "$1 $$$2"
  );
  s = convertPlainTexMatrices(s);

  // 9. Single-pass left-to-right tokenizer for math blocks ONLY (never touches plain text gaps!)
  s = (function cleanTokenizedMath(input) {
    let out = "";
    let i = 0;
    const cleanInner = (inner, displayMode) => {
      let fixed = inner
        .replace(/_{3,}/g, "\\text{ \\_\\_\\_\\_ }")
        .replace(/(?<!\\)%/g, "\\%")
        .replace(/(?<!\\)\\+$/, "")
        .trim();
      if (!displayMode) {
        fixed = fixed
          .replace(/\\tag\s*\{([^}]*)\}/g, "\\text{ ($1)}")
          .replace(/\s*\n\s*/g, " ");
      } else {
        fixed = fixed.replace(/\$/g, "").trim();
      }
      if (!/\\begin\{/.test(fixed)) {
        fixed = fixed.replace(/(?<!\\)&/g, "\\&");
      }
      return fixed;
    };

    while (i < input.length) {
      if (input[i] === "$" && input[i + 1] === "$") {
        const end = input.indexOf("$$", i + 2);
        if (end !== -1) {
          out += `$$${cleanInner(input.slice(i + 2, end), true)}$$`;
          i = end + 2;
          continue;
        }
      }
      if (input[i] === "$") {
        const end = input.indexOf("$", i + 1);
        if (end !== -1 && !input.slice(i + 1, end).includes("\n")) {
          const cleaned = cleanInner(input.slice(i + 1, end), false);
          out += cleaned ? `$${cleaned}$` : "";
          i = end + 1;
          continue;
        }
      }
      const next = input.indexOf("$", i + 1);
      if (next === -1) {
        out += input.slice(i);
        break;
      }
      out += input.slice(i, next);
      i = next;
    }
    return out;
  })(s);

  // 11. Collapse excessive blank lines & trailing pipe artifacts
  s = s
    .replace(/\n[ \t]*\|[ \t]*\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (s.length < 3 && fallbackAnswerLabel) {
    s = fallbackAnswerLabel;
  }

  return s;
}

function validateKatexErrors(text) {
  let errCount = 0;
  const norm = (text || "")
    .replace(/\\\((.+?)\\\)/gs, (_, inner) => `$${inner}$`)
    .replace(/\\\[(.+?)\\\]/gs, (_, inner) => `$$${inner}$$`);
  let i = 0;
  while (i < norm.length) {
    if (norm[i] === "$" && norm[i + 1] === "$") {
      const end = norm.indexOf("$$", i + 2);
      if (end !== -1) {
        try {
          katex.renderToString(norm.slice(i + 2, end), {
            displayMode: true,
            throwOnError: true,
            strict: false,
          });
        } catch {
          errCount++;
        }
        i = end + 2;
        continue;
      }
    }
    if (norm[i] === "$") {
      const end = norm.indexOf("$", i + 1);
      if (end !== -1) {
        const tex = norm.slice(i + 1, end);
        if (tex.includes("\n")) {
          errCount++;
        } else {
          try {
            katex.renderToString(tex, {
              displayMode: false,
              throwOnError: true,
              strict: false,
            });
          } catch {
            errCount++;
          }
        }
        i = end + 1;
        continue;
      }
    }
    const next = norm.indexOf("$", i + 1);
    if (next === -1) break;
    i = next;
  }
  return errCount;
}

function main() {
  const dbPath = path.join(process.cwd(), "data", "jee.db");
  const vaultPath = path.join(
    process.cwd(),
    "JEE-Mains-Complete-Vault",
    "03-Questions-Database-JSON",
    "all-questions-13444.json"
  );
  const db = new DatabaseSync(dbPath);
  const sourceById = new Map();
  if (fs.existsSync(vaultPath)) {
    const vaultRows = JSON.parse(fs.readFileSync(vaultPath, "utf8"));
    for (const vr of vaultRows) {
      if (vr && vr.id != null) sourceById.set(Number(vr.id), vr);
    }
  }
  const rows = db.prepare("SELECT * FROM questions ORDER BY id ASC").all();

  const updateStmt = db.prepare(
    "UPDATE questions SET question_text = ?, options_json = ?, solution_steps = ?, formula_hint = ? WHERE id = ?"
  );

  let updatedRows = 0;
  let remainingHtml = 0;
  let remainingKatexErr = 0;

  db.exec("BEGIN TRANSACTION");
  try {
    for (const r of rows) {
      const src = sourceById.get(Number(r.id)) || r;
      const rawOpts = src.options_json
        ? JSON.parse(src.options_json)
        : Array.isArray(src.options)
        ? src.options
        : r.options_json
        ? JSON.parse(r.options_json)
        : null;
      const rawQ = src.question_text ?? r.question_text;
      const rawSol = src.solution_steps ?? r.solution_steps;
      const rawHint = src.formula_hint ?? r.formula_hint;

      const ansLabel =
        r.type === "MCQ" && rawOpts && rawOpts[Number(r.correct_answer)] !== undefined
          ? `Official Answer: (${String.fromCharCode(65 + Number(r.correct_answer))}) ${cleanMarkupAndLatex(
              rawOpts[Number(r.correct_answer)]
            )}`
          : `Official Answer: ${r.correct_answer}`;

      const cleanQ = cleanMarkupAndLatex(rawQ);
      const cleanOpts = rawOpts ? rawOpts.map((o) => cleanMarkupAndLatex(o)) : null;
      const cleanOptsJson = cleanOpts ? JSON.stringify(cleanOpts) : null;
      const cleanSol = cleanMarkupAndLatex(rawSol, ansLabel);
      const cleanHint = rawHint ? cleanMarkupAndLatex(rawHint) : null;

      if (
        cleanQ !== r.question_text ||
        cleanOptsJson !== r.options_json ||
        cleanSol !== r.solution_steps ||
        cleanHint !== r.formula_hint
      ) {
        updateStmt.run(cleanQ, cleanOptsJson, cleanSol, cleanHint, r.id);
        updatedRows++;
      }

      const combined = `${cleanQ}\n${(cleanOpts || []).join("\n")}\n${cleanSol}`;
      if (/<(?:style|script|source|picture|colgroup|col|tr|td|th|thead|tbody|sub|sup|br|hr|h\d|pre|blockquote)\b/i.test(combined)) {
        remainingHtml++;
      }
      remainingKatexErr +=
        validateKatexErrors(cleanQ) +
        (cleanOpts || []).reduce((acc, o) => acc + validateKatexErrors(o), 0) +
        validateKatexErrors(cleanSol);
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  // Also sanitize src/db/pyq-corpus.json.gz
  const gzPath = path.join(process.cwd(), "src", "db", "pyq-corpus.json.gz");
  const corpus = JSON.parse(zlib.gunzipSync(fs.readFileSync(gzPath)).toString("utf8"));
  const cleanedCorpus = corpus.map((q) => {
    const cleanOpts = Array.isArray(q.options) ? q.options.map((o) => cleanMarkupAndLatex(o)) : null;
    const ansLabel =
      q.type === "MCQ" && cleanOpts && cleanOpts[Number(q.correct_answer)] !== undefined
        ? `Official Answer: (${String.fromCharCode(65 + Number(q.correct_answer))}) ${
            cleanOpts[Number(q.correct_answer)]
          }`
        : `Official Answer: ${q.correct_answer}`;
    return {
      ...q,
      question_text: cleanMarkupAndLatex(q.question_text),
      options: cleanOpts,
      solution_steps: cleanMarkupAndLatex(q.solution_steps, ansLabel),
      formula_hint: q.formula_hint ? cleanMarkupAndLatex(q.formula_hint) : null,
    };
  });
  const compressed = zlib.gzipSync(Buffer.from(JSON.stringify(cleanedCorpus), "utf8"), { level: 9 });
  fs.writeFileSync(gzPath, compressed);

  console.log("Sanitization complete:", {
    totalDbRows: rows.length,
    updatedDbRows: updatedRows,
    remainingHtmlRows: remainingHtml,
    remainingKatexErrorBlocks: remainingKatexErr,
    corpusSizeMB: (compressed.length / 1024 / 1024).toFixed(2),
  });
}

main();
