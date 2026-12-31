"use client";

import React, { useMemo } from "react";
import katex from "katex";

interface MathTextProps {
  text: string;
  className?: string;
}

const KATEX_MACROS: Record<string, string> = {
  "\\adj": "\\operatorname{adj}",
  "\\cosec": "\\csc",
};

function splitConcatenatedCommands(tex: string): string {
  return tex
    .replace(/\\(Rightarrow|rightarrow|longrightarrow|leftarrow|Leftarrow|Leftrightarrow|because|therefore|times|equiv|approx|propto|omega|lambda)([A-Za-z0-9])/g, "\\$1 $2")
    .replace(/\\to([A-Z])/g, "\\to $1")
    .replace(/\\circ([CFK])\b/g, "\\circ $1")
    .replace(
      /\\(theta|alpha|beta|gamma|pi)(is|are|and|or|in|of|to|for|we|at|by|as|on|if|then|so|cos|sin|tan|Then|For|So|R|T|x|t|a|f|wheren|represents)\b/g,
      "\\$1 $2"
    )
    .replace(/\\sims\b/g, "\\sim s");
}

function fixStrayDollarsInBracedMath(raw: string): string {
  let out = "";
  let i = 0;
  while (i < raw.length) {
    if (raw[i] === "$" && raw[i + 1] === "$") {
      const start = i;
      i += 2;
      let buf = "$$";
      let depth = 0;
      let envDepth = 0;
      let closed = false;
      while (i < raw.length && i - start < 4500) {
        if (raw[i] === "\\" && i + 1 < raw.length) {
          if (raw.startsWith("\\begin{", i)) envDepth++;
          else if (raw.startsWith("\\end{", i)) envDepth = Math.max(0, envDepth - 1);
          buf += raw[i] + raw[i + 1];
          i += 2;
          continue;
        }
        if (raw[i] === "{") depth++;
        else if (raw[i] === "}") depth = Math.max(0, depth - 1);
        if (raw[i] === "$" && raw[i + 1] === "$") {
          if (depth === 0 && envDepth === 0) {
            buf += "$$";
            i += 2;
            closed = true;
            break;
          }
          i += 2;
          continue;
        }
        if (raw[i] === "$" && (depth > 0 || envDepth > 0)) {
          i += 1;
          continue;
        }
        buf += raw[i++];
      }
      if (closed) {
        out += buf;
      } else {
        out += "$$";
        i = start + 2;
      }
      continue;
    }
    if (raw[i] === "$") {
      const start = i;
      i += 1;
      let buf = "$";
      let depth = 0;
      let envDepth = 0;
      let closed = false;
      while (i < raw.length && i - start < 1800) {
        if (raw[i] === "\\" && i + 1 < raw.length) {
          if (raw.startsWith("\\begin{", i)) envDepth++;
          else if (raw.startsWith("\\end{", i)) envDepth = Math.max(0, envDepth - 1);
          buf += raw[i] + raw[i + 1];
          i += 2;
          continue;
        }
        if (raw[i] === "{") depth++;
        else if (raw[i] === "}") depth = Math.max(0, depth - 1);
        if (raw[i] === "$" && raw[i + 1] === "$" && (depth > 0 || envDepth > 0)) {
          i += 2;
          continue;
        }
        if (raw[i] === "$") {
          if (depth === 0 && envDepth === 0) {
            buf += "$";
            i += 1;
            closed = true;
            break;
          }
          i += 1;
          continue;
        }
        if (raw[i] === "\n" && raw[i + 1] === "\n") break;
        if (raw[i] === "\n" && depth === 0 && envDepth === 0) break;
        buf += raw[i++];
      }
      if (closed) {
        out += buf;
      } else {
        out += "$";
        i = start + 1;
      }
      continue;
    }
    out += raw[i++];
  }
  return out;
}

