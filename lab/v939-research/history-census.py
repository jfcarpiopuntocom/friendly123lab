#!/usr/bin/env python3
"""Inventory the pinned upstream ancestry. Classification is triage, not coverage."""
import collections, json, pathlib, re, subprocess, sys
upstream = pathlib.Path(sys.argv[1])
pin = "d303b687f783d66cc432650239a31360de8ff41c"
out = pathlib.Path(sys.argv[2])
def git(*args):
    return subprocess.check_output(["git", "-C", str(upstream), *args], text=True, encoding="utf-8", errors="replace")
assert git("rev-parse", pin).strip() == pin
raw = git("log", "--no-merges", "--format=%x1e%H%x1f%s", "--name-only", "--no-renames", pin)
pattern = re.compile(r"\b(fix(?:ed|es)?|bug(?:fix|s)?|hotfix|regress(?:ion|ions|ed)?|correct(?:ion|ed|s)?|correg\w*|arregl\w*|inciden\w*|repar\w*|crash|panic|deadlock|race|rollback|dedup\w*|idempot\w*|desbord\w*|overflow|lost|perdid\w*|pérdid\w*)\b", re.I)
test_path = re.compile(r"^(?:test|tests|qa|[^/]+/qa)/.*(?:\.test\.|\.spec\.|regression|property)", re.I)
rows = []
for chunk in raw.split("\x1e"):
    if "\x1f" not in chunk:
        continue
    head, *paths = chunk.strip("\n").splitlines()
    sha, subject = head.split("\x1f", 1)
    paths = sorted(set(x for x in paths if x.strip()))
    tests = [p for p in paths if test_path.search(p)]
    matches = sorted(set(m.group(0).lower() for m in pattern.finditer(subject)))
    rows.append(dict(sha=sha, subject=subject, candidate=bool(matches), terms=matches, tests=tests, sourcePaths=[p for p in paths if p.startswith(("docs/","src/","cloudflare-")) and not test_path.search(p)]))
candidates = [r for r in rows if r["candidate"]]
summary = dict(ancestry=pin, nonMergeCommits=len(rows), keywordCandidates=len(candidates), candidatesWithTouchedTests=sum(bool(r["tests"]) for r in candidates), candidatesWithoutTouchedTests=sum(not r["tests"] for r in candidates), distinctTouchedTestPaths=len({p for r in candidates for p in r["tests"]}), limitations=["Commit subjects can omit bugs; matches can be false positives; multiple commits can fix one bug; a touched test is not proof of regression or property coverage; merged branches not reachable from pinned ancestry are excluded; no source content or author metadata copied."])
out.mkdir(parents=True, exist_ok=True)
(out/"history-census.json").write_text(json.dumps({"summary":summary,"commits":rows},ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
(out/"history-census-summary.json").write_text(json.dumps(summary,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
print("LAB_HISTORY_CENSUS",json.dumps(summary,ensure_ascii=False))
