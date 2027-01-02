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

function convertPlainTexMatrix(tex: string): string {
  let out = tex;
  let searchFrom = 0;
  while (true) {
    const idx = out.indexOf("\\matrix", searchFrom);
    if (idx === -1) break;
    const afterCmd = out.slice(idx + 7);
    const braceMatch = afterCmd.match(/^\s*\{/);
    if (!braceMatch) {
      searchFrom = idx + 7;
      continue;
    }
    const openBrace = idx + 7 + braceMatch[0].length - 1;
    let depth = 1;
    let pos = openBrace + 1;
    while (pos < out.length && depth > 0) {
      if (out[pos] === "\\" && pos + 1 < out.length) {
        pos += 2;
        continue;
      }
      if (out[pos] === "{") depth++;
      else if (out[pos] === "}") depth--;
      pos++;
    }
    if (depth !== 0) {
      searchFrom = idx + 7;
      continue;
    }
    const inner = out.slice(openBrace + 1, pos - 1).replace(/\\cr\b/g, "\\\\");
    const replacement = `\\begin{matrix}${inner}\\end{matrix}`;
    out = out.slice(0, idx) + replacement + out.slice(pos);
    searchFrom = idx + replacement.length;
  }
  return out;
}

function renderTexSegment(tex: string, displayMode: boolean): string {
  let cleaned = convertPlainTexMatrix(
    tex
      // Convert MathType \raise...\hbox{$\scriptstyle a$}\kern.../\kern...\lower...\hbox{$\scriptstyle b$} -> \frac{a}{b}
      .replace(
        /\{\s*\\raise[^}]*\}\\hbox\{\s*(?:\$\\scriptstyle\s*)?([^}$]+)\$?\s*\}\s*\\kern[^/]+\/\s*\\kern[^\n\\]+\s*\\lower[^}]*\}\\hbox\{\s*(?:\$\\scriptstyle\s*)?([^}$]+)\$?\s*\}\s*\}/gs,
        "\\frac{$1}{$2}"
      )
      .replace(/\{\s*(\\?[A-Za-z0-9]+)\s*\\kern[^/]+\/\s*\\kern[^\s{}]+\s*([A-Za-z0-9]+)\s*\}/gs, "\\frac{$1}{$2}")
      .replace(/_\s*\\limits(?![a-zA-Z])/g, "\\limits_")
      .replace(/\^\s*\\limits(?![a-zA-Z])/g, "\\limits^")
      .replace(/\\buildrel\s*\{([^}]*)\}\s*\\over\s*(?:\\longrightarrow|\\to)\b/gs, "\\xrightarrow{$1}")
      .replace(/\\buildrel\s*(\\[a-zA-Z]+|[^\s\\]+)\s*\\over\s*(?:\\longrightarrow|\\to)\b/gs, "\\xrightarrow{$1}")
      .replace(/\\buildrel\s*\\,\s*\\over\s*(?:\\longrightarrow|\\to)\b/gs, "\\longrightarrow")
      .replace(/\\mathbin\s*\{\s*\\buildrel\s*\\textstyle\s*\\rightarrow\s*\\over\s*\{\s*\\smash\s*\{\s*\\leftarrow[\s\S]*?\}\s*\}\s*\}/g, "\\rightleftharpoons")
      .replace(/\\limits([_^])\s*(\\[a-zA-Z]+|[A-Za-z0-9])/g, "\\limits$1{$2}")
      .replace(/\\root\s*(\d+|[a-z])\s*\\of\s*\{([^}]*)\}/gi, "\\sqrt[$1]{$2}")
      .replace(/\\mspace\s*\{[^}]*\}/g, " ")
      .replace(/^\s*\\\s+/g, "")
      .replace(/_{3,}/g, "\\text{ \\_\\_\\_\\_ }")
      .replace(/(?<!\\)%/g, "\\%")
      .replace(/(\\text\{[^{}]*)\\text\{([A-Za-z0-9]+)\}_([0-9A-Za-z]+)/g, "$1$2_{$3}")
      .trim()
      .replace(/(?<!\\)\\+$/, "")
      .trim()
  );

  cleaned = splitConcatenatedCommands(cleaned);
  // Strip any stray unescaped $ that leaked into a math segment (outside \text{...})
  if (!/\\(?:text|mbox)\s*\{[^}]*\$/.test(cleaned)) {
    cleaned = cleaned.replace(/(?<!\\)\$/g, "");
  }
  // Auto-close unmatched opening braces so KaTeX renders instead of showing red ParseError source
  let openBraces = 0;
  for (let idx = 0; idx < cleaned.length; idx++) {
    if (cleaned[idx] === "\\" && idx + 1 < cleaned.length) {
      idx++;
      continue;
    }
    if (cleaned[idx] === "{") openBraces++;
    else if (cleaned[idx] === "}" && openBraces > 0) openBraces--;
  }
  if (openBraces > 0 && openBraces <= 6) {
    cleaned += "}".repeat(openBraces);
  }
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