function renderTexSegment(tex: string, displayMode: boolean): string {
  let cleaned = tex
    .replace(/_\s*\\limits(?![a-zA-Z])/g, "\\limits_")
    .replace(/\^\s*\\limits(?![a-zA-Z])/g, "\\limits^")
    .replace(/\\buildrel\s*\{([^}]*)\}\s*\\over\s*(?:\\longrightarrow|\\to)\b/gs, "\\xrightarrow{$1}")
    .replace(/\\buildrel\s*(\\[a-zA-Z]+|[^\s\\]+)\s*\\over\s*(?:\\longrightarrow|\\to)\b/gs, "\\xrightarrow{$1}")
    .replace(/\\buildrel\s*\\,\s*\\over\s*(?:\\longrightarrow|\\to)\b/gs, "\\longrightarrow")
    .replace(/\\root\s*(\d+|[a-z])\s*\\of\s*\{([^}]*)\}/gi, "\\sqrt[$1]{$2}")
    .replace(/\\mspace\s*\{[^}]*\}/g, " ")
    .replace(/_{3,}/g, "\\text{ \\_\\_\\_\\_ }")
    .replace(/(?<!\\)%/g, "\\%")
    .replace(/(\\text\{[^{}]*)\\text\{([A-Za-z0-9]+)\}_([0-9A-Za-z]+)/g, "$1$2_{$3}")
    .replace(/(?<!\\)\\+$/, "")
    .trim();

  cleaned = splitConcatenatedCommands(cleaned);
  if (!displayMode) {
    cleaned = cleaned.replace(/\\tag\s*\{([^}]*)\}/g, "\\text{ ($1)}");
  }
  if (!/\\begin\{/.test(cleaned)) {
    cleaned = cleaned.replace(/(?<!\\)&/g, "\\&");
  }

  try {
    return katex.renderToString(cleaned, {
      displayMode,
      throwOnError: false,
      strict: false,
      macros: KATEX_MACROS,
    });
  } catch {
    return cleaned
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }
}

function preCleanInput(raw: string): string {
  const pre = raw
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "\n")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "\n")
    .replace(/<picture\b[^>]*>[\s\S]*?<\/picture>/gi, "")
    .replace(/<source\b[^>]*>/gi, "")
    .replace(/<\/?br\s*\/?>/gi, "\n")
    .replace(/\$\\\$/g, "$")
    .replace(/\\\((.+?)\\\)/gs, (_, inner) => `$${inner}$`)
    .replace(/\\\[(.+?)\\\]/gs, (_, inner) => `$$${inner}$$`)
    .replace(
      /\b(Then|And|If|For|Let|So|Since|Where)(\\(?:sum|lim|int|prod|max|min|frac|sqrt|vec|overrightarrow))\b/g,
      "$1 $2"
    );

  const fixed = fixStrayDollarsInBracedMath(
    pre
      .replace(/\${3,}/g, "$$")
      .replace(/(?<=[^\s$])\$\$(?=\\(?:to|longrightarrow|rightarrow|Rightarrow|because|therefore|times|approx|equiv|sim|propto|pm|mp|cup|cap|in|notin|frac|mathrm|text|sqrt|left))/g, "$ $")
  );
  return fixed.replace(
    /(?<!\$)\$\s*(\\begin\{(?:aligned|matrix|pmatrix|bmatrix|cases|array)\}[\s\S]*?\\end\{(?:aligned|matrix|pmatrix|bmatrix|cases|array)\})\s*\$(?!\$)/g,
    (_m, body: string) => `$$\n${body}\n$$`
  );
}

