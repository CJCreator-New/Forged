import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { requireFiles, ROOT } from "./scan";

const USER_DATA = new Set(["content/voice.md"]);
const PATH_TOKEN = /`((?:src|config|content|templates|public|docs)\/[^`\s]*)`/g;
const PLACEHOLDER = /[<>{}*]|YYYY|Www|\.\.\./;

const isExitCode = (err: unknown, code: number) =>
  typeof err === "object" && err !== null && "status" in err && err.status === code;

const ignored = (p: string) => {
  try {
    execFileSync("git", ["check-ignore", "-q", "--no-index", "--", p], { cwd: ROOT });
    return true;
  } catch (err) {
    if (isExitCode(err, 1)) return false;
    throw err;
  }
};

const docs = execFileSync("git", ["ls-files", "--", "*.md"], { cwd: ROOT, encoding: "utf8" })
  .split(/\r?\n/)
  .filter((f) => f && !USER_DATA.has(f));

describe("doc path references", () => {
  it("finds markdown docs to check", () => {
    expect(requireFiles(docs, "tracked markdown doc").length).toBeGreaterThan(0);
  });

  it("source comments cite only docs that exist", () => {
    let out = "";
    try {
      out = execFileSync(
        "git",
        ["grep", "-hoE", "docs/[A-Za-z0-9_.-]+\\.md", "--", "src", ":!src/guardrails"],
        { cwd: ROOT, encoding: "utf8" },
      );
    } catch (err) {
      if (!isExitCode(err, 1)) throw err;
    }
    const cited = out.split(/\r?\n/).filter(Boolean);
    expect(
      [...new Set(cited)].filter((p) => !fs.existsSync(path.join(ROOT, p))),
      "Source cites docs that do not exist: fix the path or delete the citation (ADR 0006 rule 1)",
    ).toEqual([]);
  });

  it.each(docs)("%s cites only paths that exist", (doc) => {
    const text = fs.readFileSync(path.join(ROOT, doc), "utf8");
    const missing = [...text.matchAll(PATH_TOKEN)]
      .map((m) => m[1].replace(/[.,:;)]+$/, ""))
      .filter((p) => !PLACEHOLDER.test(p) && !fs.existsSync(path.join(ROOT, p)) && !ignored(p));
    expect(
      [...new Set(missing)],
      `${doc} cites paths that do not exist: update each one to the file's current path, or delete the reference if the file is gone (ADR 0006 rule 1)`,
    ).toEqual([]);
  });
});