function wrapBalancedArg(src: string, startBrace: number): number {
  if (src[startBrace] !== "{") return startBrace;
  let depth = 1;
  let i = startBrace + 1;
  while (i < src.length && depth > 0) {
    if (src[i] === "\\" && i + 1 < src.length) {
      i += 2;
      continue;
    }
    if (src[i] === "{") depth++;
    else if (src[i] === "}") depth--;
    i++;
  }
  return i;
}

function stripMathbinBuildrel(input: string): string {
  let out = input;
  let from = 0;
  while (true) {
    const idx = out.indexOf("\\mathbin", from);
    if (idx === -1) break;
    const after = out.slice(idx + 8);
    const braceMatch = after.match(/^\s*\{/);
    if (!braceMatch) {
      from = idx + 8;
      continue;
    }
    const openBrace = idx + 8 + braceMatch[0].length - 1;
    const endBrace = wrapBalancedArg(out, openBrace);
    if (endBrace <= openBrace + 1 || out[endBrace - 1] !== "}") {
      from = idx + 8;
      continue;
    }
    const inner = out.slice(openBrace + 1, endBrace - 1);
    if (/\\buildrel[\s\S]*\\rightarrow[\s\S]*\\leftarrow/.test(inner)) {
      out = out.slice(0, idx) + "\\rightleftharpoons" + out.slice(endBrace);
      from = idx + 16;
    } else {
      from = endBrace;
    }
  }
  return out;
}

function fixNestedScriptDollars(input: string): string {
  let out = stripMathbinBuildrel(input)
    // Convert scraped MathType \raise/\lower fractions before $ splitting
    .replace(
      /\{\s*\\raise[^}]*\}\\hbox\{\s*(?:\$\\scriptstyle\s*)?([^}$]+)\$?\s*\}\s*\\kern[^/]+\/\s*\\kern[^\n\\]+\s*\\lower[^}]*\}\\hbox\{\s*(?:\$\\scriptstyle\s*)?([^}$]+)\$?\s*\}\s*\}/gs,
      "\\frac{$1}{$2}"
    )
    .replace(
      /\{\s*\\scriptstyle\s+([^}\\]+?)\s*\\kern[^/]+\/\s*\\kern[^\s{}]+\s*\\scriptstyle\s+([^}\\]+?)\s*\}/g,
      "\\frac{$1}{$2}"
    )
    // Convert scraped inline double-dollar scripts: $$_{2}$$ -> $_{2}$, $$^{-}$$ -> $^{-}$
    .replace(/\$\$([_^]\{(?:[^{}]|\{[^{}]*\})*\})\$\$/g, (_m, script: string) => `$${script}$`)
    // Merge $\command$$_{sub}$ -> $\command_{sub}$ cleanly
    .replace(
      /\$([^$\n]{1,60})\$\$([_^]\{(?:[^{}]|\{[^{}]*\})*\})\$\$/g,
      (_m, body: string, script: string) => `$${body}${script}$`
    )
    .replace(
      /\$([^$\n]{1,60})\$\$([_^]\{(?:[^{}]|\{[^{}]*\})*\})\$/g,
      (_m, body: string, script: string) => `$${body}${script}$`
    );

  // Strip stray `\$` on lines with odd number of unescaped `$` (e.g. `\therefore\ \$Acceleration`)
  out = out
    .split("\n")
    .map((line) => {
      if (!line.includes("\\$")) return line;
      const unescapedCount = (line.match(/(?<!\\)\$/g) || []).length;
      if (unescapedCount % 2 === 1) {
        return line.replace(/\\\$(?=\s*(?:\$|[A-Za-z]|$))/, "$");
      }
      return line;
    })
    .join("\n");

  // Fix $(^|_){ ... with arbitrary nested $ inside ... } (even if trailing $ is missing)
  let res = "";
  let i = 0;
  while (i < out.length) {
    if (out[i] === "$" && (out[i + 1] === "^" || out[i + 1] === "_") && out[i + 2] === "{") {
      const op = out[i + 1];
      const braceEnd = wrapBalancedArg(out, i + 2);
      if (braceEnd > i + 2 && out[braceEnd - 1] === "}") {
        const inner = out.slice(i + 3, braceEnd - 1).replace(/\$/g, "");
        res += `$${op}{${inner}}$`;
        i = out[braceEnd] === "$" ? braceEnd + 1 : braceEnd;
        continue;
      }
    }
    res += out[i++];
  }

  // When inline TeX lines glue `\sigma` / `\mathrm{H}` directly onto `$_{...}$` or `$$^{...}$`, unwrap the glue `$`
  res = res
    .replace(
      /(\\[A-Za-z]+(?:\s*\{(?:[^{}]|\{[^{}]*\})*\})*)\s*\$\$?([_^]\{(?:[^{}]|\{[^{}]*\})*\})\$?/g,
      "$1$2"
    )
    .replace(
      /(\{[^}\n]*\\[A-Za-z]+[^}\n]*)\$\$([_^]\{(?:[^{}]|\{[^{}]*\})*\})\$/g,
      "$1$2"
    )
    .replace(
      /(\\[A-Za-z]+\s*\{[^{}\n]*?)\$([_^]\{(?:[^{}]|\{[^{}]*\})*\})\$([^{}\n]*\})/g,
      "$1$2$3"
    );

  // Separate `$$` right before a fresh TeX command (e.g. `K_{a_3}$$\mathrm{H}`) into a clean break
  res = res.replace(/\$\$(?=\\(?:mathrm|sigma|pi|theta|alpha|beta|gamma|Delta|frac|left|sum|int)\b)/g, "$$\n");

  // Collapse adjacent inline-close + inline-open `$$` (e.g. $_{3}$$^{-}$) when not a standalone block
  res = res.replace(/\$([^$\n]{1,80})\$\$(?=[^$\n]{1,80}\$)/g, (_m, body: string) => `$${body}$ $`);

  // Collapse `\left( ... \right)$` containing inner stray single script `$` (not crossing `$$`) into one clean `$ ... $` block
  res = res.replace(
    /(?<!\$)\\left\((?:[^$\n]|\$(?!\$)[^$\n]*\$(?!\$))+\\right\)\$/g,
    (m) => `$${m.replace(/\$/g, "")}$`
  );

  // Clean lines that open with `$$` or `=` and have raw TeX commands mixed with scattered `$`
  res = res
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed.includes("\\")) return line;
      if (/^(?:\$\$|=|\{|\})/.test(trimmed) && /\\(?:sigma|pi|mathrm|rightleftharpoons|frac|sum|left|times|Delta)(?![A-Za-z])/.test(trimmed)) {
        const dollarStripped = trimmed.replace(/\$/g, "");
        return `$${dollarStripped}$`;
      }
      if (/^\\(?:mathrm|sigma|pi)\b/.test(trimmed) && /\\(?:rightleftharpoons|frac|=)/.test(trimmed)) {
        const dollarStripped = trimmed.replace(/\$/g, "");
        return `$${dollarStripped}$`;
      }
      // If a single-line paragraph has an unclosed trailing `$...` without `$$` or `\begin`, close it at EOL
      const singleDollars = (line.match(/(?<!\\)(?<!\$)\$(?!\$)/g) || []).length;
      if (
        singleDollars % 2 === 1 &&
        !line.includes("$$") &&
        !/\\begin\{|\\end\{/.test(line) &&
        /\$[^$\n]*\\[A-Za-z][^$\n]*$/.test(line)
      ) {
        return `${line}$`;
      }
      return line;
    })
    .join("\n");

  return res;
}

