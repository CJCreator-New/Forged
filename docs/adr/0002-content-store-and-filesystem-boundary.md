# 0002. Content store and filesystem boundary

Status: Accepted

## Context

Markdown files under `content/` are the owner's data and the app's only database. A bug that writes outside it, overwrites a post or crashes on odd input loses real work.

## Decision

1. **Sandbox.** The store reads and writes only inside `content/`. `resolveContentPath` rejects `../`, absolute paths, and symlinks (dangling ones included, detected with lstat) whose real target lies outside `content/`. The check uses the symlink-resolved target, not just the lexical path (`src/lib/store/paths.ts`).
2. **Write boundary.** The app writes only inside `content/`, `templates/` and `config/`, and never deletes user data silently. Every writing or deleting module is an explicit, reviewed allowlist entry in `src/guardrails/write-boundary.test.ts`, and routes its paths through `src/lib/store`. The current reasons:
   - `src/app/api/features/route.ts` writes `config/features.json` via `writeFileAtomic`.
   - `src/app/api/logo/route.ts` writes under `content/assets/` via `resolveContentPath`. It deletes `logo.png` when the user replaces it with `logo.svg`, and vice versa, so only one logo exists and the renderer never picks a stale one.
   - `src/lib/pipeline/daily-actions.ts` deletes the stale daily `raw/` copy when `regenerateLength` runs with humanise off.
   - `src/lib/pipeline/voice.ts` writes the voice profile.
   - `src/lib/render/render.ts` writes renders under `content/` and deletes only its own temp folder when a render fails or is interrupted.
   - `src/lib/store/atomic.ts` deletes only its own temp files.
   - `src/lib/store/weeks.ts` deletes the stale `raw/` copy when a post is regenerated with humanise off.
3. **Never overwrite.** Generators check every target file before any model call and throw if one exists. Owner content is never overwritten and no model spend is wasted (`src/lib/pipeline/index.ts`).
4. **Read-only merges.** `mergedLog` merges the log with post metadata (scanned by `src/lib/store/log-scan.ts`) and must never write. Rows reach the log only through `upsertLogEntry` (`src/lib/store/log.ts`).
5. **Lossy log table.** Newlines in cells become spaces and cells are trimmed. Everything else, pipes and backslashes included, must round-trip (`src/lib/store/log-codec.ts`).
6. **gray-matter without cache.** Always pass an options object to gray-matter so its content-keyed cache is skipped. That cache returns shared objects and crashes on bodies such as `valueOf` or `__proto__` (`src/lib/store/markdown.ts`).
7. **Read config per call.**
   - Feature switches are read from `config/features.json` on every call, so `PATCH /api/features` takes effect without a restart (`src/lib/features/flags.ts`).
   - Paths derived from `process.cwd()` are resolved per request, not at module load, so tests can redirect them by mocking cwd.

## Consequences

Tests that touch `content/` use throwaway far-future dates and weeks (2098/2099), delete only what they wrote, and mock feature flags instead of editing `config/features.json`. The owner's data is never touched.

## Code

`src/lib/store/paths.ts`, `src/lib/store/atomic.ts`, `src/lib/store/log.ts`, `src/lib/store/log-codec.ts`, `src/lib/store/log-scan.ts`, `src/lib/store/markdown.ts`, `src/lib/store/weeks.ts`, `src/lib/store/week-paths.ts`, `src/lib/store/week-format.ts`, `src/lib/features/flags.ts`, `src/guardrails/write-boundary.test.ts`, `src/properties/store.property.test.ts`
