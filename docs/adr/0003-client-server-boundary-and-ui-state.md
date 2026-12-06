# 0003. Client/server boundary and UI state

Status: Accepted

## Context

UI flows call local API routes. Raw `fetch` calls, unhandled body reads and stale React closures each caused silent failures: a click that did nothing, a status line that vanished, typed text overwritten by a late load.

## Decision

1. **One client wrapper.** UI code calls the API only through `src/lib/client/api.ts` (`apiJson`/`apiRaw`), never raw `fetch`. The allowlist in `src/guardrails/client-fetch.test.ts` is intentionally empty.
2. **The wrapper never throws.** Every failure resolves to `{ ok: false, status, data }`, with status 0 meaning no response, so callers need no try/catch.
3. **Catch raw body reads.** Every `.blob()`/`.json()`/`.text()` on a raw `Response` in UI code must be caught. A throw inside `useAction`'s `run()` is swallowed, and the click would silently do nothing.
4. **Double-click guard.** `useAction` mirrors the busy key in a ref, so its guard sees a start that has not rendered yet. Reducer state alone would let a double click run an action twice (`src/lib/client/use-action.ts`).
5. **Route files export only handlers.** Next.js route files may export only HTTP handlers and segment config. Other exports fail `next build` while passing tsc and eslint. Helpers belong in `src/lib`.
6. **State ordering in flows.**
   - After setting state, pass the new values explicitly to follow-up calls. State captured in the current closure still holds the old values.
   - Set success messages after the data reload, because the reload clears the status line (`src/app/week/week-flow.tsx`).
   - Keep form inputs disabled until the initial load settles, so early typing is not overwritten by loaded data (`src/app/voice/voice-flow.tsx`).
7. **Session-scoped counters.** Search call counters live in memory and reset with the server session. They are intentionally not persisted.
8. **Export gating.** The Export button is disabled only by hard lint failures shown on the card. Server-side refusals (e.g. review not ticked) show as an error on click.
9. **What you export is what you see (owner decision 2026-12-06).**
   - Text changed with "Edit text" is saved through `PATCH /api/pick` (`body`) when you click "Done editing" and before Export Post. A failed save keeps the editor open and blocks the export.
   - Any change to a post's body (edit, variant pick, length change, applied humanise) sets its status back to draft on the server, and the card drops its Reviewed and Exported badges, so a review always refers to the text that was checked. An explicit `status` sent in the same request still wins (`src/lib/pipeline/daily-actions.ts`).

## Code

`src/lib/client/api.ts`, `src/lib/client/use-action.ts`, `src/guardrails/client-fetch.test.ts`, `src/guardrails/route-exports.test.ts`, `src/app/week/week-flow.tsx`, `src/app/voice/voice-flow.tsx`, `src/app/daily/result-card.tsx`, `src/app/api/settings/route.ts`
