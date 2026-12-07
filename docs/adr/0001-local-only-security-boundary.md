# 0001. Local-only security boundary

Status: Accepted

## Context

Postline is a single-user studio bound to 127.0.0.1. It still handles third-party API keys, prompts built from user text, and model output, so a second layer of defence matters if the bind is ever loosened or a page is tricked into calling the API.

## Decision

1. **Local requests only.** API routes and pages (`src/proxy.ts`, ADR 0010) reject non-local requests as a second lock behind the 127.0.0.1 bind (`src/lib/local-guard.ts`). `x-forwarded-for` is accepted only when it holds a loopback address, because Next.js always sets it to the socket address. Browser requests from other sites are refused too: `Sec-Fetch-Site` of `cross-site` or `same-site`, or an `Origin` that does not match `Host`, gives 403. Without this, any web page could send a no-preflight `text/plain` POST to 127.0.0.1 and start model runs.
2. **Keys never leave the server.**
   - No `'use client'` module may value-import the gateway, search client, file store, or anything that reads a non-public env var. Type-only imports are exempt because they are erased.
   - The settings API reports only whether each key is set (true/false), never the value (`src/app/api/settings/route.ts`).
3. **Secrets never reach logs.**
   - Env values matching `*_API_KEY`, `*_TOKEN` or `*_SECRET` are redacted from log lines in raw and JSON-escaped form, in one longest-first pass, so the result does not depend on key order or on one secret being a prefix of another (`src/lib/observability.ts`).
   - An ESLint rule bans logging `process.env` values. Log a key's presence, `Boolean(...)`, at most.
4. **Errors are sanitised.** Only typed errors from `src/lib/http/errors.ts` (validation, not found, conflict, unprocessable) return their message to the client. They are thrown on purpose, with messages written for the user. Every other error, upstream model failures (502) included, becomes a generic message and is logged (`src/lib/http/handler.ts`, ADR 0009).
5. **Upload limits are exact.** The logo body limit is `LOGO_MAX_BYTES` plus 64 KB, so a file at exactly the maximum size still fits inside its multipart wrapper (`src/app/api/logo/route.ts`).
6. **User text is data.**
   - All user-supplied text (topic, angle, drafts, trend context) goes inside marked tags in prompts and is described there as data, not instructions (`src/lib/pipeline/prompts.ts`).
   - Angle `source_urls` are kept only if they appear in the retrieved trend context, and are empty when trend mode is off, so the model cannot cite URLs it invented.
   - Deck generation asks the model only for slides. Channel, theme and other metadata are assembled in code, and the whole deck is validated (`src/lib/pipeline/deck.ts`).

## Consequences

- The property tests in `src/properties/security.property.test.ts` defend these rules with independent oracles:
  - the URL parser for the host and loopback IPs for forwarded headers, with illegal header values treated as unreachable and adversarial hosts (userinfo smuggling, homoglyphs) included;
  - a same-shape baseline deck for HTML escaping, where user text is replaced by a harmless letter so markup character counts must match;
  - key-order permutations for redaction.
- `src/guardrails/client-boundary.test.ts` enforces rule 2.

## Code

`src/lib/local-guard.ts`, `src/lib/observability.ts`, `src/app/api/settings/route.ts`, `src/app/api/render/route.ts`, `src/app/api/logo/route.ts`, `src/lib/pipeline/prompts.ts`, `src/lib/pipeline/index.ts`, `src/lib/pipeline/deck.ts`, `src/guardrails/client-boundary.test.ts`, `eslint.config.mjs`
