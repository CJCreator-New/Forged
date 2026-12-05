# 0007. No code comments, enforced by a ratcheting lint rule

Status: Accepted (2026-12-05)

## Context

An audit of 536 comments found 57% tautologies, 21% stale (mostly line-number citations into other files that had drifted, and milestone narration), and 2% excuses that let hacky code survive and spread. The 21% that recorded real decisions were scattered and unreviewable.

## Decision

1. **Ban comments.** Code comments are banned by the `local/no-comments` ESLint rule in `eslint-rules/no-comments.mjs`. Tool directives (`eslint-disable`, `@ts-expect-error <reason>`, triple-slash references, `@vitest-environment`) are allowed.
2. **Each kind of comment has a home.**
   - Decisions go into an ADR in `docs/`.
   - Hacks become GitHub issues.
   - Unclear code gets renamed or extracted.
3. **Ratchet.**
   - Files that still had comments when the rule landed are listed with their count in `config/comment-baseline.json`. Lint fails when a file exceeds its count, or when a file not listed has any comment.
   - `src/guardrails/comment-ratchet.test.ts` fails when a count is higher than reality, so every cleanup lowers the baseline. Its update mode only lowers numbers.
   - Never raise a number or add a file.
4. **Repeatable sweep.** The `/delete-comment` skill repeats the audit, using `scripts/comments.mjs` to list and delete comments through ESLint's own parser.

## Consequences

- Readers lose inline context. Names and ADRs must carry it.
- The baseline file shrinks over time and can be deleted when empty.

## Code

`eslint-rules/no-comments.mjs`, `eslint.config.mjs`, `config/comment-baseline.json`, `src/guardrails/comment-ratchet.test.ts`, `scripts/comments.mjs`
