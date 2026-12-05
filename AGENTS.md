<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Postline

Local, single-user AI content studio. Next.js App Router, TypeScript, Tailwind, markdown files under `content/` as the store.

- Done means `npm run check` passes. It runs typegen, tsc, eslint and vitest, including the repo rules in `src/guardrails/`. If a guardrail fails, fix the code; change a guardrail's allowlist only when the owner approved it.
- Files under `content/` are the owner's data. Never delete or overwrite them without asking.
- Never guess model IDs. Reuse IDs already in `config/models.json`, or check the provider's live list and report what you picked.
- If the request is ambiguous, state one assumption, proceed, and say so in your summary.
- Owner preferences: for tasks with more than three steps, share a plan and wait for approval. The owner works on Windows, so prefer PowerShell commands in instructions.
