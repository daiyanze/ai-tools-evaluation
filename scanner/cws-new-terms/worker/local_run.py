"""Run the Worker's pipeline under plain CPython, with a directory instead of R2.

Usage: python3 worker/local_run.py [DATA_DIR] [--max-queries N] [--day YYYY-MM-DD]
It runs the same steps, in the same order, as the Cloudflare Workflow. Useful to test a change
before deploying. Run ./build.sh first so worker/src has the shared modules."""
import argparse, asyncio, os, sys, time, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "src"))
import pipeline  # noqa: E402

UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36"


class DirStore:
    def __init__(self, root):
        self.root = root

    def _p(self, key):
        return os.path.join(self.root, *key.split("/"))

    async def get_text(self, key):
        try:
            with open(self._p(key), encoding="utf8") as f:
                return f.read()
        except FileNotFoundError:
            return None

    async def put_text(self, key, text, ctype=None):
        p = self._p(key)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf8") as f:
            f.write(text)

    async def list(self, prefix):
        out = []
        for d, _, fs in os.walk(self.root):
            for f in fs:
                k = os.path.relpath(os.path.join(d, f), self.root).replace(os.sep, "/")
                if k.startswith(prefix):
                    out.append(k)
        return sorted(out)

    async def delete(self, keys):
        for k in keys:
            try:
                os.remove(self._p(k))
            except FileNotFoundError:
                pass


def _get(url):
    import gzip
    r = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "en-US", "Accept-Encoding": "gzip"})
    with urllib.request.urlopen(r, timeout=40) as f:
        b = f.read()
        if f.headers.get("Content-Encoding") == "gzip":
            b = gzip.decompress(b)
    return b.decode("utf8", "ignore")


async def fetch_text(url):
    return await asyncio.to_thread(_get, url)


def lines(name):
    p = os.path.join(HERE, "src", name)
    if not os.path.exists(p):
        return []
    return [l.strip() for l in open(p, encoding="utf8") if l.strip() and not l.startswith("#")]


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("data", nargs="?", default=os.path.join(HERE, "..", "data", "worker-local"))
    ap.add_argument("--max-queries", type=int, default=None)
    ap.add_argument("--day", default=pipeline.today())
    a = ap.parse_args()
    t0 = time.time()

    async def do(name, fn):
        t = time.time()
        r = await fn()
        print(f"{name:14} {time.time() - t:6.1f}s  {r if not isinstance(r, dict) or len(str(r)) < 200 else '...'}", flush=True)
        return r

    meta = await pipeline.run_all(do, DirStore(a.data), fetch_text, a.day, "local-" + a.day,
                                  extra=lines("extra_terms.txt"), watch=lines("watch_terms.txt"),
                                  max_queries=a.max_queries)
    print("done in", int(time.time() - t0), "s:", meta)
    # the two pages the Worker renders on request, for a local look
    import json, viz
    st = DirStore(a.data)
    days = json.loads(await st.get_text("index/days.json") or "{}")
    terms = json.loads(await st.get_text("index/terms.json") or "{}")
    await st.put_text("preview/overview.html", viz.overview_page(days))
    await st.put_text("preview/trends.html", viz.trends_page(terms, days))
    print("preview pages in", os.path.join(a.data, "preview"))


if __name__ == "__main__":
    asyncio.run(main())