function wrapRawTexInProseChunk(chunk: string): string {
  // Wrap standalone simple chemical/unit scripts outside $...$ (e.g. NH_4, NaNO_2, 2NaN_3, m/s^2)
  let processed = chunk.replace(
    /(?<![A-Za-z0-9$\\/])((?:[A-Z][a-z0-9()]*|\d*[A-Z][A-Za-z0-9()]*)(?:_[0-9A-Za-z]+|\^[0-9A-Za-z+\-]+)+(?:\s*(?:[+\-=]|->)\s*(?:[A-Z][a-z0-9()]*|\d*[A-Z][A-Za-z0-9()]*)(?:_[0-9A-Za-z]+|\^[0-9A-Za-z+\-]+)*)*)(?![A-Za-z0-9_])/g,
    (m) => (m.includes("\\") ? m : `$${m}$`)
  );
  processed = processed.replace(
    /(?<![A-Za-z0-9$\\])(\b[a-zA-Z]{1,3}\/[a-zA-Z]{1,3}\^\{?-?\d+\}?|\b[a-zA-Z]_[1-9]\b)(?![A-Za-z0-9_])/g,
    (m) => `$${m}$`
  );

  if (!processed.includes("\\")) return processed;

  // 1. If the entire chunk is a single raw TeX formula (like MCQ options "\sqrt{5} + 1" or "1 + \frac{\pi}{2}")
  const trimmed = processed.trim();
  const hasProseWord = /\b(?!(?:sin|cos|tan|csc|sec|cot|log|lim|sum|int|det|adj|min|max|mod|arg|deg|exp|inf|sup|diag|dim|ker|gcd|lcm|left|right|over|frac|tfrac|dfrac|sqrt|binom|begin|end|matrix|pmatrix|bmatrix|cases|aligned|mathbb|mathbf|mathrm|text|cdot|times|alpha|beta|gamma|delta|theta|lambda|omega|sigma|Sigma|Delta|pi|infty|neq|geq|leq|approx|equiv|to|rightarrow|Rightarrow|bigl|bigr|displaystyle|therefore|because|for|and|or)\b)[A-Za-z]{3,}\b/.test(
    trimmed
  );
  if (!hasProseWord && /\\(?:over|frac|tfrac|dfrac|sqrt|binom|begin|left|sum|int|lim|cdot|times|mathbb|mathbf|alpha|beta|theta|lambda|omega|pi|Delta|Sigma|sin|cos|tan|to|le|ge|neq)\b/.test(trimmed)) {
    return `$${trimmed}$`;
  }

  // 2. Clean Answer Key suffix with raw TeX (e.g. "Official ... Answer Key: \frac{9}{4}.")
  let out = processed.replace(
    /(Answer Key:\s*)([^\n.$]*\\(?:over|frac|tfrac|dfrac|sqrt|binom|pi|alpha|beta|theta|lambda|times|cdot|mathbb)[^\n.$]*?)(\.?)(?=\s*$|\n)/gm,
    (_m, pfx: string, expr: string, dot: string) => `${pfx}$${expr.trim()}$${dot}`
  );

  // 3. Wrap raw \begin{env}...\end{env} blocks outside $...$
  out = out.replace(
    /\\begin\{(matrix|pmatrix|bmatrix|vmatrix|cases|aligned)\}[\s\S]*?\\end\{\1\}/g,
    (m) => `$${m}$`
  );

  // 4. Wrap raw {{...} \over ...} braced fraction chains outside $...$
  if (/\\over\b/.test(out)) {
    let rebuilt = "";
    let i = 0;
    while (i < out.length) {
      if (out[i] === "{" && out[i + 1] === "{") {
        const end = wrapBalancedArg(out, i);
        const seg = out.slice(i, end);
        if (/\\over\b/.test(seg)) {
          rebuilt += `$${seg}$`;
          i = end;
          continue;
        }
      }
      rebuilt += out[i++];
    }
    out = rebuilt;
  }

  // 5. Wrap remaining standalone \frac / \tfrac / \binom / \sqrt / Greek / symbol TeX outside any $...$
  if (/\\(?:frac|tfrac|dfrac|binom|sqrt|int|sum|lim|sigma|pi|theta|alpha|beta|gamma|delta|omega|lambda|times|cdot|therefore|because|rightarrow|Rightarrow|to|le|ge|leq|geq|neq|approx|equiv)\b/.test(out)) {
    const parts = out.split(/(\$[^$\n]*\$)/g);
    out = parts
      .map((part, idx) => {
        if (idx % 2 === 1) return part;
        return part
          .replace(
            /(?:[0-9A-Za-z]+\s*[+\-=]\s*)?\\(?:[td]?frac|binom)\s*\{(?:[^{}]|\{[^{}]*\})*\}\s*\{(?:[^{}]|\{[^{}]*\})*\}|\\sqrt(?:\[[^\]]*\])?\s*\{(?:[^{}]|\{[^{}]*\})*\}/g,
            (m) => `$${m.trim()}$`
          )
          .replace(
            /\\(?:sigma|pi|theta|alpha|beta|gamma|delta|omega|lambda|Sigma|Delta|times|cdot|therefore|because|rightarrow|Rightarrow|leq|geq|neq|approx|equiv)(?:\s*[_^]\{(?:[^{}]|\{[^{}]*\})*\})?/g,
            (m) => `$${m.trim()}$`
          );
      })
      .join("");
  }

  return out;
}

