"""Fetch the store sitemap, save an id->slug snapshot, and write the ids that are new since the previous snapshot.
Usage: python3 snapshot.py [DATA_DIR]   (writes DATA_DIR/snapshots/YYYY-MM-DD.tsv.gz and DATA_DIR/new/YYYY-MM-DD.tsv)
Only the newest KEEP_SNAPSHOTS snapshots are kept (default 2), so a daily run stays small."""
import sys, os, re, gzip, time, glob, urllib.parse, concurrent.futures as cf

H = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, H)
from cws import get

DATA = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("SCAN_DATA_DIR", os.path.join(H, "data"))
KEEP = int(os.environ.get("KEEP_SNAPSHOTS", "2"))


def shard(u):
    for t in range(4):
        try:
            return re.findall(r'<loc>https://chromewebstore\.google\.com/detail/([^/<]*)/([a-p]{32})</loc>', get(u))
        except Exception:
            time.sleep(3 + 5 * t)
    return None


def main():
    idx = get("https://chromewebstore.google.com/sitemap")
    locs = [l.replace("&amp;", "&") for l in re.findall(r"<loc>([^<]+)</loc>", idx)]
    cur = {}
    failed = 0
    with cf.ThreadPoolExecutor(4) as ex:
        for r in ex.map(shard, locs):
            if r is None:
                failed += 1
                continue
            for slug, i in r:
                cur[i] = urllib.parse.unquote(slug)
    if failed or len(cur) < 300000:
        print("incomplete sitemap: shards failed", failed, "ids", len(cur))
        sys.exit(1)
    os.makedirs(DATA + "/snapshots", exist_ok=True)
    os.makedirs(DATA + "/new", exist_ok=True)
    day = time.strftime("%Y-%m-%d", time.gmtime())
    prev = [p for p in sorted(glob.glob(DATA + "/snapshots/*.tsv.gz")) if day not in p]
    old = {}
    if prev:  # compare with the most recent earlier snapshot only
        with gzip.open(prev[-1], "rt", encoding="utf8") as f:
            for l in f:
                a = l.rstrip("\n").split("\t")
                if len(a) == 2:
                    old[a[0]] = a[1]
    with gzip.open(f"{DATA}/snapshots/{day}.tsv.gz", "wt", encoding="utf8") as f:
        for i, s in cur.items():
            f.write(i + "\t" + s + "\n")
    new = {i: s for i, s in cur.items() if i not in old} if old else {}
    with open(f"{DATA}/new/{day}.tsv", "w", encoding="utf8") as f:
        for i, s in new.items():
            f.write(i + "\t" + s + "\n")
    for p in sorted(glob.glob(DATA + "/snapshots/*.tsv.gz"))[:-KEEP]:
        os.remove(p)
    print("ids", len(cur), "previous", len(old), "new", len(new), "gone", sum(1 for i in old if i not in cur))


if __name__ == "__main__":
    main()
