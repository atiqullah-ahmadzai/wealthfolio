import React from "react";

function renderInline(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = regex.exec(text);
  let key = 0;

  while (match !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={key++} className="font-semibold text-foreground">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={key++}
          className="rounded bg-muted px-1 py-0.5 font-mono text-[11px] font-medium text-foreground"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push(
        <em key={key++} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    }
    lastIndex = match.index + token.length;
    match = regex.exec(text);
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}

export function StudioMarkdown({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const raw = lines[i] ?? "";
    const trimmed = raw.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Headings
    if (trimmed.startsWith("### ")) {
      blocks.push(
        <h4 key={key++} className="text-xs font-semibold text-foreground mt-2 mb-1">
          {renderInline(trimmed.slice(4))}
        </h4>,
      );
      i += 1;
      continue;
    }
    if (trimmed.startsWith("## ")) {
      blocks.push(
        <h3 key={key++} className="text-xs font-semibold text-foreground mt-2.5 mb-1">
          {renderInline(trimmed.slice(3))}
        </h3>,
      );
      i += 1;
      continue;
    }
    if (trimmed.startsWith("# ")) {
      blocks.push(
        <h2 key={key++} className="text-sm font-semibold text-foreground mt-2.5 mb-1">
          {renderInline(trimmed.slice(2))}
        </h2>,
      );
      i += 1;
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: React.ReactNode[] = [];
      while (i < lines.length && /^[-*•]\s+/.test((lines[i] ?? "").trim())) {
        const itemText = (lines[i] ?? "").trim().replace(/^[-*•]\s+/, "");
        items.push(
          <li key={items.length} className="leading-relaxed">
            {renderInline(itemText)}
          </li>,
        );
        i += 1;
      }
      blocks.push(
        <ul key={key++} className="list-disc pl-4 my-1.5 space-y-0.5">
          {items}
        </ul>,
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: React.ReactNode[] = [];
      while (i < lines.length && /^\d+\.\s+/.test((lines[i] ?? "").trim())) {
        const itemText = (lines[i] ?? "").trim().replace(/^\d+\.\s+/, "");
        items.push(
          <li key={items.length} className="leading-relaxed">
            {renderInline(itemText)}
          </li>,
        );
        i += 1;
      }
      blocks.push(
        <ol key={key++} className="list-decimal pl-4 my-1.5 space-y-0.5">
          {items}
        </ol>,
      );
      continue;
    }

    // Paragraph
    blocks.push(
      <p key={key++} className="leading-relaxed my-1 first:mt-0 last:mb-0">
        {renderInline(trimmed)}
      </p>,
    );
    i += 1;
  }

  return (
    <div className="aui-md prose prose-sm dark:prose-invert max-w-none text-xs leading-relaxed">
      {blocks}
    </div>
  );
}