function splitProtectedAndClean(input: string, transformOutside: (s: string) => string): string {
  const out: string[] = [];
  let i = 0;
  let proseBuf = "";

  const flushProse = () => {
    if (proseBuf) {
      out.push(transformOutside(proseBuf));
      proseBuf = "";
    }
  };

  while (i < input.length) {
    if (input.startsWith("![", i)) {
      const m = input.slice(i).match(/^!\[[^\]]*\]\(https?:\/\/[^\s)]+\)/);
      if (m) {
        flushProse();
        out.push(m[0]);
        i += m[0].length;
        continue;
      }
    }
    if (input[i] === "$" && input[i + 1] === "$") {
      const end = input.indexOf("$$", i + 2);
      if (end !== -1) {
        flushProse();
        out.push(input.slice(i, end + 2));
        i = end + 2;
        continue;
      }
    }
    if (input[i] === "$") {
      const end = input.indexOf("$", i + 1);
      if (end !== -1) {
        const inner = input.slice(i + 1, end);
        if (!inner.includes("\n")) {
          flushProse();
          out.push(input.slice(i, end + 1));
          i = end + 1;
          continue;
        }
        if (
          /\\(?:begin\{|matrix\s*\{)/.test(inner) &&
          !inner.includes("$$") &&
          !inner.includes("\n\n") &&
          inner.length < 1500
        ) {
          flushProse();
          out.push(`$$\n${inner.trim()}\n$$`);
          i = end + 1;
          continue;
        }
        if (inner.length < 220 && inner.trimEnd().indexOf("\n") === -1 && !inner.includes("$$")) {
          flushProse();
          out.push(`$${inner.trim()}$`);
          i = end + 1;
          continue;
        }
      }
    }
    proseBuf += input[i++];
  }

  flushProse();
  return out.join("");
}

