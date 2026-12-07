# 0010. Server-loaded feature flags, with the local guard on pages

Status: Accepted (2026-12-07)

## Context

The daily, settings and carousel screens fetched `GET /api/features` on mount. That is an extra request, and until it returned the switches were disabled and the settings form showed the defaults before jumping to the saved values.

Loading the rows in `page.tsx` fixes that, but it puts the owner's settings into page HTML and the RSC payload. API routes run `rejectIfNotLocal` through `route()` (ADR 0001 rule 1, ADR 0009 rule 2). Pages did not. With only the 127.0.0.1 bind in front of them, a DNS-rebinding page (a hostile name that resolves to 127.0.0.1) could read a rendered page as same-origin and get the flags. ADR 0009 left this open.

## Decision

1. **Pages go through the same local check as the API.** `src/proxy.ts` (Next 16 Proxy, formerly middleware) calls `rejectIfNotLocal` for every request except `/api/*`, `/_next/static/*`, `/_next/image/*` and `favicon.ico`. A non-local `Host`, a remote `x-forwarded-for` or `x-real-ip`, `Sec-Fetch-Site: cross-site` or `same-site`, or a foreign `Origin` gets the same 403 JSON as the API. API routes stay on `route()`, so their refusals are still logged by `withApiObservability`. Static assets carry no user data.
2. **Initial flag rows load on the server.** `src/app/load-switches.ts` awaits `connection()` (so the read happens per request, never in the prerendered shell under `cacheComponents`) and returns `listSwitches()`, or `null` after logging if the read throws. The daily and carousel pages pass the rows to `DailyFlow` and `CarouselFlow`; the settings page passes them to `SettingsFlow` inside a `<Suspense>` boundary. `src/app/daily/features.ts` maps rows to the daily switches, `initialSettings` in `src/app/carousel/options.ts` to the carousel's.
3. **The client keeps writes and refreshes.** `PATCH /api/features` still goes through `apiJson`. Settings still re-fetches `GET /api/features` after a save. The route stays for that and for the nav rail.
4. **Failure looks the same.** With `null` rows, daily leaves trend mode and humanise unset and disabled, settings shows "Could not load feature switches." over the defaults, and the carousel shows the same message over its defaults with saving still enabled.

### Why a proxy, not a guard in each page

- One file covers every page, the RSC requests behind client navigation, and any page added later. A per-page `headers()` call is easy to forget, and nothing would fail if it were.
- It runs before rendering, so a refused request never reads `config/`.
- Next's own docs warn against relying on Proxy alone for server functions. This app has none, and every API route keeps its own guard.

## Consequences

- No mount request for flags on daily, settings or carousel, and all three show the saved values on first paint. Daily and settings are enabled then; the carousel still enables its controls after the logo status loads. The settings key and model tables still load from `GET /api/settings`.
- A link to the studio from another website now gets 403, the same as an API call from one would. Typed URLs, bookmarks and terminal links send `Sec-Fetch-Site: none` and still work.
- e2e tests can no longer mock the initial flags with `page.route`: the server reads the committed `config/features.json`. Tests reach other states through the UI (save, then the mocked refresh), and the row mapping is unit-tested. Server-side load failure is unit-tested only, so the visual `settings-error` state now fails `GET /api/settings` instead.
- `useStudioStatus` (nav rail and home) still fetches flags on the client. It loads voice, weeks and flags together and reloads on every navigation, so server-loading flags alone would remove neither its request nor its loading state.

## Code

`src/proxy.ts`, `src/proxy.test.ts`, `src/app/load-switches.ts`, `src/app/load-switches.test.ts`, `src/app/daily/features.ts`, `src/app/daily/page.tsx`, `src/app/settings/page.tsx`, `src/app/carousel/page.tsx`, `src/app/carousel/options.ts`, `src/lib/local-guard.ts`, `tests/e2e/local-guard.spec.ts`
