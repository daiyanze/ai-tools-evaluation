"""The daily new-term scan, cut into small steps for Cloudflare Workflows.

Each function below is one kind of Workflow step. A step reads its input from the store (R2),
does a bounded amount of fetching (so it stays well inside one step's CPU and request limits),
writes its output back to the store and returns only a small summary. The same code runs under
CPython for local tests (see local_run.py), with a directory store and urllib instead of R2 and
the Workers fetch.

Store layout (keys):
  snap/LATEST                     day of the last complete snapshot
  snap/<day>/<bucket>.txt         sorted extension ids, one per line, bucketed by first letter (a-p)
  tmp/<run>/...                   per-run scratch files, deleted at the end of a run
  runs/<day>/report.csv, judged.csv, summary.md, index.html, new.txt
  latest.json                     {"day": ..., counts} of the last finished run
"""
import asyncio, collections, csv, io, json, re, time, urllib.parse

import check, cws, judge, seeds, terms

STORE = "https://chromewebstore.google.com"
BUCKETS = "abcdefghijklmnop"
SHARDS_PER_STEP = 6
DETAILS_PER_STEP = 150
QUERIES_PER_STEP = 100
CHECKS_PER_STEP = 75
MAX_NEW = 6000
MAX_TERMS = 400
MIN_IDS = 300000
CONCURRENCY = 6  # Workers allow 6 simultaneous outbound connections per invocation
KEEP_RUNS_DAYS = 30
SLIM = ("id", "name", "users", "cat", "site", "created", "rating", "nr")


class Ctx:
    def __init__(self, store, fetch_text, day, run):
        self.store, self.fetch_text, self.day, self.run = store, fetch_text, day, run

    def tmp(self, *parts):
        return "/".join(("tmp", self.run) + parts)


def today():
    return time.strftime("%Y-%m-%d", time.gmtime())


def batches(n, size):
    return (n + size - 1) // size


async def get(ctx, url, tries=3):
    last = None
    for t in range(tries):
        try:
            return await ctx.fetch_text(url)
        except Exception as e:  # network or HTTP error: back off and retry
            last = e
            await asyncio.sleep(2 + 4 * t)
    raise last


async def gather_limited(fns, limit=CONCURRENCY):
    sem = asyncio.Semaphore(limit)

    async def one(fn):
        async with sem:
            try:
                return await fn()
            except Exception:
                return None

    return await asyncio.gather(*(one(f) for f in fns))


def parse_items(html):
    acc = {}
    for b in cws.blobs(html):
        cws.items(b, acc)
    return acc


def slim(x):
    return {k: x.get(k) for k in SLIM}


async def read_json(ctx, key, default=None):
    t = await ctx.store.get_text(key)
    return default if t is None else json.loads(t)


async def write_json(ctx, key, obj):
    await ctx.store.put_text(key, json.dumps(obj, ensure_ascii=False), "application/json")


def read_lines(t):
    return [l for l in (t or "").split("\n") if l]


# ---------------------------------------------------------------- 1 sitemap snapshot and diff

async def start(store, fetch_text, day, run):
    """Shard list and the previous snapshot day."""
    ctx = Ctx(store, fetch_text, day, run)
    idx = await get(ctx, STORE + "/sitemap")
    shards = [l.replace("&amp;", "&") for l in re.findall(r"<loc>([^<]+)</loc>", idx)]
    prev = (await store.get_text("snap/LATEST") or "").strip()
    return {"shards": shards, "prev": prev if prev and prev != day else ""}


async def shard_batch(ctx, k, urls):
    """Fetch a few sitemap shards and write their ids, split by first letter."""
    async def one(u):
        h = await get(ctx, u, tries=4)
        return re.findall(r"<loc>https://chromewebstore\.google\.com/detail/[^/<]*/([a-p]{32})</loc>", h)

    res = await gather_limited([lambda u=u: one(u) for u in urls])
    if any(r is None for r in res):
        raise RuntimeError(f"sitemap shard batch {k}: {sum(r is None for r in res)} shard(s) failed")
    by = collections.defaultdict(list)
    for ids in res:
        for i in ids:
            by[i[0]].append(i)
    for b in BUCKETS:
        await ctx.store.put_text(ctx.tmp("ids", str(k), b + ".txt"), "\n".join(by.get(b, [])))
    return sum(len(r) for r in res)


