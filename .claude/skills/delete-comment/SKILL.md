---
name: delete-comment
description: Sweep code comments out of Postline and ratchet the comment baseline down. Use when the user runs /delete-comment, asks to delete, audit or prune comments, or when `local/no-comments` fails. Optional argument is a path (file or folder) to limit the sweep; default is the whole repo.
---

# /delete-comment

Comments are banned by the `local/no-comments` ESLint rule (`eslint-rules/no-comments.mjs`). Files that still have comments are grandfathered in `config/comment-baseline.json`. The guardrail `src/guardrails/comment-ratchet.test.ts` fails when the baseline is higher than reality, so each sweep must lower it. Never raise a baseline number or add a file to it.

Tool directives (`eslint-disable`, `@ts-expect-error <reason>`, `/// <reference>`, `@vitest-environment`) are not comments for this rule.

## 1. Inventory

```powershell
node scripts/comments.mjs list $ARGUMENTS > comments.json
```

This uses ESLint's parser, so it counts exactly what the lint rule counts. Keep `comments.json` out of git (write it to a temp folder).

## 2. Categorise every comment

Read each comment in context: open the file, read the code around it, and check that any file, symbol or line number it cites still exists and matches. Assign exactly one category:

| Category | Test | Action |
| --- | --- | --- |
| Tautology | Restates what names, types or code already show. | Delete. |
| Stale | Cites line numbers, files, symbols or behaviour that no longer match, or narrates history ("used to", "Phase 3", "as before"). | Delete. |
| Excuse | Justifies a hack, workaround, TODO, silent `catch`, or "good enough" shortcut that the code should fix. | Delete and file an issue. |
| Decision Record | Explains a non-obvious why (security, a11y, compatibility, a deliberate trade-off) that a competent engineer would get wrong from the code alone. | Move to an ADR, then delete. |

Be strict. Most comments are tautology or stale. If torn between decision and tautology, ask: "would someone reading only the code make a wrong change without this?"

For more than ~100 comments, split by top-level folder and categorise in parallel subagents. Each one writes `{ id, file, line, category, reason, issue_title?, issue_body?, adr_topic?, decision_text? }` to its own JSON file. Then merge and review the list before acting.

## 3. Act

1. **Decision Records → ADRs.** Group comments by decision. Add or extend files in `docs/adr/` using the next free number and the format of the existing ADRs (Status, Context, Decision, Consequences, Code). Extend an existing ADR when the decision already has one. Update `docs/adr/README.md`.
2. **Excuses → issues.** One issue per hack (group comments that excuse the same hack), on the repo's GitHub. The body says what the hack is, where it is, the proper fix, and quotes the deleted comment:
   ```powershell
   gh api repos/cjcreator-new/forged/issues -f title="..." -f body="..."
   ```
   Check open issues first so you don't file duplicates. Verify any claim about other code before filing.
3. **Delete.** Build `{ "path/file.ts": [startLine, ...] }` from the categorised list (all four categories) and preview, then apply:
   ```powershell
   node scripts/comments.mjs delete --dry targets.json
   node scripts/comments.mjs delete targets.json
   ```
   This removes the whole line for a comment on its own line, the trailing part for an end-of-line comment, and the `{ }` braces for JSX comments.
4. If deleting a comment leaves code unclear, rename or extract instead of keeping the comment.

## 4. Ratchet and verify

```powershell
$env:UPDATE_COMMENT_BASELINE=1; npx vitest run src/guardrails/comment-ratchet.test.ts; Remove-Item Env:UPDATE_COMMENT_BASELINE
npm run check
```

The update mode only lowers numbers. Done means `npm run check` passes and `config/comment-baseline.json` shrank. Report: comments removed by category, lines shed (`git diff --shortstat`), ADRs added or updated, and issues filed with links.
