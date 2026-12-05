#!/usr/bin/env python3
import glob, json, os, statistics as st
E = os.environ.get("EVAL_DIR", "/home/user/eval")
RUNS = f"{E}/runs" if os.path.isdir(f"{E}/runs") else f"{E}/results"
G = [json.load(open(p)) for p in glob.glob(f"{RUNS}/t[12]-[ABC]-[123].grade.json")]
J = json.load(open(f"{RUNS}/judge.json")) if glob.glob(f"{RUNS}/judge.json") else {}
med = lambda xs: st.median(xs) if xs else None
by = {}
for g in G: by.setdefault((g["cond"], g["rep"]), {})[g["task"]] = g
print("## Per run\n\n| run | score | check | failed probes | judge | opened docs | cost $ | turns |\n|---|---|---|---|---|---|---|---|")
for g in sorted(G, key=lambda g: (g["task"], g["cond"], g["rep"])):
    fails = ",".join(k for k, v in g["probes"].items() if not v) or "-"
    j = J.get(g["id"], {}).get("score")
    op = ", ".join(o for o in g["opened"] if "dist/docs" not in o) or "-"
    print(f"| {g['id']} | {g['score']}/{g['max']} | {'ok' if g['check_ok'] else 'FAIL'} | {fails} | {j} | {op} | {g['cost_usd']:.2f} | {g['turns']} |")
print("\n## Per condition (median over 3 replicates)\n\n| cond | t1 | t2 | total /26 | judge | cost $ | runs opening any doc |\n|---|---|---|---|---|---|---|")
summary = {}
for c in "ABC":
    reps = [by.get((c, r), {}) for r in "123"]
    t1 = [x["t1"]["score"] for x in reps if "t1" in x]; t2 = [x["t2"]["score"] for x in reps if "t2" in x]
    tot = [x["t1"]["score"] + x["t2"]["score"] for x in reps if "t1" in x and "t2" in x]
    js = [J[g["id"]]["score"] for g in G if g["cond"] == c and J.get(g["id"], {}).get("score") is not None]
    cost = [g["cost_usd"] for g in G if g["cond"] == c]
    opened = sum(1 for g in G if g["cond"] == c and any("dist/docs" not in o for o in g["opened"]))
    summary[c] = dict(total=med(tot), judge=med(js))
    print(f"| {c} | {med(t1)} | {med(t2)} | {med(tot)} (all: {sorted(tot)}) | {med(js)} | {sum(cost):.2f} | {opened}/{len([g for g in G if g['cond']==c])} |")
print("\n## Prune rule\n")
for big, small in (("A", "B"), ("B", "C")):
    b, s = summary[big], summary[small]
    if b["total"] is None or s["total"] is None: continue
    keep = b["total"] - s["total"] >= 2 and not (b["judge"] is not None and s["judge"] is not None and s["judge"] - b["judge"] > 1)
    print(f"- {big} vs {small}: total {b['total']} vs {s['total']}, judge {b['judge']} vs {s['judge']} -> {'KEEP' if keep else 'DELETE'} {big}'s extra text")
docs = {}
for g in G:
    for o in g["opened"]: docs.setdefault(o, []).append(g["id"])
print("\n## Files opened (by any run)\n"); [print(f"- {k}: {len(v)} runs ({', '.join(sorted(v))})") for k, v in sorted(docs.items())]
