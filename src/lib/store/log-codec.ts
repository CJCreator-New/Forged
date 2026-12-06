import { EDIT_RATINGS, type EditRating, type Platform, type PostLength } from "../schemas/enums";

export const LOG_COLUMNS = [
  "date",
  "post_id",
  "platform",
  "topic",
  "format",
  "length",
  "variant",
  "minutes",
  "edit_rating",
  "reach",
  "followers",
] as const;

export interface LogEntry {
  date: string;
  post_id: string;
  platform: Platform | string;
  topic: string;
  format: "text" | "carousel" | string;
  length: PostLength | string;
  variant: number;
  minutes: number | null;
  edit_rating: EditRating | null;
  reach: number | null;
  followers: number | null;
}

function escapeCell(value: string): string {
  return value.replace(/\r?\n/g, " ").replace(/\|/g, "\\|").trim();
}

function unescapeCell(value: string): string {
  return value.replace(/\\\|/g, "|").trim();
}

function splitRow(line: string): string[] {
  const trimmed = line.trim();
  const inner = trimmed.startsWith("|") ? trimmed.slice(1) : trimmed;
  const body = inner.endsWith("|") ? inner.slice(0, -1) : inner;

  const cells: string[] = [];
  let current = "";
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === "\\" && i + 1 < body.length && body[i + 1] === "|") {
      current += "\\|";
      i++;
    } else if (ch === "|") {
      cells.push(unescapeCell(current));
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(unescapeCell(current));
  return cells;
}

function parseNullableNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed === "-") return null;
  const normalized = trimmed.replace(/,/g, "");
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

function parseEditRating(raw: string): EditRating | null {
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed === "-") return null;
  if ((EDIT_RATINGS as readonly string[]).includes(trimmed)) {
    return trimmed as EditRating;
  }
  return null;
}

function formatNullableNumber(value: number | null): string {
  return value === null || !Number.isFinite(value) ? "" : String(value);
}

export function formatLogMarkdown(entries: readonly LogEntry[]): string {
  const header = `| ${LOG_COLUMNS.join(" | ")} |`;
  const separator = `| ${LOG_COLUMNS.map(() => "---").join(" | ")} |`;
  const rows = entries.map((e) => {
    const cells = [
      escapeCell(e.date),
      escapeCell(e.post_id),
      escapeCell(String(e.platform)),
      escapeCell(e.topic),
      escapeCell(String(e.format)),
      escapeCell(String(e.length)),
      String(e.variant),
      formatNullableNumber(e.minutes),
      e.edit_rating ?? "",
      formatNullableNumber(e.reach),
      formatNullableNumber(e.followers),
    ];
    return `| ${cells.join(" | ")} |`;
  });

  return ["# Performance Log", "", header, separator, ...rows, ""].join("\n");
}

function isSeparatorRow(cells: string[]): boolean {
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c.trim()));
}

export function parseLogMarkdown(markdown: string): LogEntry[] {
  const lines = markdown.split(/\r?\n/);
  let headerIndex = -1;
  let columnMap: number[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.startsWith("|")) continue;
    const cells = splitRow(line).map((c) => c.toLowerCase());
    if (cells.includes("date") && cells.includes("post_id")) {
      headerIndex = i;
      columnMap = LOG_COLUMNS.map((col) => cells.indexOf(col));
      break;
    }
  }

  if (headerIndex === -1) return [];

  const entries: LogEntry[] = [];
  for (let i = headerIndex + 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.startsWith("|")) {
      if (entries.length > 0 && line === "") break;
      continue;
    }
    const cells = splitRow(line);
    if (isSeparatorRow(cells)) continue;

    const get = (colIdx: number): string => {
      const pos = columnMap[colIdx];
      return pos >= 0 && pos < cells.length ? cells[pos] : "";
    };

    const date = get(0);
    const post_id = get(1);
    if (!date && !post_id) continue;

    const variantNum = parseNullableNumber(get(6));
    entries.push({
      date,
      post_id,
      platform: get(2),
      topic: get(3),
      format: get(4) || "text",
      length: get(5) || "medium",
      variant: variantNum !== null && variantNum >= 1 ? Math.trunc(variantNum) : 1,
      minutes: parseNullableNumber(get(7)),
      edit_rating: parseEditRating(get(8)),
      reach: parseNullableNumber(get(9)),
      followers: parseNullableNumber(get(10)),
    });
  }

  return entries;
}
