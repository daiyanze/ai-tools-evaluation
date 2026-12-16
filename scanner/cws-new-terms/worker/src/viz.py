"""Result page with charts, as one self-contained HTML string (inline SVG, a few lines of JS for tooltips).

Charts:
1. Stat tiles: new extensions, terms checked, GO, WATCH.
2. New extensions per day (last 30 runs): bars.
3. Categories of today's new extensions: horizontal bars.
4. One small chart per GO/WATCH term: its relevant page-1 entrants launched in the last 120 days,
   x = days since launch, y = users (log scale). The leader is marked, so the wave's shape
   (who came first, whether followers grow) is visible at a glance.
Every number in a chart is also in a table below it, so nothing depends on hovering.
"""
import json, math, urllib.parse


def esc(s):
    return (str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
            .replace('"', "&quot;").replace("'", "&#39;"))


CSS = """
.viz-root{color-scheme:light;--surface-1:#ffffff;--surface-2:#f6f6f6;--text-primary:#191919;--text-secondary:#666666;
 --grid:#e6e6e6;--axis:#bdbdbd;--series-1:#257de0;--series-2:#f47230;--go:#0a7c2f;--watch:#a15c00;--link:#0b57d0}
@media (prefers-color-scheme:dark){:root:where(:not([data-theme="light"])) .viz-root{color-scheme:dark;--surface-1:#191919;
 --surface-2:#232323;--text-primary:#efefef;--text-secondary:#9c9c9c;--grid:#2e2e2e;--axis:#555555;--series-1:#338ced;
 --series-2:#e76624;--go:#3fbf63;--watch:#e0a030;--link:#8ab4f8}}
body{margin:0;background:var(--surface-1)}
.viz-root{font:15px/1.5 system-ui,sans-serif;max-width:1100px;margin:0 auto;padding:1.5rem 1rem 3rem;color:var(--text-primary);background:var(--surface-1)}
h1{font-size:1.6rem;margin:0 0 .2rem}h2{font-size:1.1rem;margin:2rem 0 .2rem}
.sub{color:var(--text-secondary);margin:0 0 1rem}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.75rem}
.tile{background:var(--surface-2);border-radius:10px;padding:.8rem 1rem}
.tile .v{font-size:1.9rem;font-weight:650;line-height:1.1}.tile .l{color:var(--text-secondary);font-size:.85rem}
.tile.go .v{color:var(--go)}.tile.watch .v{color:var(--watch)}
.card{background:var(--surface-2);border-radius:10px;padding:.8rem 1rem;margin-top:.5rem}
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:.75rem}
svg{display:block;width:100%;height:auto;overflow:visible}
svg text{fill:var(--text-secondary);font-size:11px}
.gl{stroke:var(--grid);stroke-width:1}.ax{stroke:var(--axis);stroke-width:1}
.bar{fill:var(--series-1)}.dot{fill:var(--series-1);stroke:var(--surface-2);stroke-width:2}
.dot.lead{fill:var(--series-2)}.hit{fill:transparent;cursor:default}
.hit:hover+.bar,.hit:focus+.bar{opacity:.75}
.lbl{fill:var(--text-primary)!important;font-size:12px!important}
.legend{display:flex;gap:1rem;color:var(--text-secondary);font-size:.85rem;margin:.2rem 0 .4rem}
.legend i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:.35rem;vertical-align:-1px}
.term h3{margin:0;font-size:1rem}.term .why{color:var(--text-secondary);font-size:.85rem;margin:.1rem 0 .3rem}
.badge{font-weight:650;margin-right:.4rem}.badge.GO{color:var(--go)}.badge.WATCH{color:var(--watch)}
table{border-collapse:collapse;width:100%;font-size:.9rem}td,th{border-bottom:1px solid var(--grid);padding:.35rem .5rem;text-align:left;vertical-align:top}
td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}
tr.GO td:first-child{color:var(--go);font-weight:600}tr.WATCH td:first-child{color:var(--watch);font-weight:600}
details{margin-top:.4rem}summary{cursor:pointer;color:var(--text-secondary);font-size:.85rem}
a{color:var(--link)}.meta{color:var(--text-secondary);font-size:.9rem}
#tip{position:fixed;pointer-events:none;background:var(--text-primary);color:var(--surface-1);padding:.35rem .55rem;border-radius:6px;
 font-size:.8rem;line-height:1.35;display:none;max-width:280px;z-index:9}
#tip b{display:block;font-size:.95rem}
"""

