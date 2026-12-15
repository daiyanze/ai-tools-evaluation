"""Check Chrome Web Store page 1 for each term. Usage: python3 check.py terms.txt out.json"""
import sys,json,time,re,os,urllib.parse,concurrent.futures as cf
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from cws import get,blobs,items
NOW=time.time()
def toks(s): return re.findall(r'[a-z0-9\.]+',(s or '').lower())
def run(q):
    for t in range(3):
        try:
            a={}
            for b in blobs(get("https://chromewebstore.google.com/search/"+urllib.parse.quote(q)+"?hl=en")): items(b,a)
            return q,list(a.values())
        except Exception: time.sleep(2+4*t)
    return q,None
def stat(q,its):
    qt=toks(q)
    def rel(x):
        n=' '.join(toks(x['name'])); d=' '.join(toks((x['name'] or '')+' '+(x['desc'] or '')))
        return all(t in d for t in qt), all(t in n for t in qt)
    rows=[]
    for x in its:
        r,rn=rel(x)
        rows.append(dict(id=x['id'],name=x['name'],users=x['users'] or 0,rating=x['rating'],nr=x['nr'],site=x['site'],
            age=int((NOW-x['created'])/86400) if x.get('created') else None,rel=r,reln=rn))
    R=[r for r in rows if r['rel']]
    new=[r for r in R if r['age'] is not None and r['age']<=120]
    return dict(q=q,n=len(rows),n_rel=len(R),max_rel=max([r['users'] for r in R] or [0]),
        big_rel=sum(1 for r in R if r['users']>=10000),max_all=max([r['users'] for r in rows] or [0]),
        n_new=len(new),new_users=sum(r['users'] for r in new),new_max=max([r['users'] for r in new] or [0]),
        min_age=min([r['age'] for r in R if r['age'] is not None] or [None],key=lambda v:v if v is not None else 9e9) if R else None,
        rows=rows)
if __name__=="__main__":
    qs=[l.strip() for l in open(sys.argv[1]) if l.strip() and not l.startswith('#')]
    out=[]
    with cf.ThreadPoolExecutor(5) as ex:
        for q,its in ex.map(run,qs):
            if its is not None: out.append(stat(q,its))
    json.dump(out,open(sys.argv[2],'w'),ensure_ascii=False)
    out.sort(key=lambda s:(s['big_rel'],-s['new_users']))
    for s in out: print(f"{s['q'][:34]:34} rel={s['n_rel']:2} maxrel={s['max_rel']:7} big={s['big_rel']} new={s['n_new']:2} newusers={s['new_users']:6} newmax={s['new_max']}")
