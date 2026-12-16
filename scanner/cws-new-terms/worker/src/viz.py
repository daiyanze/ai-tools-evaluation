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


def bars_by_day(history, W=460, H=190):
    """history: list of (day, new_count), oldest first."""
    L, B, T = 44, 26, 10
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
            f"<span class='meta'>score {esc(v['score'])} · <a href='/trends?t={q}'>trend</a></span></h3><p class='why'>{esc(v['reasons'])}</p>"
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


# ---------------------------------------------------------------- overview and trends

NAV = "<nav class='nav'><a href='/'>Overview</a><a href='/trends'>Keyword trends</a><a href='/runs/'>All files</a></nav>"
CSS_MORE = """
.nav{display:flex;gap:1rem;margin-bottom:1rem;font-size:.9rem}.nav a{text-decoration:none}
.controls{display:flex;flex-wrap:wrap;gap:.6rem;align-items:center;margin:.6rem 0}
.controls label{color:var(--text-secondary);font-size:.85rem}
select,input[type=search],input[type=date]{font:inherit;font-size:.9rem;padding:.3rem .5rem;border:1px solid var(--axis);border-radius:6px;
 background:var(--surface-1);color:var(--text-primary)}
.st{font-size:.8rem;padding:.05rem .45rem;border-radius:99px;background:var(--surface-1);border:1px solid var(--grid);white-space:nowrap}
.st.rising,.st.new{font-weight:650}
tr.sel td{background:var(--surface-1)}
.chip{display:inline-flex;align-items:center;gap:.35rem;margin-right:.8rem;font-size:.9rem}
.chip i{display:inline-block;width:14px;height:2px}
.spark path{fill:none;stroke:var(--series-1);stroke-width:1.5}
.ln{fill:none;stroke-width:2}.s1{stroke:var(--series-1)}.s2{stroke:var(--series-2)}.s3{stroke:var(--series-3)}
.pt1{fill:var(--series-1)}.pt2{fill:var(--series-2)}.pt3{fill:var(--series-3)}
.xh{stroke:var(--axis);stroke-width:1}
th.sort{cursor:pointer}
"""


def shell(title, body, script=""):
    css = CSS.replace("--series-2:#f47230;", "--series-2:#f47230;--series-3:#00b894;").replace(
        "--series-2:#e76624;", "--series-2:#e76624;--series-3:#00a888;") + CSS_MORE
    return (f"<!DOCTYPE html><html lang='en'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>"
            f"<title>{esc(title)}</title><style>{css}</style></head><body><div class='viz-root'>{NAV}{body}</div>"
            f"<div id='tip' role='tooltip'></div><script>{JS}{script}</script></body></html>")


def js_json(obj):
    return json.dumps(obj, ensure_ascii=False).replace("</", "<\\/")


def overview_page(days):
    """days: {day: meta}. A day picker, the daily bars and one row per day."""
    ds = sorted(days)
    if not ds:
        return shell("New-term scan", "<h1>New-term scan</h1><p class='meta'>No finished scan yet.</p>")
    latest = ds[-1]
    opts = "".join(f"<option value='{esc(d)}'>{esc(d)}</option>" for d in reversed(ds))
    def top_link(t):
        return f"<a href='/trends?t={urllib.parse.quote(t)}'>{esc(t)}</a>" if t else ""

    rows = "".join(
        f"<tr><td><a href='/runs/{esc(d)}/index.html'>{esc(d)}</a></td><td class='n'>{fmt(m.get('new'))}</td>"
        f"<td class='n'>{fmt(m.get('gone'))}</td><td class='n'>{fmt(m.get('checked'))}</td>"
        f"<td class='n'>{m.get('go') or 0}</td><td class='n'>{m.get('watch') or 0}</td><td>{top_link(m.get('top'))}</td></tr>"
        for d, m in ((d, days[d]) for d in reversed(ds)))
    m = days[latest]
    tiles = "".join(f"<div class='tile {c}'><div class='v'>{esc(v)}</div><div class='l'>{esc(l)}</div></div>" for c, v, l in (
        ("", fmt(m.get("new")), f"new extensions on {latest}"),
        ("", len(ds), "days scanned"),
        ("go", sum(int(days[d].get("go") or 0) for d in ds), "GO terms, all days"),
        ("watch", sum(int(days[d].get("watch") or 0) for d in ds), "WATCH terms, all days")))
    body = f"""<h1>New-term scan</h1>
<p class="sub">Daily scan of the Chrome Web Store. Latest run: <a href="/runs/{esc(latest)}/index.html">{esc(latest)}</a>.</p>
<div class="tiles">{tiles}</div>
<div class="controls"><label for="day">Open a day</label><select id="day">{opts}</select>
<label for="from">or show days from</label><input type="date" id="from" min="{esc(ds[0])}" max="{esc(latest)}" value="{esc(ds[0])}">
<label for="to">to</label><input type="date" id="to" min="{esc(ds[0])}" max="{esc(latest)}" value="{esc(latest)}"></div>
<h2>New extensions per day</h2><div class="card">{bars_by_day([(d, int(days[d].get('new') or 0)) for d in ds][-30:], W=1000, H=220)}</div>
<h2>Every day</h2>
<div class="card"><table id="days"><tr><th>day</th><th class='n'>new</th><th class='n'>delisted</th><th class='n'>terms checked</th>
<th class='n'>GO</th><th class='n'>WATCH</th><th>top term</th></tr>{rows}</table></div>"""
    script = """
document.getElementById('day').addEventListener('change',e=>{location.href='/runs/'+e.target.value+'/index.html'});
function rng(){const f=document.getElementById('from').value,t=document.getElementById('to').value;
 document.querySelectorAll('#days tr').forEach((tr,i)=>{if(!i)return;const d=tr.cells[0].textContent;tr.hidden=(f&&d<f)||(t&&d>t)})}
document.getElementById('from').addEventListener('change',rng);document.getElementById('to').addEventListener('change',rng);
"""
    return shell("New-term scan", body, script)


