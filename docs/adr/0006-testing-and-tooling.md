# 0006. Testing and tooling strategy

Status: Accepted

## Context

Rules that lived as prose drifted, so repo policy is enforced by tests in `src/guardrails/`. E2E and visual suites run against a shared dev server in a dev container.

## Decision

1. **Repo policy as tests.**
   - Adding a dependency needs the owner's approval, recorded by adding it to the approved list in `src/guardrails/repo-policy.test.ts` in the same change.
   - Agent-facing markdown may cite only repo paths that exist (`src/guardrails/doc-paths.test.ts`).
   - Other repo-policy tests: `channel-limits`, `client-boundary`, `client-fetch` (UI and `src/lib/client`), `comment-ratchet`, `route-exports` (route files export only handlers and segment config), `route-wrapper` (every handler is built by `route()`), `layers` (ADR 0009 rule 4, shrink-only allowlist) and `write-boundary`, all in `src/guardrails/`.
   - Every guardrail failure message names the file, the fix and the ADR (ADR 0008).
2. **Vitest includes only `src/**/*.test.ts`.** Unit tests are `.test.ts` and use `createElement`, not JSX. A `.test.tsx` file would be silently skipped.
3. **Property tests pin regressions.** Tests titled `[regression <sha>]` pin the bug fixed in that commit and must fail when the fix is reverted. `scripts/mutants.mjs` checks this, and first verifies the guarding test passes on the real code so a killed mutant means something.
4. **Property inputs avoid false positives.** The clean-prose linter property draws from a vocabulary with no bait, medical or emoji triggers, and stays under every hard max. Any hard issue it finds is a real false positive.
5. **E2E rules.**
   - Mock every `/api` call. Unlisted calls fail with status 599, so added or renamed requests are caught.
   - `open()` helpers keep initial-load calls separate, because dev mode runs load effects twice under StrictMode.
   - Scope alert locators to `<main>`, because Next's route announcer also has `role=alert`.
   - The settings fixture lists model tasks out of order on purpose, to test reordering and appending unknown tasks.
6. **Visual suite.**
   - Baselines come from the dev container's Chromium, so the suite is a local gate and is not run in CI.
   - Fixtures are deterministic: no clock dates, no random values.
   - The Next.js dev-tools portal is removed before each screenshot, because its inline style overrides injected CSS.
7. **Browsers and lint scope.**
   - Playwright uses the preinstalled Chromium at `/opt/pw-browsers/chromium` when present (or `PW_CHROMIUM`). CI installs Chromium instead.
   - ESLint ignores `.claude/**` (agent worktrees with full app copies) and `evals/**` (probes importing files that exist only in eval replicas).

## Code

`src/guardrails/`, `src/properties/logic.property.test.ts`, `scripts/mutants.mjs`, `tests/e2e/helpers.ts`, `tests/visual/screens.spec.ts`, `tests/visual/mocks.ts`, `playwright.config.ts`, `eslint.config.mjs`, `vitest.config.mts`