JS = """
const tip=document.getElementById('tip');
function show(e){const t=e.currentTarget;tip.textContent='';const b=document.createElement('b');b.textContent=t.dataset.v;
 const s=document.createElement('span');s.textContent=t.dataset.l;tip.append(b,s);tip.style.display='block';
 const r=t.getBoundingClientRect();const x=(e.clientX??(r.left+r.width/2)),y=(e.clientY??r.top);
 tip.style.left=Math.min(x+12,innerWidth-tip.offsetWidth-8)+'px';tip.style.top=Math.max(y-tip.offsetHeight-10,8)+'px'}
function hide(){tip.style.display='none'}
document.querySelectorAll('[data-v]').forEach(el=>{el.setAttribute('tabindex','0');
 el.addEventListener('pointermove',show);el.addEventListener('focus',show);el.addEventListener('pointerleave',hide);el.addEventListener('blur',hide)});
"""


def fmt(n):
    n = int(n or 0)
    return f"{n / 1000:.1f}k".replace(".0k", "k") if n >= 10000 else f"{n:,}"


def nice_max(v):
    if v <= 0:
        return 1
    p = 10 ** math.floor(math.log10(v))
    for m in (1, 2, 2.5, 5, 10):
        if v <= m * p:
            return m * p
    return 10 * p