async def diff_bucket(ctx, b, n_batches, prev):
    """Merge one letter's ids into today's snapshot and diff them against the previous snapshot."""
    cur = set()
    for k in range(n_batches):
        cur.update(read_lines(await ctx.store.get_text(ctx.tmp("ids", str(k), b + ".txt"))))
    cur = sorted(cur)
    await ctx.store.put_text(f"snap/{ctx.day}/{b}.txt", "\n".join(cur))
    new, gone = [], 0
    if prev:
        old = set(read_lines(await ctx.store.get_text(f"snap/{prev}/{b}.txt")))
        if old:
            new = [i for i in cur if i not in old]
            gone = len(old.difference(cur))
    await ctx.store.put_text(ctx.tmp("new", b + ".txt"), "\n".join(new))
    return {"ids": len(cur), "new": len(new), "gone": gone}


async def collect_new(ctx):
    new = []
    for b in BUCKETS:
        new += read_lines(await ctx.store.get_text(ctx.tmp("new", b + ".txt")))
    await ctx.store.put_text(ctx.tmp("new.txt"), "\n".join(new))
    return len(new)


# ---------------------------------------------------------------- 2 details of new ids

async def detail_batch(ctx, k):
    ids = read_lines(await ctx.store.get_text(ctx.tmp("new.txt")))[:MAX_NEW]
    part = ids[k * DETAILS_PER_STEP:(k + 1) * DETAILS_PER_STEP]

    async def one(i):
        return parse_items(await get(ctx, f"{STORE}/detail/x/{i}?hl=en")).get(i)

    res = await gather_limited([lambda i=i: one(i) for i in part])
    fresh = {v["id"]: slim(v) for v in res if v}
    await write_json(ctx, ctx.tmp("fresh", f"{k}.json"), fresh)
    return len(fresh)


# ---------------------------------------------------------------- 3 seed sweep

def sweep_queries(extra=()):
    return list(dict.fromkeys(seeds.queries() + [q for q in extra if q]))


async def search(ctx, q):
    return parse_items(await get(ctx, f"{STORE}/search/{urllib.parse.quote(q)}?hl=en"))


async def sweep_batch(ctx, k, queries):
    part = queries[k * QUERIES_PER_STEP:(k + 1) * QUERIES_PER_STEP]
    res = await gather_limited([lambda q=q: search(ctx, q) for q in part])
    acc = {}
    for a in res:
        for i, v in (a or {}).items():
            acc[i] = slim(v)
    await write_json(ctx, ctx.tmp("items", f"{k}.json"), acc)
    return {"items": len(acc), "errors": sum(1 for a in res if a is None)}


# ---------------------------------------------------------------- 4 term detection

async def find_terms(ctx, n_fresh, n_sweep, watch=(), max_terms=MAX_TERMS):
    fresh, its = {}, {}
    for k in range(n_fresh):
        fresh.update(await read_json(ctx, ctx.tmp("fresh", f"{k}.json"), {}))
    for k in range(n_sweep):
        for i, v in (await read_json(ctx, ctx.tmp("items", f"{k}.json"), {})).items():
            its.setdefault(i, v)
    allit = dict(fresh)
    for i, v in its.items():
        allit.setdefault(i, v)
    now = time.time()
    cand = terms.find(list(allit.values()), now=now, new_days=45, old_days=90, min_items=3)
    # terms concentrated in ids that appeared since the last snapshot (3+ publishers)
    if fresh:
        c = collections.defaultdict(list)
        for x in fresh.values():
            for g in terms.grams(x["name"]):
                c[g].append(x)
        known = {t["term"] for t in cand}
        allg = collections.Counter(g for x in allit.values() if x["id"] not in fresh for g in terms.grams(x["name"]))
        for g, v in c.items():
            if g not in known and len(v) >= 3 and allg[g] <= len(v) and len({(a.get("site") or a["id"]) for a in v}) >= 3:
                cand.append(dict(term=g, n_new=len(v), n_old=allg[g], users=sum(a["users"] or 0 for a in v),
                                 top=max(a["users"] or 0 for a in v), first_days_ago=1, last_days_ago=0,
                                 examples=[a["name"][:60] for a in v[:3]]))
    qs = list(dict.fromkeys([t["term"] for t in cand][:max_terms] + [w for w in watch if w]))
    await write_json(ctx, ctx.tmp("qs.json"), qs)
    return {"terms": len(qs), "items": len(allit), "fresh": len(fresh)}


# ---------------------------------------------------------------- 5 page-1 check

