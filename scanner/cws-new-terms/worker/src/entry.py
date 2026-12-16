"""Cloudflare Python Worker: runs the daily new-term scan as a Workflow and serves the results.

- Cron (22:30 UTC = 07:30 JST) starts one Workflow instance per day, id "scan-YYYY-MM-DD".
- The Workflow runs pipeline.run_all, one step per batch, with data in the R2 bucket SCANS.
- GET  /                       overview: pick a day, daily counts (password protected, HTTP Basic, any user name)
- GET  /trends                 keyword trends: status, sparkline, filters, compare up to 3 terms
- GET  /runs/                  list of days with results
- GET  /runs/<day>/<file>      a result file (index.html, summary.md, judged.csv, report.csv, new.txt)
- POST /run                    start a scan now (?max_queries=N for a quick test)
- GET  /status?id=<instance>   status of a Workflow instance
"""
import base64, hmac, json, time
from pathlib import Path
from urllib.parse import urlparse, parse_qs

from workers import Response, WorkerEntrypoint, WorkflowEntrypoint, fetch

import pipeline
import viz

HERE = Path(__file__).parent
HEADERS = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36",
           "Accept-Language": "en-US"}
STEP = {"retries": {"limit": 3, "delay": "30 seconds", "backoff": "exponential"}, "timeout": "15 minutes"}


def lines(name):
    p = HERE / name
    if not p.exists():
        return []
    return [l.strip() for l in p.read_text(encoding="utf8").splitlines() if l.strip() and not l.startswith("#")]


async def fetch_text(url):
    r = await fetch(url, headers=HEADERS)
    if r.status != 200:
        raise OSError(f"HTTP {r.status} for {url}")
    return await r.text()


def field(o, name):
    try:
        return o[name]
    except Exception:
        return getattr(o, name, None)


class R2Store:
    def __init__(self, bucket):
        self.b = bucket

    async def get_text(self, key):
        o = await self.b.get(key)
        if o is None:
            return None
        return await o.text()

    async def put_text(self, key, text, ctype="text/plain; charset=utf-8"):
        await self.b.put(key, text, httpMetadata={"contentType": ctype})

    async def list(self, prefix):
        keys, cursor = [], None
        while True:
            opts = {"prefix": prefix, "limit": 1000}
            if cursor:
                opts["cursor"] = cursor
            res = await self.b.list(**opts)
            keys += [field(o, "key") for o in (field(res, "objects") or [])]
            if not field(res, "truncated"):
                return keys
            cursor = field(res, "cursor")

    async def delete(self, keys):
        keys = list(keys)
        for i in range(0, len(keys), 1000):
            await self.b.delete(keys[i:i + 1000])


class ScanWorkflow(WorkflowEntrypoint):
    async def run(self, event, step):
        payload = field(event, "payload") or {}
        day = field(payload, "day") or pipeline.today()
        run_id = field(event, "instanceId") or ("scan-" + day)
        store = R2Store(self.env.SCANS)

        async def do(name, fn):
            @step.do(name, config=STEP)
            async def _step():
                return await fn()

            return await _step()

        return await pipeline.run_all(do, store, fetch_text, day, run_id,
                                      extra=lines("extra_terms.txt"), watch=lines("watch_terms.txt"),
                                      max_queries=field(payload, "max_queries"))


class Default(WorkerEntrypoint):
    async def scheduled(self, controller, env=None, ctx=None):
        day = pipeline.today()
        try:
            await self.env.SCAN.create(id="scan-" + day, params={"day": day})
        except Exception as e:  # already started today
            print("scan not started:", e)

    def authorized(self, request):
        pw = getattr(self.env, "VIEW_PASSWORD", None)
        if not pw:
            return False
        h = request.headers.get("Authorization") or ""
        if not h.startswith("Basic "):
            return False
        try:
            given = base64.b64decode(h[6:]).decode("utf8").split(":", 1)[-1]
        except Exception:
            return False
        return hmac.compare_digest(given.encode(), str(pw).encode())

    async def fetch(self, request):
        if not self.authorized(request):
            return Response("Password required", status=401,
                            headers={"WWW-Authenticate": 'Basic realm="cws-new-terms"'})
        url = urlparse(request.url)
        path, q = url.path, parse_qs(url.query)
        store = R2Store(self.env.SCANS)

        if path == "/run" and request.method == "POST":
            day = pipeline.today()
            params = {"day": day}
            if "max_queries" in q:
                params["max_queries"] = int(q["max_queries"][0])
            iid = f"manual-{day}-{int(time.time())}"
            await self.env.SCAN.create(id=iid, params=params)
            return Response.json({"id": iid, "status": f"/status?id={iid}"})

        if path == "/status":
            inst = await self.env.SCAN.get(q.get("id", [""])[0])
            return Response(json.dumps(await inst.status(), default=str), headers={"Content-Type": "application/json"})

        html = {"Content-Type": "text/html; charset=utf-8"}
        if path in ("/", "/index.html"):
            days = json.loads(await store.get_text("index/days.json") or "{}")
            return Response(viz.overview_page(days), headers=html)

        if path == "/trends":
            days = json.loads(await store.get_text("index/days.json") or "{}")
            terms = json.loads(await store.get_text("index/terms.json") or "{}")
            return Response(viz.trends_page(terms, days), headers=html)

        if path == "/runs/":
            days = sorted({k.split("/")[1] for k in await store.list("runs/")}, reverse=True)
            body = "".join(f"<li><a href='/runs/{d}/index.html'>{d}</a></li>" for d in days)
            return Response(f"<!DOCTYPE html><meta charset=utf-8><title>Runs</title><ul>{body}</ul>",
                            headers={"Content-Type": "text/html; charset=utf-8"})

        if path.startswith("/runs/"):
            key = path[1:]
            text = await store.get_text(key)
            if text is None:
                return Response("Not found", status=404)
            ctype = {"html": "text/html", "csv": "text/csv", "md": "text/markdown"}.get(key.rsplit(".", 1)[-1], "text/plain")
            return Response(text, headers={"Content-Type": ctype + "; charset=utf-8"})

        return Response("Not found", status=404)
