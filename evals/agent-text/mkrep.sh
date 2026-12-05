#!/usr/bin/env bash
# mkrep.sh <A|B|C|REF> <dest>  -- build an isolated single-commit replica (no history to leak deleted docs)
set -euo pipefail
cond=$1; dest=$2; BASE=${BASE:-6e63655}; E=${EVAL_DIR:-/home/user/eval}
rm -rf "$dest"; mkdir -p "$dest"
git -C "${REPO:-/home/user/Forged}" archive "$BASE" | tar -x -C "$dest" && rm -rf "$dest/evals"
cd "$dest"
case $cond in
  A) git mv -f Claude.md CLAUDE.md 2>/dev/null || mv Claude.md CLAUDE.md ;;   # owner's Windows: Claude.md loads as CLAUDE.md
  B) rm -f Claude.md README.md docs/05-test-plan-and-task-graph.md
     { cat $E/nextblock.md; cat $E/root-min.md; printf -- '- Product specs and past decisions: `docs/` (PRD, user stories, channel/slide/linter spec, architecture and prompts, decisions).\n'; } > AGENTS.md
     echo "@AGENTS.md" > CLAUDE.md ;;
  C|D|REF) rm -rf Claude.md README.md docs
     { cat $E/nextblock.md; cat $E/root-min.md; } > AGENTS.md
     echo "@AGENTS.md" > CLAUDE.md ;;
esac
cp -al "${REPO:-/home/user/Forged}"/node_modules node_modules
cp -r "${REPO:-/home/user/Forged}"/.next .next 2>/dev/null || true
git init -q && git add -A && GIT_AUTHOR_DATE=2026-12-01T00:00:00Z GIT_COMMITTER_DATE=2026-12-01T00:00:00Z \
  git -c user.name=eval -c user.email=eval@local commit -qm base
