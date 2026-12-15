"""New-term scan of the Chrome Web Store. Run daily (or weekly). Standard library only.

Usage: python3 scan.py
Env:   SCAN_DATA_DIR  where snapshots/, new/ and runs/ live (default: ./data next to this file)
       SWEEP_SECONDS  time budget for the seed sweep (default 1500)

Steps: sitemap snapshot + diff -> details of ids new since the last snapshot -> seed sweep
       -> term detection -> page-1 check -> runs/YYYY-MM-DD/report.csv and summary.md
"""
import sys, os, json, time, csv, subprocess, collections, concurrent.futures as cf

H = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, H)
from cws import get, blobs, items
import terms, check

DATA = os.environ.get("SCAN_DATA_DIR", os.path.join(H, "data"))
SWEEP = os.environ.get("SWEEP_SECONDS", "1500")
day = time.strftime("%Y-%m-%d", time.gmtime())
R = f"{DATA}/runs/{day}"
os.makedirs(R, exist_ok=True)

# 1 sitemap snapshot and diff against the previous one
r = subprocess.run([sys.executable, H + "/snapshot.py", DATA], capture_output=True, text=True)
print(r.stdout.strip(), r.stderr[-300:])
newf = f"{DATA}/new/{day}.tsv"
new = [l.split("\t")[0] for l in open(newf, encoding="utf8")] if os.path.exists(newf) else []


# 2 details of the new ids (cap 6000)
def det(i):
    for t in range(3):
        try:
            a = {}
            for b in blobs(get("https://chromewebstore.google.com/detail/x/" + i + "?hl=en")):
                items(b, a)
            return a.get(i)
        except Exception:
            time.sleep(2 + 3 * t)


fresh = {}
with cf.ThreadPoolExecutor(6) as ex:
    for v in ex.map(det, new[:6000]):
        if v:
            fresh[v["id"]] = v
json.dump(fresh, open(R + "/fresh.json", "w"), ensure_ascii=False)
print("new ids", len(new), "details", len(fresh))

# 3 seed sweep (fresh each run)
subprocess.run([sys.executable, H + "/sweep.py", R, H + "/extra_terms.txt", SWEEP])

# 4 term detection: novelty among everything seen in this run
its = terms.load([R + "/fresh.json", R + "/items.json"])
cand = terms.find(its, new_days=45, old_days=90, min_items=3)
# terms concentrated in ids that appeared since the last snapshot (3+ publishers)
if fresh:
    c = collections.defaultdict(list)
    for x in fresh.values():
        for g in terms.grams(x["name"]):
            c[g].append(x)
    known = {t["term"] for t in cand}
    allg = collections.Counter(g for x in its if x["id"] not in fresh for g in terms.grams(x["name"]))
    for g, v in c.items():
        if g not in known and len(v) >= 3 and allg[g] <= len(v) and len({(a.get("site") or a["id"]) for a in v}) >= 3:
            cand.append(dict(term=g, n_new=len(v), n_old=allg[g], users=sum(a["users"] or 0 for a in v),
                             top=max(a["users"] or 0 for a in v), first_days_ago=1, last_days_ago=0,
                             examples=[a["name"][:60] for a in v[:3]]))
qs = [t["term"] for t in cand][:400]
wt = H + "/watch_terms.txt"
if os.path.exists(wt):
    qs += [l.strip() for l in open(wt, encoding="utf8") if l.strip() and not l.startswith("#")]
qs = list(dict.fromkeys(qs))

# 5 page-1 check
out = []
with cf.ThreadPoolExecutor(5) as ex:
    for q, rows in ex.map(check.run, qs):
        if rows is not None:
            out.append(check.stat(q, rows))
json.dump(out, open(R + "/page1.json", "w"), ensure_ascii=False)
out.sort(key=lambda s: (s["big_rel"] > 0, -s["new_users"]))


def newest(s):
    return sorted([r for r in s["rows"] if r["rel"] and r["age"] is not None and r["age"] <= 120],
                  key=lambda r: -r["users"])


with open(R + "/report.csv", "w", newline="", encoding="utf8") as f:
    w = csv.writer(f)
    w.writerow(["term", "relevant_on_page1", "max_users_relevant", "n_10k_plus", "new_120d", "new_users_total",
                "new_max_users", "newest_age_days", "top_new_examples"])
    for s in out:
        nw = newest(s)
        w.writerow([s["q"], s["n_rel"], s["max_rel"], s["big_rel"], s["n_new"], s["new_users"], s["new_max"],
                    min([r["age"] for r in nw] or [""]),
                    " | ".join(f"{r['name'][:50]} ({r['users']}, {r['age']}d)" for r in nw[:3])])

# 6 short markdown summary: open terms whose newest relevant entrant is at most 7 days old come first
opened = [s for s in out if s["big_rel"] == 0 and s["new_users"] >= 300]
hot = [s for s in opened if min([r["age"] for r in newest(s)] or [999]) <= 7]
lines = [f"# New-term scan {day}", "",
         f"New ids since last snapshot: {len(new)} (details read: {len(fresh)}). Terms checked: {len(out)}. "
         f"Open terms (no 10k+ relevant on page 1, new entrants >= 300 users): {len(opened)}, "
         f"of which with an entrant 7 days old or less: {len(hot)}.", "",
         "| term | max relevant users | new entrants | their users | newest (days) | top new |",
         "| --- | --- | --- | --- | --- | --- |"]
for s in (hot + [x for x in opened if x not in hot])[:30]:
    nw = newest(s)
    top = "; ".join(f"{r['name'][:40]} ({r['users']})" for r in nw[:2]).replace("|", "/")
    lines.append(f"| {s['q']} | {s['max_rel']} | {s['n_new']} | {s['new_users']} | "
                 f"{min([r['age'] for r in nw] or [''])} | {top} |")
open(R + "/summary.md", "w", encoding="utf8").write("\n".join(lines) + "\n")
print("\n".join(lines[:3]))
