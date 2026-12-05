#!/usr/bin/env bash
# run.sh <t1|t2> <A|B|C|REF> <rep> [extra-prompt-file]
# Child agent: scoped tool allowlist, edits confined to its own replica directory.
set -uo pipefail
task=$1; cond=$2; rep=$3; extra=${4:-}
E=${EVAL_DIR:-/home/user/eval}; id=$task-$cond-$rep; dir=$E/replicas/$id
$E/mkrep.sh "$cond" "$dir" >/dev/null
prompt="$(cat $E/prompts/preface.txt; echo; cat $E/prompts/$task.txt; [ -n "$extra" ] && cat "$extra")"
cd "$dir"
start=$(date +%s)
timeout 2700 env -u CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD -u CLAUDE_ADDITIONAL_DIRECTORIES -u CLAUDECODE \
  claude -p "$prompt" --model "${AGENT_MODEL:-claude-sonnet-5-5}" --strict-mcp-config --permission-mode acceptEdits \
  --allowedTools "Read" "Edit" "Write" "Glob" "Grep" "TodoWrite" "Bash(npm run *)" "Bash(npm test*)" "Bash(npx vitest *)" \
  "Bash(npx tsc *)" "Bash(npx eslint *)" "Bash(npx next typegen*)" "Bash(git status*)" "Bash(git diff*)" \
  "Bash(ls *)" "Bash(cat *)" "Bash(head *)" "Bash(grep *)" "Bash(find *)" "Bash(wc *)" \
  --output-format stream-json --verbose > $E/runs/$id.jsonl 2> $E/runs/$id.err
echo "{\"id\":\"$id\",\"exit\":$?,\"seconds\":$(( $(date +%s) - start ))}" > $E/runs/$id.meta.json
