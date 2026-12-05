// Agent-facing markdown must not cite repo paths that do not exist. Stale paths send agents to the wrong place.
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ROOT } from "./scan";

const USER_DATA = new Set(["content/voice.md"]); // read by the app at runtime, not by agents
const PATH_TOKEN = /`((?:src|config|content|templates|public|docs)\/[^`\s]*)`/g;
const PLACEHOLDER = /[<>{}*]|YYYY|Www|\.\.\./;

// Runtime data (git-ignored, e.g. content/log.md) need not exist in a fresh checkout.
const ignored = (p: string) => {
  try {
    execSync(`git check-ignore -q --no-index ${JSON.stringify(p)}`, { cwd: ROOT });
    return true;
  } catch {
    return false;
  }
};

const docs = execSync("git ls-files '*.md'", { cwd: ROOT, encoding: "utf8" })
  .split("\n")
  .filter((f) => f && !USER_DATA.has(f));

describe("doc path references", () => {
  it("source comments cite only docs that exist", () => {
    const cited = execSync("git grep -hoE 'docs/[A-Za-z0-9_.-]+\\.md' -- src ':!src/guardrails' || true", { cwd: ROOT, encoding: "utf8" })
      .split("\n")
      .filter(Boolean);
    expect([...new Set(cited)].filter((p) => !fs.existsSync(path.join(ROOT, p)))).toEqual([]);
  });

  it.each(docs)("%s cites only paths that exist", (doc) => {
    const text = fs.readFileSync(path.join(ROOT, doc), "utf8");
    const missing = [...text.matchAll(PATH_TOKEN)]
      .map((m) => m[1].replace(/[.,:;)]+$/, ""))
      .filter((p) => !PLACEHOLDER.test(p) && !fs.existsSync(path.join(ROOT, p)) && !ignored(p));
    expect([...new Set(missing)]).toEqual([]);
  });
});