def bars_by_day(history):
    """history: list of (day, new_count), oldest first."""
    W, H, L, B, T = 460, 190, 44, 26, 10
    if not history:
        return "<p class='meta'>No runs yet.</p>"
    step = nice_max(max(v for _, v in history) / 4)
    top = step * max(1, math.ceil(max(v for _, v in history) / step))
    n = len(history)
    slot = (W - L) / max(n, 1)
    bw = max(min(slot - 2, 28), 2)
    y = lambda v: T + (H - T - B) * (1 - v / top)
    out = [f"<svg viewBox='0 0 {W} {H}' role='img' aria-label='New extensions per day'>"]
    for i in range(int(round(top / step)) + 1):
        v = step * i
        out.append(f"<line class='gl' x1='{L}' x2='{W}' y1='{y(v):.1f}' y2='{y(v):.1f}'/>"
                   f"<text x='{L - 6}' y='{y(v) + 4:.1f}' text-anchor='end'>{fmt(v)}</text>")
    for i, (d, v) in enumerate(history):
        x = L + i * slot + (slot - bw) / 2
        h = max(H - B - y(v), 0)
        r = min(4, bw / 2, h)
        yy = H - B - h
        # bar with rounded top only: path
        path = (f"M{x:.1f},{H - B} V{yy + r:.1f} Q{x:.1f},{yy:.1f} {x + r:.1f},{yy:.1f} H{x + bw - r:.1f} "
                f"Q{x + bw:.1f},{yy:.1f} {x + bw:.1f},{yy + r:.1f} V{H - B} Z") if h > 0 else ""
        out.append(f"<rect class='hit' x='{L + i * slot:.1f}' y='{T}' width='{slot:.1f}' height='{H - T - B}' "
                   f"data-v='{fmt(v)} new' data-l='{esc(d)}'/>")
        if path:
            out.append(f"<path class='bar' d='{path}'/>")
        if n <= 10 or i in (0, n - 1) or i % max(n // 6, 1) == 0:
            out.append(f"<text x='{x + bw / 2:.1f}' y='{H - 8}' text-anchor='middle'>{esc(d[5:])}</text>")
    out.append(f"<line class='ax' x1='{L}' x2='{W}' y1='{H - B}' y2='{H - B}'/></svg>")
    return "".join(out)


def hbars(pairs, total):
    """pairs: list of (label, count), biggest first."""
    if not pairs:
        return "<p class='meta'>No new extensions with details today.</p>"
    W, L, R, rowh = 460, 110, 44, 22
    H = rowh * len(pairs) + 6
    top = max(c for _, c in pairs)
    out = [f"<svg viewBox='0 0 {W} {H}' role='img' aria-label='Categories of new extensions'>"]
    for i, (lab, c) in enumerate(pairs):
        y0 = 3 + i * rowh
        w = (W - L - R) * c / top
        r = min(4, w / 2)
        bh = rowh - 6
        path = (f"M{L},{y0} H{L + w - r:.1f} Q{L + w:.1f},{y0} {L + w:.1f},{y0 + r:.1f} V{y0 + bh - r:.1f} "
                f"Q{L + w:.1f},{y0 + bh} {L + w - r:.1f},{y0 + bh} H{L} Z") if w > 0 else ""
        pct = 100 * c / total if total else 0
        out.append(f"<text x='{L - 8}' y='{y0 + bh - 4}' text-anchor='end'>{esc(lab)}</text>")
        out.append(f"<rect class='hit' x='0' y='{y0 - 2}' width='{W}' height='{rowh}' data-v='{c:,} ({pct:.0f}%)' data-l='{esc(lab)}'/>")
        if path:
            out.append(f"<path class='bar' d='{path}'/>")
        out.append(f"<text class='lbl' x='{L + w + 6:.1f}' y='{y0 + bh - 4}'>{c:,}</text>")
    out.append("</svg>")
    return "".join(out)


def wave(rows, max_age=120):
    """rows: relevant entrants (name, users, age), biggest first. Log-scale users vs days since launch."""
    W, H, L, B, T, R = 340, 170, 40, 24, 8, 10
    ymax = max([r["users"] for r in rows] + [10])
    lmax = math.ceil(math.log10(ymax + 1))
    xmax = max(7, min(max_age, max(r["age"] for r in rows) + 2)) if rows else 7
    x = lambda a: L + (W - L - R) * (xmax - a) / xmax  # newest on the right
    y = lambda u: T + (H - T - B) * (1 - math.log10(u + 1) / lmax)
    out = [f"<svg viewBox='0 0 {W} {H}' role='img' aria-label='Entrants by age and users'>"]
    for p in range(lmax + 1):
        v = 10 ** p - 1 if p else 0
        out.append(f"<line class='gl' x1='{L}' x2='{W - R}' y1='{y(v):.1f}' y2='{y(v):.1f}'/>"
                   f"<text x='{L - 6}' y='{y(v) + 4:.1f}' text-anchor='end'>{fmt(10 ** p if p else 0)}</text>")
    step = 1 if xmax <= 10 else (7 if xmax <= 60 else 30)
    for a in range(0, int(xmax) + 1, step):
        out.append(f"<text x='{x(a):.1f}' y='{H - 6}' text-anchor='middle'>{a}d</text>")
    out.append(f"<line class='ax' x1='{L}' x2='{W - R}' y1='{H - B}' y2='{H - B}'/>")
    for i, r in reversed(list(enumerate(rows))):
        cx, cy = x(r["age"]), y(r["users"])
        cls = "dot lead" if i == 0 else "dot"
        out.append(f"<circle class='hit' cx='{cx:.1f}' cy='{cy:.1f}' r='12' data-v='{r['users']:,} users, {r['age']}d old' "
                   f"data-l='{esc(r['name'][:70])}'/><circle class='{cls}' cx='{cx:.1f}' cy='{cy:.1f}' r='5' pointer-events='none'/>")
    if rows:
        r = rows[0]
        anchor = "end" if x(r["age"]) > W * 0.6 else "start"
        dx = -9 if anchor == "end" else 9
        out.append(f"<text class='lbl' x='{x(r['age']) + dx:.1f}' y='{y(r['users']) - 8:.1f}' text-anchor='{anchor}'>"
                   f"{esc(r['name'][:28])}</text>")
    out.append("</svg>")
    return "".join(out)


def entrants(s, max_age=120):
    return sorted([r for r in s["rows"] if r["rel"] and r["age"] is not None and r["age"] <= max_age],
                  key=lambda r: -r["users"])


def page(day, meta, verdicts, stats_by_term, history, cats):
    go = [v for v in verdicts if v["verdict"] == "GO"]
    watch = [v for v in verdicts if v["verdict"] == "WATCH"]
    shown = (go + watch)[:24]
    tiles = "".join(f"<div class='tile {c}'><div class='v'>{esc(v)}</div><div class='l'>{esc(l)}</div></div>" for c, v, l in (
        ("", fmt(meta.get("new", 0)), "new extensions since the last snapshot"),
        ("", fmt(meta.get("checked", 0)), "search terms checked"),
        ("go", len(go), "GO: build now"),
        ("watch", len(watch), "WATCH: look by hand")))

    terms_html = []
    for v in shown:
        s = stats_by_term.get(v["term"])
        rows = entrants(s) if s else []
        tbl = "".join(f"<tr><td>{esc(r['name'][:60])}</td><td class='n'>{r['users']:,}</td><td class='n'>{r['age']}</td></tr>"
                      for r in rows[:12])
        q = urllib.parse.quote(v["term"])
        terms_html.append(
            f"<div class='card term'><h3><span class='badge {esc(v['verdict'])}'>{esc(v['verdict'])}</span>"
            f"<a href='https://chromewebstore.google.com/search/{q}'>{esc(v['term'])}</a> "
            f"<span class='meta'>score {esc(v['score'])}</span></h3><p class='why'>{esc(v['reasons'])}</p>"
            f"{wave(rows) if rows else '<p class=meta>No entrants.</p>'}"
            f"<details><summary>Entrants table</summary><table><tr><th>extension</th><th class='n'>users</th>"
            f"<th class='n'>days</th></tr>{tbl}</table></details></div>")
    if not terms_html:
        terms_html.append("<p class='meta'>Nothing passed today.</p>")

    vt = "".join(f"<tr class='{esc(v['verdict'])}'><td>{esc(v['verdict'])}</td><td class='n'>{esc(v['score'])}</td>"
                 f"<td>{esc(v['term'])}</td><td>{esc(v['reasons'])}</td><td>{esc(v['leader'])}</td></tr>" for v in shown)
    ht = "".join(f"<tr><td>{esc(d)}</td><td class='n'>{c:,}</td></tr>" for d, c in reversed(history))
    ct = "".join(f"<tr><td>{esc(l)}</td><td class='n'>{c:,}</td></tr>" for l, c in cats)
    files = " ".join(f"<a href='/runs/{day}/{f}'>{f}</a>" for f in ("summary.md", "judged.csv", "report.csv", "new.txt"))
    return f"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>New-term scan {esc(day)}</title><style>{CSS}</style></head><body><div class="viz-root">
<h1>New-term scan {esc(day)}</h1>
<p class="sub">Chrome Web Store, compared with the snapshot of {esc(meta.get('prev') or 'n/a')}. Details read for {fmt(meta.get('fresh', 0))} new extensions.</p>
<div class="tiles">{tiles}</div>

<h2>GO and WATCH terms</h2>
<p class="sub">Each dot is a relevant extension on page 1 of the store search, launched in the last 120 days. Right = newer, up = more users (log scale).</p>
<div class="legend"><span><i style="background:var(--series-2)"></i>leader</span><span><i style="background:var(--series-1)"></i>other entrants</span></div>
<div class="grid2">{''.join(terms_html)}</div>

<div class="grid2">
<div><h2>New extensions per day</h2><div class="card">{bars_by_day(history)}
<details><summary>Table</summary><table><tr><th>day</th><th class='n'>new</th></tr>{ht}</table></details></div></div>
<div><h2>Today's new extensions by category</h2><div class="card">{hbars(cats, sum(c for _, c in cats))}
<details><summary>Table</summary><table><tr><th>category</th><th class='n'>new</th></tr>{ct}</table></details></div></div>
</div>

<h2>Verdicts</h2>
<div class="card"><table><tr><th>verdict</th><th class='n'>score</th><th>term</th><th>why</th><th>leader (users, days)</th></tr>
{vt or "<tr><td colspan=5>Nothing passed today.</td></tr>"}</table></div>
<p class="meta">Files: {files} · Earlier days: <a href="/runs/">list</a></p>
</div><div id="tip" role="tooltip"></div><script>{JS}</script></body></html>"""
