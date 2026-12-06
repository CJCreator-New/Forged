# 0009. Typed seams and one core: schemas, a route wrapper and a single draft pipeline

Status: Proposed (2026-12-06)

## Context

The app is 12.9k lines. Three parallel reviews (domain, routes, client), each spot-checked, found one root cause: **every boundary is untyped, so each side re-implements the other.**

- **Domain.** The draft flow (generate → length retry → humanise → number check → lint) is written out three times: `pipeline/index.ts:176`, `pipeline/week.ts:347` and `pipeline/daily-actions.ts:803`. Deck generation exists twice, with two `SlidesSchema`s. `readVoice` is copied 5 times and `issueText` 3 times. `assertWeek` has two copies that throw different error types. Post frontmatter is `Record<string, unknown>`, and `src/lib/schemas/` holds only `keep.txt`.
- **Routes.** 31 handlers repeat the guard, JSON parse, validation and error mapping by hand. Only one uses zod. Errors are classified by regex on the message (`/already exists/i`), so the same conflict returns 409 from `deck` and 500 from `draft`. `perf` returns the raw `err.message`, which breaks ADR 0001 rule 4. `week/route.ts` (345 lines) holds validation and store logic.
- **Client.** About 40 `apiJson` calls are typed `unknown` or `Json`. `daily/helpers.ts` and `week/helpers.ts` duplicate each other and `src/lib`: the same lint, perf and error parsers, plus channel and status types and week maths. The carousel preview keeps its own palette, whose muted colour differs from `deck/themes.ts` in every theme, so the preview never matches the PNG.
- **Layering.** `gateway` imports `pipeline/shared`. `deck/` mixes pure schema with a side-effecting generator, which creates a folder cycle deck → features → config → deck. `export/zip.ts` walks the `weeks/` folder itself and calls gray-matter directly, bypassing the store.

The guardrails catch drift only where a rule exists. These seams have none.

## Decision

Add typed seams at three boundaries and keep one implementation behind each. No rewrite: every step lands on its own and keeps `npm run check` green.

1. **One schema module, shared by store, routes and client.** `src/lib/schemas/` holds zod schemas and the inferred types for post frontmatter, week state, every API request body and response, and lint and perf payloads. It has no node imports, so client code can import it. `readPost`/`readWeekPost` parse frontmatter through it. `apiJson` takes an endpoint key and returns its response type.
2. **One route wrapper with typed errors.** A new `lib/http/route.ts` exports `route({ body?: Schema }, fn)`. The wrapper:
   - runs `rejectIfNotLocal`
   - parses and validates the body
   - wraps the handler in `withApiObservability`
   - maps errors to statuses. `ValidationError` gives 400, `NotFoundError` 404, `ConflictError` 409 and `UpstreamError` (the model provider failed) 502; anything else gives 500 with a generic message.
   - returns one error shape, `{ error, reasons? }`.

   Lib throws typed errors and never relies on message text. The `logo` route moves to the same shape.
3. **One draft core and one deck core.**
   - `pipeline/draft.ts` exports `draftPost(input, deps)`, which daily, week and regenerate all call.
   - `week.ts` calls `deck/generate`.
   - Shared helpers (`readVoice`, `issueText`, `isEnoent`, `assertWeek`) each live in exactly one place.
   - `now` and the resolved feature flags are passed in at the entry point instead of being read deep inside the pipeline.
4. **Layers, enforced by a guardrail.**
   - `pure` (schemas, channels, linter, deck/schema+themes, week calendar, render/html)
   - ← `io` (config, store, flags)
   - ← `gateway`
   - ← `pipeline`/`export`/`render`
   - ← `app`

   A lower layer may not import a higher one. Client code may import only `pure`, `client` and `components`. The deck generator moves to `pipeline/deck.ts`, so `deck/` stays pure. `stripFences` moves into `gateway`.

## Options considered

