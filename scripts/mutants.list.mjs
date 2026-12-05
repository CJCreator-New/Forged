// Each entry re-introduces one bug. `title` is a substring of the property that must fail.
const STORE = "src/properties/store.property.test.ts";
const LOGIC = "src/properties/logic.property.test.ts";
const SEC = "src/properties/security.property.test.ts";

export const MUTANTS = [
  // Bugs fixed in git history
  {
    id: "419a502-unlocked-markdown-write", bug: "markdown writes were plain mkdir+writeFile, no lock", test: STORE, title: "regression 419a502",
    edits: [
      { file: "src/lib/store/markdown.ts", find: 'import { withFileLock, writeFileAtomic } from "./atomic";', replace: 'import path from "node:path";' },
      { file: "src/lib/store/markdown.ts", find: "  await withFileLock(file, () => writeFileAtomic(file, out));", replace: '  await fs.mkdir(path.dirname(file), { recursive: true });\n  await fs.writeFile(file, out, "utf8");' },
    ],
  },
  {
    id: "85444f6-patch-non-object", bug: "applyFeaturePatch crashed when features.json was not an object", test: LOGIC, title: "regression 85444f6",
    edits: [{ file: "src/lib/features/patch.ts", find: "const base: Obj = isObj(current) ? current : {};", replace: "const base: Obj = current as Obj;" }],
  },
  {
    id: "62c6fdc-stale-flags", bug: "flags served a stale config after PATCH (static import, now mtime cache)", test: LOGIC, title: "regression 62c6fdc",
    edits: [{ file: "src/lib/config/index.ts", find: "if (existing && stampMatches(existing.stamp, stamp)) {", replace: "if (existing) {" }],
  },
  {
    id: "10679f1-review-gate", bug: "export gate ignored status reviewed/exported", test: LOGIC, title: "regression 10679f1",
    edits: [{ file: "src/lib/export/shared.ts", find: 'const reviewed = data.reviewed === true || data.status === "reviewed" || data.status === "exported";', replace: "const reviewed = data.reviewed === true;" }],
  },
  {
    id: "573ecf2-invented-source-urls", bug: "model-invented source URLs were saved", test: SEC, title: "regression 573ecf2",
    edits: [{ file: "src/lib/pipeline/index.ts", find: "source_urls: trendOn ? a.source_urls.filter((u) => allowedUrls.has(u)) : ([] as string[]),", replace: "source_urls: a.source_urls," }],
  },
  {
    id: "ce2391c-hashtag-limits", bug: "hashtag suggestions ignored channel limits (ablation finding)", test: LOGIC, title: "regression ce2391c",
    edits: [{ file: "src/lib/channels.ts", find: "    if (out.length === HASHTAG_RANGE[platform].max) break;\n", replace: "" }],
  },
  {
    id: "85444f6-fence-case", bug: "drift guard: fence regex must stay case-insensitive", test: LOGIC, title: "uppercase and mixed-case",
    edits: [{ file: "src/lib/pipeline/shared.ts", find: "([\\s\\S]*?)\\n?```$/i);", replace: "([\\s\\S]*?)\\n?```$/);" }],
  },
  // Bugs the fuzzers found in this pass
  {
    id: "fuzz-symlink-escape", bug: "resolveContentPath followed symlinks out of content/", test: STORE, title: "symlink",
    edits: [{ file: "src/lib/store/paths.ts", find: "  assertNoSymlinkEscape(absolute, relativePath);\n", replace: "" }],
  },
  {
    id: "fuzz-gray-matter-cache", bug: "gray-matter cache: crash on body 'valueOf', shared data between reads", test: STORE, title: "Object.prototype names|fresh data",
    edits: [
      { file: "src/lib/store/markdown.ts", find: "matter(raw, NO_CACHE)", replace: "matter(raw)" },
      { file: "src/lib/store/markdown.ts", find: "matter.stringify(doc.body, doc.data, NO_CACHE)", replace: "matter.stringify(doc.body, doc.data)" },
    ],
  },
  {
    id: "fuzz-redaction-escaped", bug: "secrets leaked in JSON-escaped form and via prefix overlap", test: SEC, title: "never prints a secret|prefix of it",
    edits: [
      { file: "src/lib/observability.ts", find: "    forms.add(JSON.stringify(v).slice(1, -1));\n", replace: "" },
      { file: "src/lib/observability.ts", find: "[...forms].sort((a, b) => b.length - a.length)", replace: "[...forms]" },
    ],
  },
  {
    id: "fuzz-loopback-bounds", bug: "local guard accepted 127.0.0.999 / localhost:99999 (unbounded octets and ports)", test: SEC, title: "accepts a request only when host is loopback",
    edits: [
      { file: "src/lib/local-guard.ts", find: 'const OCTET = "(?:25[0-5]|2[0-4]\\\\d|1\\\\d{2}|[1-9]?\\\\d)";', replace: 'const OCTET = "\\\\d{1,3}";' },
      { file: "src/lib/local-guard.ts", find: "${PORT}$`", replace: "(?::\\\\d{1,5})?$`" },
    ],
  },
  {
    id: "fuzz-copyright-emoji", bug: "'© 2026' or 'Postline™' was a hard emoji failure", test: LOGIC, title: "text-default symbols",
    edits: [{ file: "src/lib/linter/index.ts", find: 'EMOJI_RE.test(text.replace(TEXT_SYMBOLS_RE, ""))', replace: "EMOJI_RE.test(text)" }],
  },
  {
    id: "perf-get-writes-log", bug: "GET /api/perf?sync=true rewrote content/log.md on every Performance tab open", test: "src/app/api/perf/route.test.ts", title: "GET never writes content/log.md",
    edits: [{ file: "src/lib/store/log.ts", find: "  return Array.from(byId.values()).sort((a, b) =>\n    a.date.localeCompare(b.date) || a.post_id.localeCompare(b.post_id),\n  );\n}\n\nfunction validateNonNegativeNullable", replace: "  const merged = Array.from(byId.values()).sort((a, b) =>\n    a.date.localeCompare(b.date) || a.post_id.localeCompare(b.post_id),\n  );\n  await writeLog(merged);\n  return merged;\n}\n\nfunction validateNonNegativeNullable" }],
  },
];
