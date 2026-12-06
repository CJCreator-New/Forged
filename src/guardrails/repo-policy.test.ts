import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ROOT } from "./scan";

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));

const APPROVED_DEPS = ["archiver", "gray-matter", "lucide-static", "next", "react", "react-dom", "zod"];
const APPROVED_DEV_DEPS = [
  "@playwright/test", "@tailwindcss/turbopack", "@types/archiver", "@types/node", "@types/react", "@types/react-dom",
  "eslint", "eslint-config-next", "fast-check", "playwright", "tailwindcss", "typescript", "vitest",
];

describe("repo policy", () => {
  it("only approved dependencies are installed", () => {
    const fix = "package.json differs from the approved list: uninstall the unapproved package and use what is already installed. Only with the owner's approval, add it to APPROVED_DEPS in src/guardrails/repo-policy.test.ts in the same change (ADR 0006 rule 1)";
    expect(Object.keys(pkg.dependencies ?? {}).sort(), fix).toEqual([...APPROVED_DEPS].sort());
    expect(Object.keys(pkg.devDependencies ?? {}).sort(), fix).toEqual([...APPROVED_DEV_DEPS].sort());
  });

  it.each(["dev", "start"])("`npm run %s` binds to 127.0.0.1 only", (script) => {
    expect(pkg.scripts[script], `package.json "${script}" must pass -H 127.0.0.1 so the app is never reachable from the network (ADR 0001)`).toMatch(/(?:-H|--hostname)\s+127\.0\.0\.1\b/);
  });

  it("secrets files are git-ignored", () => {
    const ignore = fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8").split(/\r?\n/);
    expect(ignore, "Add .env, .env.local and .env*.local as lines in .gitignore (ADR 0001)").toEqual(expect.arrayContaining([".env", ".env.local", ".env*.local"]));
  });

  it("model IDs are real provider:model strings, not placeholders", () => {
    const models = JSON.parse(fs.readFileSync(path.join(ROOT, "config/models.json"), "utf8"));
    for (const [task, route] of Object.entries<{ primary: string; fallback: string[] }>(models.tasks)) {
      for (const id of [route.primary, ...route.fallback]) {
        expect(id, `config/models.json ${task}: "${id}" is not provider:model. Reuse an ID already in the file or one from the provider's live model list; never guess (AGENTS.md)`).toMatch(/^(openrouter|anthropic|openai):[\w.\-/:]+$/);
        expect(id, `config/models.json ${task}: "${id}" is a placeholder. Replace it with an ID already in the file or one from the provider's live model list (AGENTS.md)`).not.toMatch(/[<>{}]|model-id|example/i);
      }
    }
  });
});