function preCleanInput(raw: string): string {
  let pre = fixNestedScriptDollars(
    raw
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "\n")
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "\n")
      .replace(/<picture\b[^>]*>[\s\S]*?<\/picture>/gi, "")
      .replace(/<source\b[^>]*>/gi, "")
      .replace(/<\/?br[a-z]?\s*\/?>/gi, "\n")
      .replace(/<\/?k\.e\.>/gi, (m) => (m.startsWith("</") ? "" : "<K.E.>"))
      .replace(/\$\\\$/g, "$")
      // Fix accidental escaped dollar closing math right before whitespace/another $/newline
      .replace(/(\$[^$\n]+?)\\\$(?=\s*(?:\$|\n|$))/g, "$1$")
      .replace(/\\\((.+?)\\\)/gs, (_, inner) => `$${inner}$`)
      .replace(/\\\[(.+?)\\\]/gs, (_, inner) => `$$${inner}$$`)
      .replace(
        /\b(Then|And|If|For|Let|So|Since|Where)(\\(?:sum|lim|int|prod|max|min|frac|sqrt|vec|overrightarrow))\b/g,
        "$1 $2"
      )
  );

  // Clean nested $ inside $^{$\alpha$}$ and $_{${1 \over 2}$}$
  for (let pass = 0; pass < 2; pass++) {
    pre = pre.replace(/\$([_^])\{((?:[^{}]|\{[^{}]*\})*)\}\$/g, (_m, op: string, inner: string) => {
      return `$${op}{${inner.replace(/\$/g, "")}}$`;
    });
  }

  // Collapse inline `$` accidentally embedded inside \left| ... \right| display equations
  pre = pre.replace(
    /\$\$=?\s*\\left\|([\s\S]*?)\\right\|\s*\$?/g,
    (m) => `$$${m.slice(2).replace(/\$/g, "").trim()}$$`
  );

  // Split triple $$$ into closing $ + opening $$ when an inline $ block is open before $$$
  pre = pre.replace(/\${4,}/g, () => "$$");
  pre = pre.replace(/([^\s$])\$\$\$/g, (_m, ch: string) => `${ch}$ $$`);

  const fixed = fixStrayDollarsInBracedMath(
    pre.replace(
      /(?<=[^\s$])\$\$(?=\\(?:to|longrightarrow|rightarrow|Rightarrow|because|therefore|times|approx|equiv|sim|propto|pm|mp|cup|cap|in|notin|frac|mathrm|text|sqrt|left))/g,
      "$ $"
    )
  );

  // Left-to-right protection preserves $\Delta$$_{0}$ and upgrades multiline \matrix/$ blocks cleanly
  return splitProtectedAndClean(fixed, wrapRawTexInProseChunk);
}