TRENDS_JS = r"""
const D=JSON.parse(document.getElementById('data').textContent);
const days=D.days, L=days[days.length-1], M={n:0,u:1,lu:2};
const NAMES={u:'Users of new entrants (total)',n:'New entrants on page 1',lu:'Leader users'};
const terms=Object.entries(D.terms).map(([t,ds])=>{
 const ks=Object.keys(ds).sort(), last=ds[ks[ks.length-1]], first=ks[0];
 const back=ds[ks[Math.max(0,ks.length-4)]];
 const du=last[1]-back[1];
 const age=days.indexOf(L)-days.indexOf(first);
 let st='flat';
 if(ks[ks.length-1]<L) st='gone'; else if(last[3]>0) st='taken';
 else if(age<=2) st='new'; else if(du>=Math.max(20,back[1]*0.2)) st='rising';
 return {t,ds,ks,last,first,du,st,v:last[4]}});
const STN={new:'new',rising:'rising',flat:'flat',taken:'taken',gone:'not seen today'};
let sel=new URLSearchParams(location.search).getAll('t').filter(t=>D.terms[t]).slice(0,3);
let sortKey='du', sortDir=-1;
const $=id=>document.getElementById(id);
function el(tag,attrs,txt){const e=document.createElement(tag);for(const k in attrs||{})e.setAttribute(k,attrs[k]);if(txt!=null)e.textContent=txt;return e}
function NS(tag,attrs){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const k in attrs||{})e.setAttribute(k,attrs[k]);return e}
function fmt(n){n=Math.round(n||0);return n>=10000?(n/1000).toFixed(1).replace('.0','')+'k':n.toLocaleString('en-US')}
function spark(x){const W=90,H=22,vals=days.filter(d=>x.ds[d]).map(d=>x.ds[d][1]);const s=NS('svg',{viewBox:`0 0 ${W} ${H}`,class:'spark',width:W,height:H});
 if(vals.length<2){s.append(NS('circle',{cx:W-3,cy:H/2,r:2,fill:'var(--series-1)'}));return s}
 const mx=Math.max(...vals,1),mn=Math.min(...vals);const p=vals.map((v,i)=>`${i?'L':'M'}${(3+i*(W-6)/(vals.length-1)).toFixed(1)},${(H-3-(H-6)*(v-mn)/Math.max(mx-mn,1)).toFixed(1)}`).join('');
 s.append(NS('path',{d:p}));return s}
function table(){
 const q=$('q').value.trim().toLowerCase(), f=$('st').value, vf=$('vf').value;
 let rows=terms.filter(x=>(!q||x.t.includes(q))&&(!f||x.st===f)&&(!vf||x.v===vf));
 const key={du:x=>x.du,u:x=>x.last[1],n:x=>x.last[0],first:x=>x.first,t:x=>x.t}[sortKey];
 rows.sort((a,b)=>{const A=key(a),B=key(b);return (A<B?-1:A>B?1:0)*sortDir});
 const tb=$('tb');tb.textContent='';
 $('count').textContent=rows.length+' of '+terms.length+' terms';
 for(const x of rows.slice(0,300)){
  const tr=el('tr',{class:sel.includes(x.t)?'sel':''});
  const cb=el('input',{type:'checkbox','aria-label':'compare '+x.t});cb.checked=sel.includes(x.t);
  cb.addEventListener('change',()=>{if(cb.checked){sel.push(x.t);if(sel.length>3)sel.shift()}else sel=sel.filter(t=>t!==x.t);update()});
  const c0=el('td');c0.append(cb);
  const c1=el('td');const a=el('a',{href:'https://chromewebstore.google.com/search/'+encodeURIComponent(x.t)},x.t);c1.append(a);
  const c2=el('td');c2.append(el('span',{class:'st '+x.st},STN[x.st]));
  const c3=el('td');c3.append(spark(x));
  tr.append(c0,c1,c2,c3,el('td',{class:'n'},fmt(x.last[1])),el('td',{class:'n'},(x.du>0?'+':'')+fmt(x.du)),
   el('td',{class:'n'},x.last[0]),el('td',{class:'n'},fmt(x.last[2])),el('td',{},x.first),el('td',{},{G:'GO',W:'WATCH',S:'SKIP'}[x.v]||''));
  tb.append(tr)}}
function chart(){
 const box=$('cmp');box.textContent='';const leg=$('leg');leg.textContent='';
 if(!sel.length){box.append(el('p',{class:'meta'},'Tick up to 3 terms in the table to compare them here.'));return}
 const m=$('metric').value, idx=M[m], logy=m!=='n';
 const W=900,H=260,Lp=48,R=150,T=12,B=28;
 const xs=days, xi=d=>Lp+(W-Lp-R)*(xs.length<2?1:xs.indexOf(d)/(xs.length-1));
 const all=sel.flatMap(t=>xs.filter(d=>D.terms[t][d]).map(d=>D.terms[t][d][idx]));
 const mx=Math.max(...all,logy?10:5);
 const yv=v=>logy?Math.log10(v+1)/Math.log10(mx+1):v/mx;
 const yi=v=>T+(H-T-B)*(1-yv(v));
 const s=NS('svg',{viewBox:`0 0 ${W} ${H}`,role:'img','aria-label':NAMES[m]});
 const ticks=logy?[...Array(Math.ceil(Math.log10(mx+1))+1).keys()].map(p=>p?10**p:0).filter(v=>v<=mx*1.01||v===0):[0,mx/2,mx].map(Math.round);
 for(const v of ticks){s.append(NS('line',{class:'gl',x1:Lp,x2:W-R,y1:yi(v),y2:yi(v)}));const tx=NS('text',{x:Lp-6,y:yi(v)+4,'text-anchor':'end'});tx.textContent=fmt(v);s.append(tx)}
 const every=Math.max(1,Math.ceil(xs.length/8));
 xs.forEach((d,i)=>{if(i%every&&i!==xs.length-1)return;const tx=NS('text',{x:xi(d),y:H-8,'text-anchor':'middle'});tx.textContent=d.slice(5);s.append(tx)});
 s.append(NS('line',{class:'ax',x1:Lp,x2:W-R,y1:H-B,y2:H-B}));
 const ends=[];
 sel.forEach((t,k)=>{const pts=xs.filter(d=>D.terms[t][d]).map(d=>[xi(d),yi(D.terms[t][d][idx])]);
  if(pts.length>1)s.append(NS('path',{class:'ln s'+(k+1),d:pts.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+','+p[1].toFixed(1)).join('')}));
  for(const p of pts)s.append(NS('circle',{class:'pt'+(k+1),cx:p[0],cy:p[1],r:4,stroke:'var(--surface-2)','stroke-width':2}));
  if(pts.length)ends.push([pts[pts.length-1][1],t,k]);
  const c=el('span',{class:'chip'});const i=el('i');i.style.background=`var(--series-${k+1})`;c.append(i,document.createTextNode(t));leg.append(c)});
 ends.sort((a,b)=>a[0]-b[0]);let lastY=-99;
 for(const [y0,t,k] of ends){const y=Math.max(y0+4,lastY+14);lastY=y;const tx=NS('text',{x:W-R+8,y:y,class:'lbl'});tx.textContent=t.length>20?t.slice(0,19)+'…':t;s.append(tx)}
 const xh=NS('line',{class:'xh',y1:T,y2:H-B,visibility:'hidden'});s.append(xh);
 const hit=NS('rect',{x:Lp,y:T,width:W-Lp-R,height:H-T-B,fill:'transparent'});s.append(hit);
 hit.addEventListener('pointermove',e=>{const r=s.getBoundingClientRect(),px=(e.clientX-r.left)*W/r.width;
  let best=xs[0],bd=1e9;for(const d of xs){const dd=Math.abs(xi(d)-px);if(dd<bd){bd=dd;best=d}}
  xh.setAttribute('x1',xi(best));xh.setAttribute('x2',xi(best));xh.setAttribute('visibility','visible');
  tip.textContent='';tip.append(el('b',{},best));
  sel.forEach((t,k)=>{const v=D.terms[t][best];const row=el('div');const i=el('i');i.style.cssText=`display:inline-block;width:10px;height:2px;margin-right:6px;vertical-align:3px;background:var(--series-${k+1})`;
   const strong=el('strong',{},v?fmt(v[idx]):'–');row.append(i,strong,document.createTextNode(' '+t));tip.append(row)});
  tip.style.display='block';tip.style.left=Math.min(e.clientX+12,innerWidth-tip.offsetWidth-8)+'px';tip.style.top=Math.max(e.clientY-tip.offsetHeight-10,8)+'px'});
 hit.addEventListener('pointerleave',()=>{tip.style.display='none';xh.setAttribute('visibility','hidden')});
 box.append(s)}
function update(){const u=new URL(location);u.searchParams.delete('t');sel.forEach(t=>u.searchParams.append('t',t));history.replaceState(null,'',u);table();chart()}
['q','st','vf'].forEach(id=>$(id).addEventListener('input',table));$('metric').addEventListener('change',chart);
document.querySelectorAll('th.sort').forEach(th=>th.addEventListener('click',()=>{const k=th.dataset.k;sortDir=(sortKey===k)?-sortDir:(k==='t'?1:-1);sortKey=k;table()}));
if(!sel.length){sel=terms.filter(x=>x.v==='G'||x.v==='W').sort((a,b)=>b.last[5]-a.last[5]).slice(0,2).map(x=>x.t)}
update();
"""


