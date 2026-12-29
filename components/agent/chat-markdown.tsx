"use client";

import React from "react";

interface ChatMarkdownProps {
  text: string;
}

/**
 * Renders inline markdown (**bold**, *italic*, `code`, [label](https://...))
 * safely as React elements with zero raw `**` symbols and no HTML injection.
 */
export function renderInlineMarkdown(line: string, keyPrefix: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const pattern =
    /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\n]+\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\))/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIdx = 0;

  while ((match = pattern.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(line.slice(lastIndex, match.index));
    }

    const full = match[0];
    const key = `${keyPrefix}-${tokenIdx++}`;

    if (
      (full.startsWith("**") && full.endsWith("**")) ||
      (full.startsWith("__") && full.endsWith("__"))
    ) {
      tokens.push(
        <strong key={key} className="font-semibold text-[#121738]">
          {full.slice(2, -2)}
        </strong>,
      );
    } else if (full.startsWith("`") && full.endsWith("`")) {
      tokens.push(
        <code
          key={key}
          className="rounded bg-black/[0.06] px-1.5 py-0.5 font-mono text-[12px] text-[#121738]"
        >
          {full.slice(1, -1)}
        </code>,
      );
    } else if (full.startsWith("*") && full.endsWith("*")) {
      tokens.push(
        <em key={key} className="italic">
          {full.slice(1, -1)}
        </em>,
      );
    } else if (match[2] && match[3]) {
      tokens.push(
        <a
          key={key}
          href={match[3]}
          target="_blank"
          rel="noreferrer"
          className="font-medium underline"
          style={{ color: "var(--link)" }}
        >
          {match[2]}
        </a>,
      );
    } else {
      tokens.push(full);
    }

    lastIndex = match.index + full.length;
  }

  if (lastIndex < line.length) {
    tokens.push(line.slice(lastIndex));
  }

  return tokens;
}

/**
 * Lightweight, safe Markdown renderer for PocketCap agent messages.
 * Supports paragraphs, bullet lists, numbered lists, bold, italic, inline code, and https links.
 */
export function ChatMarkdown({ text }: ChatMarkdownProps) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];

  let i = 0;
  let blockIdx = 0;

  while (i < lines.length) {
    const rawLine = lines[i] ?? "";
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Unordered list (- item or * item)
    if (/^[-*]\s+/.test(trimmed)) {
      const items: React.ReactNode[] = [];
      let itemIdx = 0;
      while (i < lines.length && /^[-*]\s+/.test((lines[i] ?? "").trim())) {
        const content = (lines[i] ?? "").trim().replace(/^[-*]\s+/, "");
        items.push(
          <li key={`ul-${blockIdx}-${itemIdx}`} className="leading-relaxed">
            {renderInlineMarkdown(content, `ul-${blockIdx}-${itemIdx}`)}
          </li>,
        );
        itemIdx++;
        i++;
      }
      blocks.push(
        <ul key={`b-${blockIdx++}`} className="list-disc space-y-1 pl-4">
          {items}
        </ul>,
      );
      continue;
    }

    // Ordered list (1. item)
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: React.ReactNode[] = [];
      let itemIdx = 0;
      while (i < lines.length && /^\d+\.\s+/.test((lines[i] ?? "").trim())) {
        const content = (lines[i] ?? "").trim().replace(/^\d+\.\s+/, "");
        items.push(
          <li key={`ol-${blockIdx}-${itemIdx}`} className="leading-relaxed">
            {renderInlineMarkdown(content, `ol-${blockIdx}-${itemIdx}`)}
          </li>,
        );
        itemIdx++;
        i++;
      }
      blocks.push(
        <ol key={`b-${blockIdx++}`} className="list-decimal space-y-1 pl-4">
          {items}
        </ol>,
      );
      continue;
    }

    // Headings (# / ## / ###)
    const headingMatch = trimmed.match(/^#{1,3}\s+(.*)$/);
    if (headingMatch?.[1]) {
      blocks.push(
        <div
          key={`b-${blockIdx++}`}
          className="font-display text-[14px] font-semibold text-[#121738]"
        >
          {renderInlineMarkdown(headingMatch[1], `h-${blockIdx}`)}
        </div>,
      );
      i++;
      continue;
    }

    // Regular paragraph (group consecutive plain lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      (lines[i] ?? "").trim() !== "" &&
      !/^[-*]\s+/.test((lines[i] ?? "").trim()) &&
      !/^\d+\.\s+/.test((lines[i] ?? "").trim()) &&
      !/^#{1,3}\s+/.test((lines[i] ?? "").trim())
    ) {
      paraLines.push((lines[i] ?? "").trim());
      i++;
    }

    const pKey = `p-${blockIdx++}`;
    blocks.push(
      <p key={pKey} className="leading-relaxed">
        {paraLines.map((pl, idx) => (
          <React.Fragment key={`${pKey}-${idx}`}>
            {idx > 0 && <br />}
            {renderInlineMarkdown(pl, `${pKey}-${idx}`)}
          </React.Fragment>
        ))}
      </p>,
    );
  }

  return <div className="space-y-2">{blocks}</div>;
}
