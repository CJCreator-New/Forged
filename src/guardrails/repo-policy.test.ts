// Repo-level rules that used to live as prose in Claude.md.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ROOT } from "./scan";

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));

// Adding a dependency needs the owner's approval. Approve it by adding it here in the same change.
const APPROVED_DEPS = ["archiver", "gray-matter", "lucide-static", "next", "react", "react-dom", "zod"];
const APPROVED_DEV_DEPS = [
  "@playwright/test", "@tailwindcss/turbopack", "@types/archiver", "@types/node", "@types/react", "@types/react-dom",
  "eslint", "eslint-config-next", "fast-check", "playwright", "tailwindcss", "typescript", "vitest",
];

describe("repo policy", () => {
  it("only approved dependencies are installed", () => {
    expect(Object.keys(pkg.dependencies ?? {}).sort()).toEqual([...APPROVED_DEPS].sort());
    expect(Object.keys(pkg.devDependencies ?? {}).sort()).toEqual([...APPROVED_DEV_DEPS].sort());
  });

  it.each(["dev", "start"])("`npm run %s` binds to 127.0.0.1 only", (script) => {
    expect(pkg.scripts[script]).toMatch(/(?:-H|--hostname)\s+127\.0\.0\.1\b/);
  });

  it("secrets files are git-ignored", () => {
    const ignore = fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8").split(/\r?\n/);
    expect(ignore).toEqual(expect.arrayContaining([".env", ".env.local", ".env*.local"]));
  });

  it("model IDs are real provider:model strings, not placeholders", () => {
    const models = JSON.parse(fs.readFileSync(path.join(ROOT, "config/models.json"), "utf8"));
    for (const [task, route] of Object.entries<{ primary: string; fallback: string[] }>(models.tasks)) {
      for (const id of [route.primary, ...route.fallback]) {
        expect(id, `${task}: ${id}`).toMatch(/^(openrouter|anthropic|openai):[\w.\-/:]+$/);
        expect(id, `${task}: ${id}`).not.toMatch(/[<>{}]|model-id|example/i);
      }
    }
  });
});
