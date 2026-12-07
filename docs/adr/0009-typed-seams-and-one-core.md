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
2. **One route wrapper with typed errors.** `src/lib/http/handler.ts` exports `route({ body?: Schema }, fn)`. It isn't named `route.ts`, because the route-exports guardrail treats every `route.ts` as a Next.js route file. The wrapper:
   - runs `rejectIfNotLocal`
   - parses and validates the body
   - wraps the handler in `withApiObservability`
   - maps errors to statuses. `ValidationError` gives 400, `NotFoundError` 404, `ConflictError` 409 and `UnprocessableError` 422 (export blocked, render refused), `UpstreamError` (the model provider failed) 502; anything else gives 500 with a generic message.
   - returns one error shape, `{ error, reasons? }`.

   Lib throws typed errors and never relies on message text. The `logo` route moves to the same shape.
3. **One draft core and one deck core.**
   - `pipeline/draft.ts` exports `draftPost(input, deps)`, which daily, week and regenerate all call.
   - `week.ts` calls `pipeline/deck.ts`.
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
1a. [x] (2026-12-06) `src/lib/schemas/`: enums, calendar, post frontmatter, week and request schemas, all with no node imports. Client lint, perf and error parsers are in `src/lib/client/parsers.ts`. 1d (2026-12-06): `src/lib/schemas/api.ts` maps 29 endpoints to request and response types (type-only imports from lib). `apiJson("POST /api/week", …)` is typed per endpoint, all 37 client calls are migrated, and the client's own copies of the types are replaced with `src/lib/schemas`. Blob downloads stay on `apiRaw`.
1b. [x] (2026-12-06) All 20 route files use `route()`. `week/route.ts` went from 345 to 26 lines, and `updatePillarBody` is now in the store. Status changes: "already exists" 500→409, unknown platform 500→400, model failure 500→502, non-boolean `reviewRequired` is now 400.
1c. [x] (2026-12-06) `pipeline/draft.ts` `draftPost()` serves daily, week and regenerate. `pipeline/deck.ts` (was `deck/generate.ts`) `generateDeckSlides()` serves daily and week. Shared helpers each live in one place (`store/voice.ts`, `store/fs-utils.ts`, `pipeline/shared.ts`), and `callJson` returns `{ data, model, attempts }`. Splitting `daily-actions.ts` was done in Phase 2. **Deferred:** moving the deck to `callJson` (it needs validation errors fed back to the model on retry); `updateWeekPost` parsing through the schema.
2. [x] (2026-12-06) Phase 2:
   - The deck generator moved to `pipeline/deck.ts`, so `deck/` is pure.
   - `daily-actions.ts` went from 852 to 523 lines (`daily-input.ts`, `daily-doc.ts`, `text.ts`).
   - `store/log.ts` went from 481 to 210 lines (`log-codec.ts`, `log-scan.ts`); `store/weeks.ts` was split into `week-paths.ts` and `week-format.ts`.
   - `export/` reads through the store and `formatMarkdown`.
   - Provider transports are in `gateway/providers/`, and `gateway/index.ts` went from 291 to 149 lines.
   - `render/html.ts` gets icon SVGs passed in, proven byte-identical by hash snapshots.
   - [x] (2026-12-06) Gateway and render part: provider transports live in `src/lib/gateway/providers/` (shared `transport.ts`, one file per provider), and routing, fallback, `callModel` and `callJson` stay in `src/lib/gateway/index.ts`. `render/render.ts` resolves icon SVGs and passes them into `render/html.ts`, so the `render/html → icons` allowlist entry is gone. `src/lib/render/html.golden.test.ts` pins slide and deck HTML byte for byte.
3. [x] (2026-12-06, owner approved) Guardrails: `route-exports` catches type, interface, enum, default and list exports; `client-fetch` scans `src/lib/client`; new `route-wrapper` and `layers`. The layer allowlist is now empty. Model route types moved to `src/lib/schemas/models.ts`.
4. [x] (2026-12-07) Follow-ups: ADR 0010: daily, settings and carousel get flags from `page.tsx`, and `src/proxy.ts` runs the local guard on pages. `carousel-flow.tsx` went from 592 to 86 lines and `result-card.tsx` from 561 to 118, split into hooks and section components beside them.

## Code

`src/lib/schemas/`, `src/lib/http/handler.ts`, `src/lib/http/errors.ts`, `src/lib/pipeline/draft.ts`, `src/lib/pipeline/deck.ts`, `src/lib/client/parsers.ts`, `src/lib/client/api.ts`, `src/guardrails/`