function renderInlineAndDisplay(input: string): string {
  const tokens: Array<{ type: "text" | "inline" | "display"; content: string }> = [];
  let i = 0;

  while (i < input.length) {
    if (input[i] === "$" && input[i + 1] === "$") {
      const end = input.indexOf("$$", i + 2);
      if (end !== -1) {
        tokens.push({ type: "display", content: input.slice(i + 2, end) });
        i = end + 2;
        continue;
      }
    }
    if (input[i] === "$") {
      const end = input.indexOf("$", i + 1);
      if (end !== -1 && !input.slice(i + 1, end).includes("\n")) {
        tokens.push({ type: "inline", content: input.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }
    const nextDollar = input.indexOf("$", i + 1);
    if (nextDollar === -1) {
      tokens.push({ type: "text", content: input.slice(i) });
      break;
    } else {
      tokens.push({ type: "text", content: input.slice(i, nextDollar) });
      i = nextDollar;
    }
  }

  return tokens
    .map((tok) => {
      if (tok.type === "display") {
        return renderTexSegment(tok.content, true);
      }
      if (tok.type === "inline") {
        return renderTexSegment(tok.content, false);
      }
      return tok.content
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(
          /!\[([^\]]*)\]\((https:\/\/[^\s)]+)\)/g,
          '<img src="$2" alt="$1" loading="lazy" class="my-2.5 max-h-72 max-w-full rounded-xl border border-[#36271C] bg-[#FAF6F0] p-2" />'
        )
        .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
        .replace(/\n/g, "<br />");
    })
    .join("");
}

function splitMarkdownTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells: string[] = [];
  let cur = "";
  let inDollar = false;
  let braceDepth = 0;

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === "\\" && i + 1 < trimmed.length) {
      if (trimmed[i + 1] === "|" && !inDollar && braceDepth === 0) {
        cur += "|";
      } else {
        cur += ch + trimmed[i + 1];
      }
      i++;
      continue;
    }
    if (ch === "$") {
      inDollar = !inDollar;
      cur += "$";
      continue;
    }
    if (!inDollar) {
      if (ch === "{") braceDepth++;
      else if (ch === "}") braceDepth = Math.max(0, braceDepth - 1);
    }
    if (ch === "|" && !inDollar && braceDepth === 0) {
      cells.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function isMarkdownTableSeparator(line: string): boolean {
  return /^\s*\|(?:\s*:?-{2,}:?\s*\|)+\s*$/.test(line);
}

function renderWithMarkdownTables(normalizedText: string): string {
  if (!normalizedText.includes("|")) {
    return renderInlineAndDisplay(normalizedText);
  }

  const lines = normalizedText.split("\n");
  const out: string[] = [];
  let proseBuf: string[] = [];

  const flushProse = () => {
    if (proseBuf.length > 0) {
      out.push(renderInlineAndDisplay(proseBuf.join("\n")));
      proseBuf = [];
    }
  };

  let idx = 0;
  while (idx < lines.length) {
    const line = lines[idx];
    const nextLine = idx + 1 < lines.length ? lines[idx + 1] : "";
    if (/^\s*\|.*\|\s*$/.test(line) && isMarkdownTableSeparator(nextLine)) {
      flushProse();
      const headers = splitMarkdownTableRow(line);
      idx += 2;
      const bodyRows: string[][] = [];
      while (idx < lines.length && /^\s*\|.*\|\s*$/.test(lines[idx])) {
        bodyRows.push(splitMarkdownTableRow(lines[idx]));
        idx++;
      }

      const thHtml = headers
        .map(
          (h) =>
            `<th class="border-b border-r last:border-r-0 border-[#3E2D20] bg-[#211710] px-3 py-2 font-bold text-[#F4BE52] whitespace-nowrap">${
              h ? renderInlineAndDisplay(h) : "&nbsp;"
            }</th>`
        )
        .join("");

      const trHtml = bodyRows
        .map((row) => {
          const tds = headers
            .map((_, cIdx) => {
              const cell = row[cIdx] ?? "";
              return `<td class="border-b border-r last:border-r-0 border-[#2D2016] px-3 py-1.5 text-[#F6EFE6] align-top">${
                cell ? renderInlineAndDisplay(cell) : "&nbsp;"
              }</td>`;
            })
            .join("");
          return `<tr class="last:[&>td]:border-b-0 odd:bg-[#140E0A] even:bg-[#18110C]">${tds}</tr>`;
        })
        .join("");

      out.push(
        `<div class="my-3 overflow-x-auto rounded-xl border border-[#3E2D20] bg-[#140E0A] shadow-inner"><table class="w-full min-w-[260px] text-left border-collapse text-xs sm:text-sm"><thead><tr>${thHtml}</tr></thead><tbody>${trHtml}</tbody></table></div>`
      );
      continue;
    }

    proseBuf.push(line);
    idx++;
  }

  flushProse();
  return out.join("");
}

export function MathText({ text, className = "" }: MathTextProps) {
  const html = useMemo(() => {
    if (!text) return "";
    const normalizedText = preCleanInput(text);
    return renderWithMarkdownTables(normalizedText);
  }, [text]);

  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