async def check_batch(ctx, k):
    qs = await read_json(ctx, ctx.tmp("qs.json"), [])
    part = qs[k * CHECKS_PER_STEP:(k + 1) * CHECKS_PER_STEP]
    check.NOW = time.time()  # module-level value is frozen at deploy time in Workers
    res = await gather_limited([lambda q=q: search(ctx, q) for q in part])
    out = [check.stat(q, list(a.values())) for q, a in zip(part, res) if a is not None]
    for s in out:  # keep the stored rows small
        s["rows"] = [{k2: r[k2] for k2 in ("name", "users", "age", "rel", "reln", "site")} for r in s["rows"]]
    await write_json(ctx, ctx.tmp("page1", f"{k}.json"), out)
    return {"checked": len(out), "errors": len(part) - len(out)}


# ---------------------------------------------------------------- 6 report, verdicts, clean-up

def newest(s):
    return sorted([r for r in s["rows"] if r["rel"] and r["age"] is not None and r["age"] <= 120],
                  key=lambda r: -r["users"])


def esc(s):
    return str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def render_html(day, meta, rows):
    trs = "".join(
        f"<tr class='{esc(v['verdict'])}'><td>{esc(v['verdict'])}</td><td>{esc(v['score'])}</td>"
        f"<td><a href='https://chromewebstore.google.com/search/{urllib.parse.quote(v['term'])}'>{esc(v['term'])}</a></td>"
        f"<td>{esc(v['reasons'])}</td><td>{esc(v['leader'])}</td></tr>" for v in rows)
    if not trs:
        trs = "<tr><td colspan='5'>Nothing passed today.</td></tr>"
    files = "".join(f"<a href='/runs/{day}/{f}'>{f}</a> " for f in ("summary.md", "judged.csv", "report.csv", "new.txt"))
    return f"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>New-term scan {day}</title><style>
