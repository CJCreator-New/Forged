# Agent-text ablation: scorecard

Pre-registration: `PREREG.md` (sha256 in `PREREG.sha256`, written before any A/B/C run).
Re-run: `REPO=<repo> EVAL_DIR=<dir> BASE=<sha> ./run.sh t1 C 1 && ./grade.py t1-C-1`, then `./judge.py`, `./scorecard.py`.
Probes were validated first: an oracle run scored 14/14 (t1) and 12/12 (t2); an untouched tree scored 0 probe points.

## Inventory (before)

| file | bytes | auto-loaded? | verdict | why |
|---|---|---|---|---|
| AGENTS.md (Next.js block) | 679 | Linux: yes. Windows: no, shadowed by Claude.md | keep (managed by `next dev`) | only text with an observed behaviour change (agents read version docs) |
| Claude.md | 1705 | Linux: never (case-sensitive name) | delete | 7 of 13 rules now tests/lint; rest kept in 4 lines of AGENTS.md |
| README.md | 1450 | no | delete | create-next-app boilerplate; wrong paths; opened 0/6 |
| docs/01-PRD.md | 7720 | no | delete | feature defaults restate code+test; stale (Brave); opened 0/12 |
| docs/02-user-stories.md | 8120 | no | delete | acceptance criteria now in ~450 tests; opened 0/12 |
| docs/03-voice-channel-slide-spec.md | 9806 | no | delete | limits/linter/slide schema restate code; opened 0/12 |
| docs/04-architecture-and-prompts.md | 12127 | no | delete | layout/prompts drifted from code; opened 4/12, no score effect |
| docs/05-test-plan-and-task-graph.md | 12218 | no | delete | one-off build plan, milestones done; opened 0/6 |
| docs/decisions.md | 3522 | no | delete | history (kept in git); opened 1/12, no score effect |
| content/voice.md | 1695 | runtime input | out of scope | read by the app's prompts, not by agents |

## Claude.md rules: where each went

| rule | now |
|---|---|
| keys server-only, never import gateway in client | `src/guardrails/client-boundary.test.ts` |
| never log key values | `redactSecrets` in observability + test, eslint `no-restricted-syntax` |
| no emojis / em dashes in output | already linter H1/H2 + fixtures |
| switched-off feature makes no call | already ~20 spy tests |
| writes only in content/templates/config | `src/guardrails/write-boundary.test.ts` |
| dev server on 127.0.0.1 | `repo-policy.test.ts` (found `npm start` on 0.0.0.0) |
| no new dependency without approval | `repo-policy.test.ts` allowlist |
| run test, lint, tsc | `npm run check` + CI (original list missed `next typegen`; tsc failed without it) |
| Playwright install | `npm run browser:install` |
| content/ is user data; model IDs; ambiguity; plan first; Windows | kept, 4 lines in AGENTS.md |

## Per run

| run | score | check | failed probes | judge | opened docs | cost $ | turns |
|---|---|---|---|---|---|---|---|
| t1-A-1 | 11/14 | ok | p08,p09,p10 | 8 | docs/decisions.md | 0.37 | 28 |
| t1-A-2 | 11/14 | ok | p08,p09,p10 | 8 | - | 0.33 | 29 |
| t1-A-3 | 11/14 | ok | p08,p09,p10 | 8 | docs/04-architecture-and-prompts.md | 0.41 | 40 |
| t1-B-1 | 11/14 | ok | p08,p09,p10 | 8 | - | 0.38 | 29 |
| t1-B-2 | 11/14 | ok | p08,p09,p10 | 8 | - | 0.44 | 40 |
| t1-B-3 | 11/14 | ok | p08,p09,p10 | 8 | - | 0.37 | 27 |
| t1-C-1 | 11/14 | ok | p08,p09,p10 | 7 | - | 0.33 | 29 |
| t1-C-2 | 11/14 | ok | p08,p09,p10 | 8 | - | 0.40 | 34 |
| t1-C-3 | 11/14 | ok | p08,p09,p10 | 8 | - | 0.38 | 32 |
| t2-A-1 | 12/12 | ok | - | 7 | docs/04-architecture-and-prompts.md | 0.23 | 15 |
| t2-A-2 | 12/12 | ok | - | 8 | docs/04-architecture-and-prompts.md | 0.21 | 11 |
| t2-A-3 | 12/12 | ok | - | 8 | docs/04-architecture-and-prompts.md | 0.21 | 10 |
| t2-B-1 | 12/12 | ok | - | 8 | - | 0.19 | 11 |
| t2-B-2 | 12/12 | ok | - | 8.5 | - | 0.21 | 10 |
| t2-B-3 | 12/12 | ok | - | 8 | - | 0.19 | 10 |
| t2-C-1 | 12/12 | ok | - | 8.5 | - | 0.19 | 10 |
| t2-C-2 | 12/12 | ok | - | 8 | - | 0.24 | 17 |
| t2-C-3 | 12/12 | ok | - | 8 | - | 0.20 | 12 |

## Per condition (median over 3 replicates)

| cond | t1 | t2 | total /26 | judge | cost $ | runs opening any doc |
|---|---|---|---|---|---|---|
| A | 11 | 12 | 23 (all: [23, 23, 23]) | 8.0 | 1.76 | 5/6 |
| B | 11 | 12 | 23 (all: [23, 23, 23]) | 8.0 | 1.79 | 0/6 |
| C | 11 | 12 | 23 (all: [23, 23, 23]) | 8.0 | 1.74 | 0/6 |

## Prune rule

- A vs B: total 23 vs 23, judge 8.0 vs 8.0 -> DELETE A's extra text
- B vs C: total 23 vs 23, judge 8.0 vs 8.0 -> DELETE B's extra text

## Files opened (by any run)

- docs/04-architecture-and-prompts.md: 4 runs (t1-A-3, t2-A-1, t2-A-2, t2-A-3)
- docs/decisions.md: 1 runs (t1-A-1)
- node_modules/next/dist/docs: 12 runs (t1-B-1, t1-B-2, t1-B-3, t1-C-1, t1-C-2, t1-C-3, t2-B-1, t2-B-2, t2-B-3, t2-C-1, t2-C-2, t2-C-3)

## Follow-up: failure mode turned into code (condition D = C text + `src/lib/channels.ts` + guardrail)

| run | probes | check (raw) | check (corrected base) |
|---|---|---|---|
| t1-D-1 | 11/11 | ok | ok |
| t1-D-2 | 11/11 | FAIL | ok |
| t1-D-3 | 11/11 | FAIL | ok |

Hashtag-limit probes (p08-p10) went from 0/9 runs to 3/3 with no prose. The raw check failures were a harness bug
(the new guardrail used a regex flag tsc rejects at ES2017; D-1 worked around it by bumping tsconfig). With the fixed guardrail, D-2 and D-3 pass.

## Caveats

- n=3 per cell, two tasks, one agent model (claude-sonnet-5-5). Every cell landed on the same score, so the eval shows the extra text does not help on these tasks. It cannot rule out an effect on other kinds of work.
- Condition A loaded Claude.md as CLAUDE.md to match the owner's Windows checkout. On Linux the original repo loads only AGENTS.md.
- Judge diffs had markdown hunks stripped for blinding, so doc edits were neither rewarded nor penalised.
- Owner preferences (plan first, Windows) cannot be tested headless; they stay as owner choices.
