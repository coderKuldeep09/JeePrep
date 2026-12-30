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

function renderTexSegment(tex: string, displayMode: boolean): string {
  const cleaned = tex
    .replace(/\\buildrel\s*\{([^}]*)\}\s*\\over\s*(?:\\longrightarrow|\\to)\b/gs, "\\xrightarrow{$1}")
    .replace(/\\buildrel\s*(\\[a-zA-Z]+|[^\s\\]+)\s*\\over\s*(?:\\longrightarrow|\\to)\b/gs, "\\xrightarrow{$1}")
    .replace(/\\buildrel\s*\\,\s*\\over\s*(?:\\longrightarrow|\\to)\b/gs, "\\longrightarrow")
    .replace(/\\mspace\s*\{[^}]*\}/g, " ")
    .replace(/_{3,}/g, "\\text{ \\_\\_\\_\\_ }")
    .trim();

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
  return raw
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "\n")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "\n")
    .replace(/<picture\b[^>]*>[\s\S]*?<\/picture>/gi, "")
    .replace(/<source\b[^>]*>/gi, "")
    .replace(/<\/?br\s*\/?>/gi, "\n")
    .replace(/\\\((.+?)\\\)/gs, (_, inner) => `$${inner}$`)
    .replace(/\\\[(.+?)\\\]/gs, (_, inner) => `$$${inner}$$`);
}

export function MathText({ text, className = "" }: MathTextProps) {
  const html = useMemo(() => {
    if (!text) return "";

    const normalizedText = preCleanInput(text);

    const tokens: Array<{ type: "text" | "inline" | "display"; content: string }> = [];
    let i = 0;

    while (i < normalizedText.length) {
      if (normalizedText[i] === "$" && normalizedText[i + 1] === "$") {
        const end = normalizedText.indexOf("$$", i + 2);
        if (end !== -1) {
          tokens.push({ type: "display", content: normalizedText.slice(i + 2, end) });
          i = end + 2;
          continue;
        }
      }
      if (normalizedText[i] === "$") {
        const end = normalizedText.indexOf("$", i + 1);
        if (end !== -1 && !normalizedText.slice(i + 1, end).includes("\n")) {
          tokens.push({ type: "inline", content: normalizedText.slice(i + 1, end) });
          i = end + 1;
          continue;
        }
      }
      const nextDollar = normalizedText.indexOf("$", i + 1);
      if (nextDollar === -1) {
        tokens.push({ type: "text", content: normalizedText.slice(i) });
        break;
      } else {
        tokens.push({ type: "text", content: normalizedText.slice(i, nextDollar) });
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
        const escaped = tok.content
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(
            /!\[([^\]]*)\]\((https:\/\/[^\s)]+)\)/g,
            '<img src="$2" alt="$1" loading="lazy" class="my-2.5 max-h-72 max-w-full rounded-xl border border-[#36271C] bg-[#FAF6F0] p-2" />'
          )
          .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
          .replace(/\n/g, "<br />");
        return escaped;
      })
      .join("");
  }, [text]);

  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
