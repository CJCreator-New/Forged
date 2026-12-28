import fs from "node:fs";
import path from "node:path";
import { ESLint } from "eslint";
import { isDirective } from "../eslint-rules/no-comments.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const relPath = (file) => path.relative(ROOT, file).split(path.sep).join("/");

function jsxContainer(sourceCode, comment) {
  const node = sourceCode.getNodeByRangeIndex(comment.range[0]);
  return node?.type === "JSXEmptyExpression" && node.parent?.type === "JSXExpressionContainer" ? node.parent.range : null;
}

function removalRange(text, [start, end]) {
  const lineStart = text.lastIndexOf("\n", start - 1) + 1;
  let lineEnd = text.indexOf("\n", end);
  if (lineEnd === -1) lineEnd = text.length;
  if (text.slice(lineStart, start).trim() === "" && text.slice(end, lineEnd).trim() === "") {
    return [lineStart, Math.min(lineEnd + 1, text.length)];
  }
  let s = start;
  while (s > lineStart && /[ \t]/.test(text[s - 1])) s--;
  return [s, end];
}

function makeTool(collected, targets) {
  const fixed = new Set();
  return {
    rules: {
      collect: {
        meta: { fixable: "code", schema: false },
        create(context) {
          const file = relPath(context.filename);
          return {
            Program() {
              const { sourceCode } = context;
              if (targets && fixed.has(file)) return;
              fixed.add(file);
              const lines = new Set(targets?.[file] ?? []);
              const removals = [];
              for (const comment of sourceCode.getAllComments()) {
                if (isDirective(comment)) continue;
                const range = jsxContainer(sourceCode, comment) ?? comment.range;
                if (!targets) {
                  collected.push({ file, line: comment.loc.start.line, endLine: comment.loc.end.line, text: sourceCode.text.slice(...range) });
                } else if (lines.has(comment.loc.start.line)) {
                  removals.push(removalRange(sourceCode.text, range));
                }
              }
              if (removals.length === 0) return;
              const { text } = sourceCode;
              let output = "";
              let cursor = 0;
              for (const [start, end] of removals.sort((a, b) => a[0] - b[0])) {
                if (start < cursor) continue;
                output += text.slice(cursor, start);
                cursor = end;
              }
              output += text.slice(cursor);
              const eol = text.includes("\r\n") ? "\r\n" : "\n";
              if (!/^\s*\r?\n/.test(text)) output = output.replace(/^\s*\r?\n/, "");
              if (!/\r?\n[ \t]*\r?\n[ \t]*\r?\n/.test(text)) output = output.replace(/\r?\n([ \t]*\r?\n){2,}/g, `${eol}${eol}`);
              context.report({ loc: { line: 1, column: 0 }, message: "delete", fix: (fixer) => fixer.replaceTextRange([0, text.length], output) });
            },
          };
        },
      },
    },
  };
}

async function run(patterns, targets, dry = false) {
  const collected = [];
  const eslint = new ESLint({
    cwd: ROOT,
    fix: Boolean(targets),
    overrideConfig: { plugins: { tool: makeTool(collected, targets) }, rules: { "tool/collect": "error" } },
    ruleFilter: ({ ruleId }) => ruleId === "tool/collect",
  });
  const results = await eslint.lintFiles(patterns.length ? patterns : ["."]);
  if (targets && !dry) await ESLint.outputFixes(results);
  return { collected, results };
}

const [cmd, ...args] = process.argv.slice(2);
if (cmd === "list") {
  const { collected } = await run(args);
  const lines = collected.reduce((n, c) => n + c.endLine - c.line + 1, 0);
  process.stderr.write(`${collected.length} comments, ${lines} lines\n`);
  process.stdout.write(`${JSON.stringify(collected, null, 1)}\n`);
} else if (cmd === "delete" && args.includes("--dry")) {
  const targets = JSON.parse(fs.readFileSync(args.find((a) => a !== "--dry"), "utf8"));
  const { results } = await run(Object.keys(targets), targets, true);
  for (const r of results) if (r.output) process.stdout.write(`=== ${relPath(r.filePath)}\n${r.output}\n`);
} else if (cmd === "delete") {
  const targets = JSON.parse(fs.readFileSync(args[0], "utf8"));
  const before = (await run(Object.keys(targets))).collected.length;
  await run(Object.keys(targets), targets);
  const after = (await run(Object.keys(targets))).collected.length;
  process.stderr.write(`deleted ${before - after} comments in ${Object.keys(targets).length} files\n`);
} else {
  process.stderr.write("usage: node scripts/comments.mjs list [paths...] > comments.json\n       node scripts/comments.mjs delete [--dry] targets.json   ({ \"file\": [startLine, ...] })\n");
  process.exit(1);
}
