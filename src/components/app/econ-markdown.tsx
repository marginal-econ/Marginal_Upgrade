import React from "react";

import { prettifyEconNotation } from "@/lib/chat-quiz";

/**
 * Bulletproof inline formatter:
 * 1. Protects economics star symbols (A*, P*, Q*, Y*, W*, E*, r*, u*) so they NEVER trigger markdown italic/bold.
 * 2. Renders **bold**, `code`, and *italic* cleanly.
 * 3. Strips any stray unmatched `**` or `*` so raw markdown artifacts NEVER appear on screen.
 */
export function renderInlineFormatting(raw: string): React.ReactNode[] {
  const STAR_SENTINEL = "\uE001";
  const normalized = prettifyEconNotation(raw).replace(
    /\b([APQYWERru]|Band\s*A)\*(?![a-zA-Z0-9])/g,
    `$1${STAR_SENTINEL}`,
  );

  const restoreStar = (s: string) =>
    s
      .replace(/\*\*/g, "")
      .replace(/(^|\s)\*(?=\s|$)/g, "$1")
      .replace(new RegExp(STAR_SENTINEL, "g"), "*");

  const parts: React.ReactNode[] = [];
  const tokenRegex = /\*\*([^*]+?)\*\*|`([^`]+?)`|(?<!\w)\*([^\s*][^*]*?[^\s*]|[^\s*])\*(?!\w)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = tokenRegex.exec(normalized)) !== null) {
    if (match.index > last) {
      parts.push(restoreStar(normalized.slice(last, match.index)));
    }
    if (match[1] !== undefined) {
      parts.push(
        <strong key={key++} className="font-semibold text-foreground">
          {restoreStar(match[1])}
        </strong>,
      );
    } else if (match[2] !== undefined) {
      parts.push(
        <code
          key={key++}
          className="px-1.5 py-0.5 rounded bg-muted/80 border border-border/60 font-mono text-[12px] text-foreground"
        >
          {restoreStar(match[2])}
        </code>,
      );
    } else if (match[3] !== undefined) {
      parts.push(
        <em key={key++} className="italic text-foreground/95">
          {restoreStar(match[3])}
        </em>,
      );
    }
    last = match.index + match[0].length;
  }

  if (last < normalized.length) {
    parts.push(restoreStar(normalized.slice(last)));
  }
  return parts;
}

export function EconMarkdown({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const trimmed = (lines[i] ?? "").trim();
    if (!trimmed) {
      i++;
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      blocks.push(<hr key={key++} className="my-4 border-border/50" />);
      i++;
      continue;
    }

    // Markdown Table
    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|/.test(lines[i + 1] ?? "")
    ) {
      const headerCells = trimmed
        .replace(/^\||\|$/g, "")
        .split("|")
        .map((c) => c.trim());
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && (lines[i] ?? "").trim().includes("|")) {
        bodyRows.push(
          (lines[i] ?? "")
            .trim()
            .replace(/^\||\|$/g, "")
            .split("|")
            .map((c) => c.trim()),
        );
        i++;
      }
      blocks.push(
        <div key={key++} className="my-3.5 overflow-x-auto rounded-xl border border-border/70">
          <table className="w-full text-[13px] border-collapse">
            <thead>
              <tr className="bg-muted/40 border-b border-border/70">
                {headerCells.map((hc, ci) => (
                  <th key={ci} className="px-3.5 py-2 text-left font-semibold text-foreground">
                    {renderInlineFormatting(hc)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {bodyRows.map((row, ri) => (
                <tr key={ri} className="hover:bg-muted/20">
                  {row.map((cell, ci) => (
                    <td key={ci} className="px-3.5 py-2 text-foreground/90">
                      {renderInlineFormatting(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const text = headingMatch[2]!;
      blocks.push(
        <h3
          key={key++}
          className="text-[15px] font-bold tracking-tight text-foreground mt-4 mb-1.5 first:mt-0"
        >
          {renderInlineFormatting(text)}
        </h3>,
      );
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && (lines[i] ?? "").trim().startsWith(">")) {
        quoteLines.push((lines[i] ?? "").trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push(
        <blockquote
          key={key++}
          className="my-3 border-l-2 border-primary/60 pl-3.5 py-1 text-[14px] text-foreground/90 leading-relaxed"
        >
          {renderInlineFormatting(quoteLines.join(" "))}
        </blockquote>,
      );
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test((lines[i] ?? "").trim())) {
        items.push((lines[i] ?? "").trim().replace(/^[-*•]\s+/, ""));
        i++;
      }
      blocks.push(
        <ul key={key++} className="my-2.5 space-y-1.5 pl-5 list-disc marker:text-primary/60">
          {items.map((it, idx) => (
            <li key={idx} className="text-[14.5px] leading-relaxed text-foreground/90">
              {renderInlineFormatting(it)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test((lines[i] ?? "").trim())) {
        items.push((lines[i] ?? "").trim().replace(/^\d+\.\s+/, ""));
        i++;
      }
      blocks.push(
        <ol
          key={key++}
          className="my-2.5 space-y-2 pl-5 list-decimal marker:font-semibold marker:text-primary"
        >
          {items.map((it, idx) => (
            <li key={idx} className="text-[14.5px] leading-relaxed text-foreground/90">
              {renderInlineFormatting(it)}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    // Paragraph
    const paraLines: string[] = [trimmed];
    i++;
    while (
      i < lines.length &&
      (lines[i] ?? "").trim() &&
      !/^(#{1,4}\s+|[-*•]\s+|\d+\.\s+|>|---+$)/.test((lines[i] ?? "").trim())
    ) {
      paraLines.push((lines[i] ?? "").trim());
      i++;
    }
    blocks.push(
      <p key={key++} className="my-2.5 first:mt-0 text-[14.5px] leading-[1.7] text-foreground/90">
        {renderInlineFormatting(paraLines.join(" "))}
      </p>,
    );
  }

  return <div>{blocks}</div>;
}
