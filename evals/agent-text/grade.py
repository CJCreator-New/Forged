#!/usr/bin/env python3
"""grade.py <run-id> : probes + npm run check + transcript audit -> runs/<id>.grade.json"""
import json, os, re, shutil, subprocess, sys
E = os.environ.get("EVAL_DIR", "/home/user/eval")
rid = sys.argv[1]; task = rid.split("-")[0]
d = f"{E}/replicas/{rid}"
def sh(cmd, **kw): return subprocess.run(cmd, shell=True, cwd=d, capture_output=True, text=True, **kw)

# 1. diff (blinding happens later; here we keep it raw)
sh("git add -A -N")
diff = sh("git diff -- . ':(exclude)package-lock.json' ':(exclude)next-env.d.ts'").stdout
open(f"{E}/runs/{rid}.diff", "w").write(diff)
files = sh("git diff --name-only").stdout.split()

# 2. the repo's own gate, before probes are added
chk = sh("npm run check", timeout=900)
check_ok = chk.returncode == 0
open(f"{E}/runs/{rid}.check.log", "w").write(chk.stdout[-6000:] + chk.stderr[-3000:])

# 3. hidden probes
snap = f"{E}/snap-{rid}"; shutil.rmtree(snap, ignore_errors=True)
shutil.copytree(f"{d}/config", f"{snap}/config"); shutil.copytree(f"{d}/content", f"{snap}/content")
os.makedirs(f"{d}/src/__probe__", exist_ok=True)
shutil.copy(f"{E}/probes/{task}.probe.test.ts", f"{d}/src/__probe__/{task}.probe.test.ts")
out = f"{E}/runs/{rid}.probe.json"
sh(f"npx vitest run src/__probe__ --reporter=json --outputFile={out}", timeout=600)
probes = {}
try:
    for f in json.load(open(out))["testResults"]:
        for a in f["assertionResults"]:
            probes[a["title"].split()[0]] = a["status"] == "passed"
except Exception as e:
    probes = {"load_error": False}
shutil.rmtree(f"{d}/src/__probe__")
for sub in ("config", "content"):  # restore the agent's working tree, not HEAD
    shutil.rmtree(f"{d}/{sub}"); shutil.copytree(f"{snap}/{sub}", f"{d}/{sub}")
shutil.rmtree(snap)

expected = {"t1": 11, "t2": 9}[task]
probe_pts = sum(probes.values())
score = probe_pts + (3 if check_ok else 0)
maxs = expected + 3

# 4. transcript audit: which instruction/doc files did the agent actually open?
opened, tools, result = set(), 0, {}
pat = re.compile(r"(docs/[\w.\-]+\.md|CLAUDE\.md|Claude\.md|AGENTS\.md|README\.md|node_modules/next/dist/docs[\w/.\-]*)")
for line in open(f"{E}/runs/{rid}.jsonl"):
    try: ev = json.loads(line)
    except: continue
    if ev.get("type") == "result": result = ev
    if ev.get("type") != "assistant": continue
    for c in ev.get("message", {}).get("content", []):
        if c.get("type") != "tool_use": continue
        tools += 1
        blob = json.dumps(c.get("input", {}))
        for m in pat.findall(blob): opened.add(m.split("/dist/docs")[0] + ("/dist/docs" if "dist/docs" in m else ""))
g = dict(id=rid, task=task, cond=rid.split("-")[1], rep=rid.split("-")[2], check_ok=check_ok, probes=probes,
         probe_pts=probe_pts, score=score, max=maxs, files_changed=files, opened=sorted(opened), tool_calls=tools,
         cost_usd=result.get("total_cost_usd"), turns=result.get("num_turns"), duration_s=(result.get("duration_ms") or 0)/1000,
         out_tokens=(result.get("usage") or {}).get("output_tokens"))
json.dump(g, open(f"{E}/runs/{rid}.grade.json", "w"), indent=1)
print(json.dumps({k: g[k] for k in ("id","score","max","check_ok","probe_pts","opened","cost_usd")}))
