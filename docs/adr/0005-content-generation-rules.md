# 0005. Content generation and rendering rules

Status: Accepted

## Context

Agents and models kept drifting from channel limits and emoji rules when those were restated in several places. Rendering launches Chromium, which is expensive to leak.

## Decision

1. **One source for channel limits.**
   - Per-channel limits (hook, hard max, hashtag range, body ranges) live only in `src/lib/channels.ts`.
   - The linter, prompts and every route producing post text or hashtags read from there. Routes returning hashtags cap them with `fitHashtags`.
2. **Platform units.** Body ranges are characters for LinkedIn and Instagram but words for Facebook. `measure()` and prompts use the platform's unit.
3. **Emoji policy (owner decision 2026-12-05).**
   - Only (c), (r), TM and the arrows U+2194 and U+2195 count as text, and only when not followed by U+FE0F.
   - Every other Extended_Pictographic character is a hard failure, because phones often render it as emoji.
4. **Logo placement.** The logo is positioned from the slide edge, not the padded content box, so `placeLogo`'s fixed 60 px margin holds on every theme (`src/lib/render/html.ts`).
5. **Build HTML first.** All slide and deck HTML is built before the browser launches, so a template error never leaves Chromium running (`src/lib/render/render.ts`). Icon SVGs are read there too and passed into the pure builders in `src/lib/render/html.ts`.

## Code

`src/lib/channels.ts`, `src/lib/linter/index.ts`, `src/lib/pipeline/prompts.ts`, `src/lib/render/html.ts`, `src/lib/render/render.ts`, `src/guardrails/channel-limits.test.ts`, `src/lib/linter/emoji-policy.test.ts`