body{{font:15px/1.5 system-ui,sans-serif;max-width:1100px;margin:2rem auto;padding:0 1rem;color:#1d1d1f}}
table{{border-collapse:collapse;width:100%}}td,th{{border-bottom:1px solid #ddd;padding:.4rem .5rem;text-align:left;vertical-align:top}}
tr.GO td:first-child{{color:#0a7c2f;font-weight:600}}tr.WATCH td:first-child{{color:#a15c00;font-weight:600}}
.meta{{color:#555}}a{{color:#0b57d0}}</style></head><body>
<h1>New-term scan {day}</h1>
<p class="meta">New ids since the last snapshot: {meta.get('new', 0)} (details read: {meta.get('fresh', 0)}).
Terms checked: {meta.get('checked', 0)}. GO {meta.get('go', 0)}, WATCH {meta.get('watch', 0)}, SKIP {meta.get('skip', 0)}.</p>
<table><tr><th>verdict</th><th>score</th><th>term</th><th>why</th><th>leader</th></tr>{trs}</table>
<p class="meta">Files: {files}<br>Earlier days: <a href="/runs/">list</a></p></body></html>"""


async def report(ctx, n_check, meta):
    out = []
    for k in range(n_check):
        out += await read_json(ctx, ctx.tmp("page1", f"{k}.json"), [])
    out.sort(key=lambda s: (s["big_rel"] > 0, -s["new_users"]))
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["term", "relevant_on_page1", "max_users_relevant", "n_10k_plus", "new_120d", "new_users_total",
                "new_max_users", "newest_age_days", "top_new_examples"])
    for s in out:
        nw = newest(s)
        w.writerow([s["q"], s["n_rel"], s["max_rel"], s["big_rel"], s["n_new"], s["new_users"], s["new_max"],
                    min([r["age"] for r in nw] or [""]),
                    " | ".join(f"{r['name'][:50]} ({r['users']}, {r['age']}d)" for r in nw[:3])])
    verdicts = judge.judge_all(out)
    jbuf = io.StringIO()
    jw = csv.DictWriter(jbuf, fieldnames=judge.COLS, extrasaction="ignore")
    jw.writeheader()
    jw.writerows(verdicts)
    go = [v for v in verdicts if v["verdict"] == "GO"]
    watch = [v for v in verdicts if v["verdict"] == "WATCH"]
    meta = dict(meta, checked=len(out), go=len(go), watch=len(watch), skip=len(verdicts) - len(go) - len(watch))
    lines = [f"# New-term scan {ctx.day}", "",
             f"New ids since last snapshot: {meta.get('new', 0)} (details read: {meta.get('fresh', 0)}). "
             f"Terms checked: {len(out)}. GO: {len(go)}, WATCH: {len(watch)}, SKIP: {meta['skip']}.", "",
             "| verdict | score | term | why | leader |", "| --- | --- | --- | --- | --- |"]
    cell = lambda x: str(x).replace("|", "/")
    for v in (go + watch)[:30]:
        lines.append(f"| {v['verdict']} | {v['score']} | {cell(v['term'])} | {cell(v['reasons'])} | {cell(v['leader'])} |")
    if not go and not watch:
        lines.append("| - | - | nothing passed today | | |")
    R = f"runs/{ctx.day}/"
    st = ctx.store
    await st.put_text(R + "report.csv", buf.getvalue(), "text/csv; charset=utf-8")
    await st.put_text(R + "judged.csv", jbuf.getvalue(), "text/csv; charset=utf-8")
    await st.put_text(R + "summary.md", "\n".join(lines) + "\n", "text/markdown; charset=utf-8")
    await st.put_text(R + "new.txt", await st.get_text(ctx.tmp("new.txt")) or "")
    await st.put_text(R + "index.html", render_html(ctx.day, meta, (go + watch)[:50]), "text/html; charset=utf-8")
    await write_json(ctx, "latest.json", dict(meta, day=ctx.day, finished=int(time.time())))
    return meta


async def finish(ctx):
    """Mark today's snapshot complete, keep two snapshots and 30 days of runs, drop scratch files."""
    st = ctx.store
    await st.put_text("snap/LATEST", ctx.day)
    days = sorted({k.split("/")[1] for k in await st.list("snap/") if k.count("/") == 2})
    old = [d for d in days if d < ctx.day][:-1]  # keep today and the one before
    for d in old:
        await st.delete(await st.list(f"snap/{d}/"))
    cutoff = time.strftime("%Y-%m-%d", time.gmtime(time.time() - KEEP_RUNS_DAYS * 86400))
    old_runs = [k for k in await st.list("runs/") if k.split("/")[1] < cutoff]
    await st.delete(old_runs)
    await st.delete(await st.list(f"tmp/{ctx.run}/"))
    return {"dropped_snapshots": old, "dropped_run_files": len(old_runs)}


# ---------------------------------------------------------------- the whole run

async def run_all(do, store, fetch_text, day, run, extra=(), watch=(), max_queries=None, max_terms=MAX_TERMS):
    """Run every step in order. `do(name, fn)` runs `fn()` as a named, retried, cached step
    (step.do in Workflows, a plain call locally). Returns the run's summary counts."""
    st = await do("start", lambda: start(store, fetch_text, day, run))
    ctx = Ctx(store, fetch_text, day, run)
    shards, prev = st["shards"], st["prev"]

    total, S = 0, SHARDS_PER_STEP
    for k in range(batches(len(shards), S)):
        total += await do(f"sitemap-{k}", lambda k=k: shard_batch(ctx, k, shards[k * S:(k + 1) * S]))
    if total < MIN_IDS:
        raise RuntimeError(f"incomplete sitemap: {total} ids")
    n_shard_batches = batches(len(shards), S)

    meta = {"ids": 0, "new": 0, "gone": 0, "prev": prev}
    for b in BUCKETS:
        r = await do(f"diff-{b}", lambda b=b: diff_bucket(ctx, b, n_shard_batches, prev))
        for key in ("ids", "new", "gone"):
            meta[key] += r[key]
    n_new = await do("collect-new", lambda: collect_new(ctx))

    n_det = batches(min(n_new, MAX_NEW), DETAILS_PER_STEP)
    meta["fresh"] = 0
    for k in range(n_det):
        meta["fresh"] += await do(f"details-{k}", lambda k=k: detail_batch(ctx, k))

    qs = sweep_queries(extra)
    if max_queries:
        qs = qs[:max_queries]
    n_sw = batches(len(qs), QUERIES_PER_STEP)
    meta["sweep_queries"], meta["sweep_errors"] = len(qs), 0
    for k in range(n_sw):
        r = await do(f"sweep-{k}", lambda k=k: sweep_batch(ctx, k, qs))
        meta["sweep_errors"] += r["errors"]

    t = await do("terms", lambda: find_terms(ctx, n_det, n_sw, watch, max_terms))
    n_chk = batches(t["terms"], CHECKS_PER_STEP)
    meta["check_errors"] = 0
    for k in range(n_chk):
        r = await do(f"check-{k}", lambda k=k: check_batch(ctx, k))
        meta["check_errors"] += r["errors"]

    meta = await do("report", lambda: report(ctx, n_chk, meta))
    await do("finish", lambda: finish(ctx))
    return meta
