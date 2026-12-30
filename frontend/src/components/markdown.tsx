import { Fragment, type ReactNode } from "react";
import { cn } from "@/lib/utils";

function inline(text: string, keyBase: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const regex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = regex.exec(text))) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    const token = match[0];
    const key = `${keyBase}-i${i++}`;
    if (token.startsWith("`")) {
      parts.push(
        <code
          key={key}
          className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("**")) {
      parts.push(
        <strong key={key} className="font-semibold text-foreground">
          {token.slice(2, -2)}
        </strong>,
      );
    } else {
      parts.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    }
    last = match.index + token.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

export function Markdown({ source, className }: { source: string; className?: string }) {
  const lines = source.split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";

    if (line.startsWith("```")) {
      const lang = line.slice(3).trim();
      const body: string[] = [];
      i++;
      while (i < lines.length && !(lines[i] ?? "").startsWith("```")) body.push(lines[i++] ?? "");
      i++;
      blocks.push(
        <pre
          key={key++}
          className="my-4 overflow-x-auto rounded-lg border border-border bg-muted/60 p-4 text-[0.8rem] leading-relaxed"
        >
          {lang && (
            <span className="mb-2 block font-mono text-[0.65rem] uppercase tracking-widest text-muted-foreground">
              {lang}
            </span>
          )}
          <code className="font-mono text-foreground">{body.join("\n")}</code>
        </pre>,
      );
      continue;
    }

    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      const level = (heading[1] ?? "").length;
      const text = inline(heading[2] ?? "", `h${key}`);
      const sizes: string[] = [
        "text-2xl font-semibold tracking-tight mt-2 mb-3",
        "text-xl font-semibold tracking-tight mt-6 mb-2",
        "text-base font-semibold mt-5 mb-2",
        "text-sm font-semibold uppercase tracking-wide mt-4 mb-1",
      ];
      const Tag = (["h1", "h2", "h3", "h4"] as const)[level - 1] ?? "h3";
      blocks.push(
        <Tag key={key++} className={cn(sizes[level - 1] ?? "", "text-foreground")}>
          {text}
        </Tag>,
      );
      i++;
      continue;
    }

    if (line.startsWith("> ")) {
      const body: string[] = [];
      while (i < lines.length && (lines[i] ?? "").startsWith("> "))
        body.push((lines[i++] ?? "").slice(2));
      blocks.push(
        <blockquote
          key={key++}
          className="my-4 border-l-2 border-primary/60 bg-primary-soft/30 py-2 pl-4 text-muted-foreground italic"
        >
          {inline(body.join(" "), `q${key}`)}
        </blockquote>,
      );
      continue;
    }

    if (line.trim().startsWith("|")) {
      const rows: string[] = [];
      while (i < lines.length && (lines[i] ?? "").trim().startsWith("|"))
        rows.push(lines[i++] ?? "");
      const cells = rows
        .filter((r) => !/^\s*\|[\s:|-]+\|\s*$/.test(r))
        .map((r) =>
          r
            .trim()
            .slice(1, -1)
            .split("|")
            .map((c) => c.trim()),
        );
      const [head, ...body] = cells;
      blocks.push(
        <div key={key++} className="my-4 overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/60">
              <tr>
                {head?.map((c, ci) => (
                  <th key={ci} className="px-3 py-2 text-left font-medium text-foreground">
                    {inline(c, `th${ci}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {body.map((row, ri) => (
                <tr key={ri} className="border-t border-border">
                  {row.map((c, ci) => (
                    <td key={ci} className="px-3 py-2 text-muted-foreground">
                      {inline(c, `td${ri}-${ci}`)}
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

    if (/^\s*[-*]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
      const ordered = /^\s*\d+\.\s+/.test(line);
      const items: string[] = [];
      while (
        i < lines.length &&
        (ordered ? /^\s*\d+\.\s+/.test(lines[i] ?? "") : /^\s*[-*]\s+/.test(lines[i] ?? ""))
      ) {
        items.push((lines[i++] ?? "").replace(/^\s*(?:[-*]|\d+\.)\s+/, ""));
      }
      const List = ordered ? "ol" : "ul";
      blocks.push(
        <List
          key={key++}
          className={cn(
            "my-3 space-y-1.5 pl-5 text-muted-foreground",
            ordered ? "list-decimal" : "list-disc",
          )}
        >
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {inline(item, `li${key}-${idx}`)}
            </li>
          ))}
        </List>,
      );
      continue;
    }

    if (!line.trim()) {
      i++;
      continue;
    }

    const para: string[] = [];
    while (
      i < lines.length &&
      (lines[i] ?? "").trim() &&
      !/^(#|>|```|\||\s*[-*]\s|\s*\d+\.\s)/.test(lines[i] ?? "")
    ) {
      para.push(lines[i++] ?? "");
    }
    blocks.push(
      <p key={key++} className="my-3 leading-relaxed text-muted-foreground">
        {inline(para.join(" "), `p${key}`)}
      </p>,
    );
  }

  return (
    <div className={cn("text-[0.95rem]", className)}>
      {blocks.map((b, idx) => (
        <Fragment key={idx}>{b}</Fragment>
      ))}
    </div>
  );
}
