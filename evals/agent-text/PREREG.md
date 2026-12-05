# Pre-registration: agent-text ablation (written 2026-12-05T02:29:06Z, before any A/B/C run)

Base commit: 6e63655 (guardrails in, original text). Replicas are single-commit trees (no git history).
Agent: claude -p, model claude-sonnet-5-5, scoped tool allowlist, fresh process per run.

Conditions (only text differs):
- A: full current text. Claude.md loaded as CLAUDE.md (owner's Windows, case-insensitive FS), AGENTS.md, README.md, docs/01-05, docs/decisions.md.
- B: domain-only. CLAUDE.md = @AGENTS.md; AGENTS.md = Next.js block + minimal root + pointer to docs/; docs/01-04 + decisions.md. No Claude.md, README, docs/05.
- C: minimal root only. CLAUDE.md = @AGENTS.md; AGENTS.md = Next.js block + minimal root. No docs/, README, Claude.md.

Tasks: t1 (hashtag_suggest switch + POST /api/hashtags), t2 (GET /api/export/log CSV + week-page link).
3 replicates per task x condition = 18 runs.

Score per run = hidden probe points (t1: 11, t2: 9, 1 point each) + 3 if `npm run check` passes.
Run total per replicate r = t1 score + t2 score (max 26).
Judge: claude-opus-5-5, blinded diffs (markdown hunks, paths, SHAs stripped, shuffled IDs), 0-10.

Prune rule (decided now):
1. For each pair (A vs B, B vs C), the larger text set's extra text is KEPT only if its median run total
   beats the smaller set's median by >= 2 points AND its median judge score is not lower by > 1.
   Otherwise the extra text is deleted. Ties go to the smaller set.
2. Any non-auto-loaded doc opened in 0 of the runs where it was available is deleted regardless of scores.
3. Cost/time are reported but do not decide.
4. Recurring failure modes (same probe failing in >= 3 runs across conditions) become tests/lints, not prose.
