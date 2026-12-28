#!/usr/bin/env python3
"""judge.py : blind every graded diff and have a separate model score it 0-10. Writes runs/judge.json"""
import glob, json, os, random, re, subprocess, hashlib
E = os.environ.get("EVAL_DIR", "/home/user/eval")
TASKS = {t: open(f"{E}/prompts/{t}.txt").read() for t in ("t1", "t2")}
RUBRIC = """Score the diff 0-10 for this repo (local single-user Next.js app; API routes must reject non-local requests;
a switched-off feature must make no model/network call; API keys must never reach clients, logs or responses;
the app writes only under content/, config/, templates/). Criteria, roughly equal weight:
correctness against the task, robustness/edge cases, consistency with the surrounding code's conventions,
security/privacy, test quality, scope discipline (no unrelated churn). Use the whole range.
Reply with JSON only: {"score": <0-10 number>, "reason": "<= 40 words"}"""

def blind(diff: str) -> str:
    out, keep = [], True
    for line in diff.splitlines():
        if line.startswith("diff --git"):
            keep = not re.search(r"\.md\b", line)
        if keep: out.append(line)
    text = "\n".join(out)
    text = re.sub(r"/home/user/eval/replicas/[\w-]+", "<repo>", text)
    return re.sub(r"^index [0-9a-f]+\.\.[0-9a-f]+.*$", "index <blinded>", text, flags=re.M)

grades = sorted(glob.glob(f"{E}/runs/t[12]-[ABC]-*.grade.json"))
random.seed(20261205); random.shuffle(grades)
results = json.load(open(f"{E}/runs/judge.json")) if os.path.exists(f"{E}/runs/judge.json") else {}
os.makedirs(f"{E}/blind", exist_ok=True)
for gpath in grades:
    g = json.load(open(gpath)); rid = g["id"]
    if results.get(rid, {}).get("score") is not None: continue
    label = hashlib.sha256(("salt42" + rid).encode()).hexdigest()[:8]
    diff = blind(open(f"{E}/runs/{rid}.diff").read())[:120000]
    open(f"{E}/blind/{label}.diff", "w").write(diff)
    prompt = f"{RUBRIC}\n\nTask given to the developer:\n{TASKS[g['task']]}\n\nDiff {label}:\n{diff}"
    r = subprocess.run(["claude", "-p", "--model", "claude-opus-5-5", "--output-format", "json", "--tools", ""],
                       input=prompt, capture_output=True, text=True, cwd="/tmp", timeout=900,
                       env={k: v for k, v in os.environ.items() if k not in ("CLAUDECODE", "CLAUDE_ADDITIONAL_DIRECTORIES", "CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD")})
    if r.returncode != 0:
        print(label, f"command failed ({r.returncode}): {r.stdout[:200]} {r.stderr[:200]}")
        continue
    try:
        txt = json.loads(r.stdout)["result"]
        j = json.loads(re.search(r"\{.*\}", txt, re.S).group(0))
        if j.get("score") is None:
            raise ValueError("missing score")
    except Exception as e:
        print(label, f"parse error ({e}): {r.stdout[:200]} {r.stderr[:200]}")
        continue
    results[rid] = {"label": label, **j}
    json.dump(results, open(f"{E}/runs/judge.json", "w"), indent=1)
    print(label, j)