def trends_page(terms_idx, days):
    """terms_idx: {term: {day: [entrants, users_total, leader_users, n_10k, verdict_letter, score]}}."""
    ds = sorted(days)
    data = {"days": ds, "terms": terms_idx}
    body = f"""<h1>Keyword trends</h1>
<p class="sub">Every term the scan has checked, tracked day by day over the last {len(ds)} day(s). Each number is about the relevant extensions
launched in the last 120 days that show on page 1 of the store search for the term.
Status: <b>new</b> = first seen in the last 2 days; <b>rising</b> = their total users grew by 20%+ (and 20+) over the last 3 checks;
<b>taken</b> = a relevant extension with 10,000+ users is on page 1; <b>not seen today</b> = no longer detected.</p>
<h2>Compare</h2>
<div class="controls"><label for="metric">Measure</label><select id="metric">
<option value="u">Users of new entrants (total)</option><option value="n">New entrants on page 1</option><option value="lu">Leader users</option></select>
<span id="leg"></span></div>
<div class="card" id="cmp"></div>
<h2>All terms</h2>
<div class="controls"><input type="search" id="q" placeholder="Filter terms" aria-label="Filter terms">
<label for="st">Status</label><select id="st"><option value="">any</option><option value="new">new</option><option value="rising">rising</option>
<option value="flat">flat</option><option value="taken">taken</option><option value="gone">not seen today</option></select>
<label for="vf">Verdict today</label><select id="vf"><option value="">any</option><option value="G">GO</option><option value="W">WATCH</option><option value="S">SKIP</option></select>
<span class="meta" id="count"></span></div>
<div class="card"><table><thead><tr><th>compare</th><th class="sort" data-k="t">term</th><th>status</th><th>users trend</th>
<th class="n sort" data-k="u">users</th><th class="n sort" data-k="du">3-check change ▾</th><th class="n sort" data-k="n">entrants</th>
<th class="n">leader</th><th class="sort" data-k="first">first seen</th><th>verdict</th></tr></thead><tbody id="tb"></tbody></table></div>
<script type="application/json" id="data">{js_json(data)}</script>"""
    return shell("Keyword trends", body, TRENDS_JS)