const HF_DIAGRAM_PREFIX = "https://huggingface.co/datasets/soughed/jee-main-questions/";
const IMG_PLACEHOLDER_RE = /\u0000IMG_(\d+)\u0000/g;

function renderImageTag(alt: string, rawUrl: string): string {
  const safeAlt = alt
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const safeRaw = rawUrl
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const displaySrc = rawUrl.startsWith(HF_DIAGRAM_PREFIX)
    ? `/api/diagram?u=${encodeURIComponent(rawUrl)}`
    : safeRaw;

  return `<img src="${displaySrc}" data-raw="${safeRaw}" alt="${safeAlt}" loading="lazy" onerror="if(!this.dataset.fb&&this.dataset.raw){this.dataset.fb='1';this.src=this.dataset.raw;}else{this.style.display='none';}" class="my-3 block max-h-80 w-auto max-w-full rounded-xl border border-[#36271C] bg-white p-2.5 object-contain shadow-sm" />`;
}

function renderInlineAndDisplay(input: string): string {
  // Isolate Markdown images before $...$ math parsing so stray unclosed $ never swallows a diagram
  const extractedImages: Array<{ alt: string; url: string }> = [];
  const shielded = input.replace(/!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g, (_m, alt: string, url: string) => {
    const idx = extractedImages.length;
    extractedImages.push({ alt, url });
    return `\n\u0000IMG_${idx}\u0000\n`;
  });

  const tokens: Array<{ type: "text" | "inline" | "display" | "img"; content: string }> = [];
  let i = 0;

  while (i < shielded.length) {
    if (shielded[i] === "\u0000" && shielded.startsWith("\u0000IMG_", i)) {
      const endMarker = shielded.indexOf("\u0000", i + 5);
      if (endMarker !== -1) {
        tokens.push({ type: "img", content: shielded.slice(i + 5, endMarker) });
        i = endMarker + 1;
        continue;
      }
    }
    if (shielded[i] === "$" && shielded[i + 1] === "$") {
      const end = shielded.indexOf("$$", i + 2);
      if (end !== -1 && !shielded.slice(i + 2, end).includes("\u0000IMG_")) {
        tokens.push({ type: "display", content: shielded.slice(i + 2, end) });
        i = end + 2;
        continue;
      }
    }
    if (shielded[i] === "$") {
      const end = shielded.indexOf("$", i + 1);
      if (
        end !== -1 &&
        !shielded.slice(i + 1, end).includes("\n") &&
        !shielded.slice(i + 1, end).includes("\u0000IMG_")
      ) {
        tokens.push({ type: "inline", content: shielded.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }
    const nextDollar = shielded.indexOf("$", i + 1);
    const nextImg = shielded.indexOf("\u0000IMG_", i + 1);
    let nextBreak = -1;
    if (nextDollar !== -1 && nextImg !== -1) nextBreak = Math.min(nextDollar, nextImg);
    else if (nextDollar !== -1) nextBreak = nextDollar;
    else if (nextImg !== -1) nextBreak = nextImg;

    if (nextBreak === -1) {
      tokens.push({ type: "text", content: shielded.slice(i) });
      break;
    } else {
      tokens.push({ type: "text", content: shielded.slice(i, nextBreak) });
      i = nextBreak;
    }
  }

  return tokens
    .map((tok) => {
      if (tok.type === "img") {
        const entry = extractedImages[Number(tok.content)];
        return entry ? renderImageTag(entry.alt, entry.url) : "";
      }
      if (tok.type === "display") {
        return renderTexSegment(tok.content, true);
      }
      if (tok.type === "inline") {
        return renderTexSegment(tok.content, false);
      }
      return tok.content
        .replace(IMG_PLACEHOLDER_RE, (_m, idxStr: string) => {
          const entry = extractedImages[Number(idxStr)];
          return entry ? renderImageTag(entry.alt, entry.url) : "";
        })
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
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

  return (
    <span
      className={`inline-block max-w-full break-words [overflow-wrap:anywhere] ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
