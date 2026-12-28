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

interface LogTableSpan {
  headerIndex: number;
  headerCells: string[];
  separatorIndex: number;
  tableEnd: number;
}

function findLogTable(lines: string[]): LogTableSpan | null {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.startsWith("|")) continue;
    const headerCells = splitRow(line);
    const lower = headerCells.map((c) => c.toLowerCase());
    if (!lower.includes("date") || !lower.includes("post_id")) continue;

    let tableEnd = i + 1;
    for (let j = i + 1; j < lines.length; j++) {
      if (!lines[j].trim().startsWith("|")) break;
      tableEnd = j + 1;
    }

    const separatorIndex =
      i + 1 < tableEnd && isSeparatorRow(splitRow(lines[i + 1])) ? i + 1 : -1;

    return { headerIndex: i, headerCells, separatorIndex, tableEnd };
  }
  return null;
}

function entryCellValue(entry: LogEntry, column: (typeof LOG_COLUMNS)[number]): string {
  switch (column) {
    case "date":
      return escapeCell(entry.date);
    case "post_id":
      return escapeCell(entry.post_id);
    case "platform":
      return escapeCell(String(entry.platform));
    case "topic":
      return escapeCell(entry.topic);
    case "format":
      return escapeCell(String(entry.format));
    case "length":
      return escapeCell(String(entry.length));
    case "variant":
      return String(entry.variant);
    case "minutes":
      return formatNullableNumber(entry.minutes);
    case "edit_rating":
      return entry.edit_rating ?? "";
    case "reach":
      return formatNullableNumber(entry.reach);
    case "followers":
      return formatNullableNumber(entry.followers);
  }
}

const STANDARD_COLUMNS = new Set<string>(LOG_COLUMNS);

export function updateLogMarkdown(existingMarkdown: string, entries: readonly LogEntry[]): string {
  if (existingMarkdown.trim() === "") return formatLogMarkdown(entries);

  const eol = existingMarkdown.includes("\r\n") ? "\r\n" : "\n";
  const lines = existingMarkdown.split(/\r?\n/);
  const span = findLogTable(lines);

  if (!span) {
    const header = `| ${LOG_COLUMNS.join(" | ")} |`;
    const separator = `| ${LOG_COLUMNS.map(() => "---").join(" | ")} |`;
    const rows = entries.map((e) => `| ${LOG_COLUMNS.map((c) => entryCellValue(e, c)).join(" | ")} |`);
    const base = existingMarkdown.replace(/(?:\r?\n)+$/, "");
    return [base, "", header, separator, ...rows, ""].join(eol);
  }

  const lowerHeaders = span.headerCells.map((c) => c.trim().toLowerCase());
  const existingKeys = new Set(lowerHeaders);
  const missingStandard = LOG_COLUMNS.filter((col) => !existingKeys.has(col));
  const outputKeys = [...lowerHeaders, ...missingStandard];

  const postIdIdx = lowerHeaders.indexOf("post_id");
  const extraByPostId = new Map<string, Map<string, string>>();
  if (postIdIdx >= 0) {
    for (let i = span.headerIndex + 1; i < span.tableEnd; i++) {
      if (i === span.separatorIndex) continue;
      const cells = splitRow(lines[i]);
      if (isSeparatorRow(cells)) continue;
      const postId = postIdIdx < cells.length ? cells[postIdIdx] : "";
      if (!postId) continue;
      const extras = new Map<string, string>();
      for (let colIdx = 0; colIdx < lowerHeaders.length; colIdx++) {
        const key = lowerHeaders[colIdx];
        if (STANDARD_COLUMNS.has(key)) continue;
        extras.set(key, colIdx < cells.length ? cells[colIdx] : "");
      }
      extraByPostId.set(postId, extras);
    }
  }

  let headerLine: string;
  let separatorLine: string;
  if (missingStandard.length === 0) {
    headerLine = lines[span.headerIndex];
    separatorLine =
      span.separatorIndex !== -1
        ? lines[span.separatorIndex]
        : `| ${span.headerCells.map(() => "---").join(" | ")} |`;
  } else {
    headerLine = `| ${[...span.headerCells, ...missingStandard].join(" | ")} |`;
    const baseSep =
      span.separatorIndex !== -1
        ? splitRow(lines[span.separatorIndex])
        : span.headerCells.map(() => "---");
    separatorLine = `| ${[...baseSep, ...missingStandard.map(() => "---")].join(" | ")} |`;
  }

  const rowLines = entries.map((entry) => {
    const extras = extraByPostId.get(entry.post_id);
    const cells = outputKeys.map((key) => {
      if (STANDARD_COLUMNS.has(key)) {
        return entryCellValue(entry, key as (typeof LOG_COLUMNS)[number]);
      }
      return escapeCell(extras?.get(key) ?? "");
    });
    return `| ${cells.join(" | ")} |`;
  });

  return [
    ...lines.slice(0, span.headerIndex),
    headerLine,
    separatorLine,
    ...rowLines,
    ...lines.slice(span.tableEnd),
  ].join(eol);
}

export function parseLogMarkdown(markdown: string): LogEntry[] {
  const lines = markdown.split(/\r?\n/);
  const span = findLogTable(lines);
  if (!span) return [];

  const lower = span.headerCells.map((c) => c.toLowerCase());
  const columnMap = LOG_COLUMNS.map((col) => lower.indexOf(col));

  const entries: LogEntry[] = [];
  for (let i = span.headerIndex + 1; i < span.tableEnd; i++) {
    if (i === span.separatorIndex) continue;
    const cells = splitRow(lines[i]);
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