| | **A: Typed seams, incremental (chosen)** | B: Vertical feature slices (`features/daily`, `features/week`, …) | C: Fix the bugs, leave the structure |
| --- | --- | --- | --- |
| Complexity | Medium. About 8 PRs, each green | High. Moves every file and breaks git blame | Low |
| Lines | About −1,000 net: −330 route boilerplate, about −400 pipeline duplicates, about −250 duplicated client helpers | About the same as A, after much more churn | About 0 |
| Risk | Low: guarded by current tests, e2e and visual suites | High: big-bang diff, merge pain | None now, more over time |
| Fixes root cause | Yes. Drift becomes a type error | Partly. Slices still duplicate across features | No. The duplicates diverge again (the palette already has) |
| Agent ergonomics (ADR 0008) | Rules become types and guardrails, not prose | New layout, same missing contracts | Unchanged |

**Why not B:** the duplicated code lives at the boundaries between features, not inside one feature. Slicing by feature keeps those boundaries untyped. **Why not C:** the palette bug is exactly what untyped duplicates produce. Fixing them one at a time just waits for the next one.

## Trade-off analysis

- **Typed `apiJson` adds friction.** Every new endpoint must register a schema. That is the point, but small endpoints will feel the overhead.
- **Server-loaded feature flags.** Five screens fetch `/api/features` on mount. Loading them in `page.tsx` removes the requests and the loading flash, but server rendering does not go through `rejectIfNotLocal`. This is safe only because ADR 0001's 127.0.0.1 bind is the outer lock. Deferred to a separate decision (0010), not done here.
- **The guardrails get stricter.** New guardrails (layer imports, guard-or-wrapper on every route, `export type` in routes, client-fetch scanning `src/lib/client/*.ts`) are allowlist changes. Per `AGENTS.md`, they need the owner's approval.

## Consequences

- Easier:
  - A schema change breaks the client at compile time instead of at runtime.
  - A new route is about 10 lines.
  - Status codes are the same everywhere.
  - A new draft behaviour (e.g. a new humanise rule) changes one function.
- Harder: quick hacks across layers are blocked by a test, and adding an endpoint takes a schema first.
- Revisit:
  - flags loaded on the server (0010)
  - splitting `carousel-flow.tsx` (28 `useState`) and `result-card.tsx` (19) once their data is typed. That split is the next decision, not this one.

## Action items

Phase 0 is independent bug fixes, safe to ship today. Phases 1a, 1b and 1c run in parallel, and Phase 2 depends on them.

0. [x] **Bug fixes** (done 2026-12-06) (in parallel, each one small):
   - carousel preview imports `THEMES` from `deck/themes.ts`
   - `perf` route returns a sanitised error, and its GET and DELETE get try/catch
   - `useStudioStatus` uses `apiJson`
   - `saveFeature` and `searchIcons` go through `useAction` (fixes the double click)
   - export calls the store's `assertWeek` instead of keeping its own copy
   - the duplicate `exportError` banner in the carousel is removed
1a. [ ] `src/lib/schemas/`: frontmatter, week and API request/response schemas, plus typed `apiJson`. Remove duplicated client types and parsers from `daily/helpers.ts` and `week/helpers.ts`.
1b. [ ] A new `lib/http/route.ts`, plus typed errors in lib. Migrate the 20 route files, smallest first. Move `week/route.ts` validation into schemas and pillar merging into the store.
1c. [ ] `pipeline/draft.ts` and `pipeline/deck.ts`. Dedupe `readVoice`, `issueText`, `isEnoent` and `VariantsSchema`. `callJson` returns `{ data, model, attempts }`.
2. [ ] Layer guardrail and the deck/gateway moves. Split `store/log.ts` (codec, scan) and `store/weeks.ts` (calendar, paths, io). `export/zip.ts` goes through the store.
3. [ ] **Owner approval needed:** the guardrail allowlist changes listed under Trade-off analysis.
4. [ ] Follow-ups: ADR 0010 (flags loaded on the server), then the carousel and result-card split.

## Code

Planned: `lib/http/route.ts`, `lib/pipeline/draft.ts`, `lib/pipeline/deck.ts`. Existing: `src/lib/schemas/`, `src/lib/client/api.ts`, `src/guardrails/`
